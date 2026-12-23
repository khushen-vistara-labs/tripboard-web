import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { activityDeadline, checklistReminder, zonedParts, timeToMinutes, budgetThresholdForPercent, dailySummaryCandidates, lowWalletThreshold, preferenceAllows, type NotificationCandidate } from "../_shared/notification-rules.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
const vapidSubject = Deno.env.get("VAPID_SUBJECT");
const scheduleSecret = Deno.env.get("NOTIFICATION_SCHEDULE_SECRET");
const admin = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });

if (vapidPublic && vapidPrivate && vapidSubject) webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!scheduleSecret) return Response.json({ error: "Notification scheduler is not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${scheduleSecret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  const { data: trips, error: tripError } = await admin.from("trips").select("id, name, start_date, end_date, timezone, overdue_grace_minutes").is("archived_at", null);
  if (tripError) return Response.json({ error: tripError.message }, { status: 500 });
  let created = 0; let pushed = 0;

  for (const trip of trips ?? []) {
    const local = zonedParts(now, trip.timezone);
    const adjacent = [-1, 0, 1].map((offset) => zonedParts(new Date(now.getTime() + offset * 86400000), trip.timezone).date);
    const [itemsResult, checklistResult, bookingsResult, membersResult, preferencesResult, budgetsResult, spendingResult, walletsResult] = await Promise.all([
      admin.from("itinerary_items").select("id, title, date, planned_start_time, planned_end_time, expected_duration_minutes, recommended_departure_time, status, details").eq("trip_id", trip.id).in("date", adjacent).in("status", ["PLANNED", "MOVED"]),
      admin.from("checklist_items").select("id, title, remind_at, status").eq("trip_id", trip.id).eq("status", "PLANNED").lte("remind_at", now.toISOString()).gt("remind_at", new Date(now.getTime() - 1800000).toISOString()),
      admin.from("bookings").select("id, title, starts_at, status, type").eq("trip_id", trip.id).in("status", ["PLACEHOLDER", "CONFIRMED"]),
      admin.from("trip_members").select("user_id").eq("trip_id", trip.id).is("removed_at", null),
      admin.from("notification_preferences").select("user_id,morning_summary,leave_soon,overdue_item,end_of_day,budget_warning,booking_reminder,low_wallet").eq("trip_id", trip.id),
      admin.from("budgets").select("id, budget_scope, category, date, amount, currency").eq("trip_id", trip.id),
      admin.from("financial_transactions").select("transaction_type, occurred_at, category, consumption_amount, consumption_currency").eq("trip_id", trip.id).is("voided_at", null).in("transaction_type", ["PURCHASE", "PURCHASE_REFUND"]),
      admin.from("stored_value_balances").select("account_id,name,currency,balance").eq("trip_id", trip.id),
    ]);
    if (itemsResult.error || bookingsResult.error || membersResult.error || preferencesResult.error || budgetsResult.error || spendingResult.error || walletsResult.error) continue;
    const today = (itemsResult.data ?? []).filter((item) => item.date === local.date);
    const summaryContext = { name: trip.name, date: local.date, minutes: local.minutes, startDate: trip.start_date, endDate: trip.end_date };
    const candidates: NotificationCandidate[] = dailySummaryCandidates({ ...summaryContext, items: today });

    for (const task of checklistResult.data ?? []) candidates.push(...checklistReminder(task, now));

    for (const item of itemsResult.data ?? []) {
      const clock = item.details?.timezone ? zonedParts(now, item.details.timezone) : local;
      if (item.date !== clock.date) continue;
      if (item.recommended_departure_time) {
        const departure = timeToMinutes(item.recommended_departure_time); const until = departure - clock.minutes;
        if (until >= 15 && until <= 25) candidates.push({ type: "LEAVE_SOON", entityId: item.id, title: "Leave soon", body: `Leave in approximately ${until} minutes for ${item.title}.`, dedupeKey: `leave:${item.id}:${clock.date}:${Math.floor(departure / 15)}`, url: "/today" });
      }
      const deadline = activityDeadline(item);
      if (deadline !== null && clock.minutes > deadline + trip.overdue_grace_minutes) candidates.push({ type: "OVERDUE_ITEM", entityId: item.id, title: "Still unresolved", body: `${item.title} has not been marked completed.`, dedupeKey: `overdue:${item.id}:${clock.date}:${Math.floor(clock.minutes / 120)}`, url: "/plan" });
    }

    for (const booking of bookingsResult.data ?? []) {
      if (!booking.starts_at) continue;
      // An overall ticket and its first leg can share the same departure.
      if (booking.id === "39b0f2d9-2db3-4b64-8d4b-41ce00930ae2" && bookingsResult.data?.some((other) =>
        other.type === "FLIGHT" && other.starts_at === booking.starts_at && other.id !== booking.id)) continue;
      const until = (new Date(booking.starts_at).getTime() - now.getTime()) / 60000;
      if (until >= 30 && until <= 60) candidates.push({ type: "BOOKING_REMINDER", entityId: booking.id, title: "Booking coming up", body: `${booking.title} is coming up. Your reference and ticket are ready.`, dedupeKey: `booking:${booking.id}:60m`, url: `/bookings?open=${booking.id}` });
    }

    for (const budget of budgetsResult.data ?? []) {
      const spent = (spendingResult.data ?? []).reduce((sum, transaction) => {
        if (transaction.consumption_currency !== budget.currency) return sum;
        if (budget.budget_scope === "CATEGORY" && (transaction.category ?? "Miscellaneous") !== budget.category) return sum;
        if (budget.budget_scope === "DAILY" && zonedParts(new Date(transaction.occurred_at), trip.timezone).date !== budget.date) return sum;
        const value = Number(transaction.consumption_amount ?? 0);
        return sum + (transaction.transaction_type === "PURCHASE_REFUND" ? -value : value);
      }, 0);
      const percent = Number(budget.amount) > 0 ? spent / Number(budget.amount) * 100 : 0;
      const threshold = budgetThresholdForPercent(percent);
      if (!threshold) continue;
      const label = budget.budget_scope === "CATEGORY" ? `${budget.category ?? "Category"} budget` : budget.budget_scope === "DAILY" ? `Daily budget for ${budget.date}` : "Trip budget";
      candidates.push({ type: "BUDGET_WARNING", entityId: budget.id, title: threshold === 100 ? "Budget reached" : "Budget at 80%", body: `${label} is ${Math.round(percent)}% used (${budget.currency} ${spent.toFixed(2)} of ${Number(budget.amount).toFixed(2)}).`, dedupeKey: `budget:${budget.id}:${threshold}`, url: "/money#budgets" });
    }

    for (const wallet of walletsResult.data ?? []) {
      const balance = Number(wallet.balance ?? 0); const threshold = lowWalletThreshold(wallet.currency);
      if (balance <= 0 || balance > threshold) continue;
      candidates.push({ type: "LOW_WALLET", entityId: wallet.account_id, title: `${wallet.name} is running low`, body: `${wallet.currency} ${balance.toFixed(2)} remains. Consider topping up before the next activity.`, dedupeKey: `low-wallet:${wallet.account_id}:${local.date}`, url: "/money#accounts" });
    }

    for (const member of membersResult.data ?? []) {
      const preference = (preferencesResult.data ?? []).find((row) => row.user_id === member.user_id);
      for (const queuedCandidate of candidates) {
        let candidate = queuedCandidate;
        if (!preferenceAllows(candidate.type, preference)) continue;
        if (candidate.type === "MORNING_SUMMARY" || candidate.type === "END_OF_DAY") {
          const { data: pending, error: pendingError } = await admin.from("itinerary_items").select("status,recommended_departure_time").eq("trip_id", trip.id).eq("date", local.date).in("status", ["PLANNED", "MOVED"]);
          if (pendingError) continue;
          const current = dailySummaryCandidates({ ...summaryContext, items: pending ?? [] }).find((summary) => summary.type === candidate.type);
          if (!current) continue;
          candidate = current;
        }
        if (candidate.entityId && !["BUDGET_WARNING", "LOW_WALLET"].includes(candidate.type)) {
          const table = candidate.type === "BOOKING_REMINDER" ? "bookings" : candidate.type === "CHECKLIST_REMINDER" ? "checklist_items" : "itinerary_items";
          const { data: current } = await admin.from(table).select("status").eq("id", candidate.entityId).eq("trip_id", trip.id).maybeSingle();
          const actionable = candidate.type === "BOOKING_REMINDER" ? ["PLACEHOLDER", "CONFIRMED"] : ["PLANNED", "MOVED"];
          if (!current || !actionable.includes(current.status)) continue;
        }
        const { data: inserted } = await admin.from("notifications").upsert({ trip_id: trip.id, user_id: member.user_id, type: candidate.type, entity_id: candidate.entityId, title: candidate.title, body: candidate.body, dedupe_key: candidate.dedupeKey }, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id");
        if (!inserted?.length) continue;
        created += 1;
        if (vapidPublic && vapidPrivate && vapidSubject) {
          const { data: subscriptions } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", member.user_id);
          for (const subscription of subscriptions ?? []) {
            try {
              await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: candidate.title, body: candidate.body, url: candidate.url, dedupeKey: candidate.dedupeKey }));
              pushed += 1;
            } catch (error) {
              console.error("Push delivery failed", { endpointHost: safeHost(subscription.endpoint), error: error instanceof Error ? error.message : "unknown" });
            }
          }
        }
      }
    }
  }
  return Response.json({ evaluatedAt: now.toISOString(), notificationsCreated: created, pushesSent: pushed });
});

function safeHost(endpoint: string) { try { return new URL(endpoint).host; } catch { return "invalid"; } }
