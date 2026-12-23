export type NotificationPreference = Record<string, unknown> | undefined;

export function preferenceAllows(type: string, preference?: NotificationPreference) {
  if (!preference) return type !== "LOW_WALLET";
  const column: Record<string, string> = { MORNING_SUMMARY: "morning_summary", LEAVE_SOON: "leave_soon", OVERDUE_ITEM: "overdue_item", END_OF_DAY: "end_of_day", BUDGET_WARNING: "budget_warning", BOOKING_REMINDER: "booking_reminder", CHECKLIST_REMINDER: "booking_reminder", LOW_WALLET: "low_wallet" };
  const key = column[type];
  return key ? preference[key] !== false : true;
}

export function lowWalletThreshold(currency: string) {
  return currency === "INR" ? 500 : 100;
}

export function budgetThresholdForPercent(percent: number): 80 | 100 | null {
  return percent >= 100 ? 100 : percent >= 80 ? 80 : null;
}

export interface NotificationCandidate {
  type: string;
  entityId?: string;
  title: string;
  body: string;
  dedupeKey: string;
  url: string;
}

export interface DailySummaryContext {
  name: string;
  date: string;
  minutes: number;
  startDate: string;
  endDate: string;
  items: { status: string; recommended_departure_time?: string | null }[];
}

export function dailySummaryCandidates(context: DailySummaryContext): NotificationCandidate[] {
  if (context.date < context.startDate || context.date > context.endDate) return [];
  const pending = context.items.filter((item) => item.status === "PLANNED" || item.status === "MOVED");
  if (pending.length === 0) return [];
  const count = pending.length;
  const noun = count === 1 ? "activity" : "activities";
  if (context.minutes >= 420 && context.minutes < 480) {
    const departure = pending.map((item) => item.recommended_departure_time).filter((time): time is string => Boolean(time)).sort()[0];
    let firstDeparture = "";
    if (departure) {
      const [hour, minute] = departure.split(":").map(Number);
      firstDeparture = ` First departure at ${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}.`;
    }
    return [{ type: "MORNING_SUMMARY", title: `${context.name} today`, body: `${count} ${noun} planned.${firstDeparture}`, dedupeKey: `morning:${context.date}`, url: "/today" }];
  }
  if (context.minutes >= 1290 && context.minutes < 1350) {
    return [{ type: "END_OF_DAY", title: "Review today", body: `${count} ${noun} still ${count === 1 ? "needs" : "need"} a decision. Mark done, move, skip, or leave unresolved.`, dedupeKey: `review:${context.date}`, url: `/plan?date=${context.date}` }];
  }
  return [];
}

export function checklistReminder(item: { id: string; title: string; remind_at: string; status: string }, now: Date): NotificationCandidate[] {
  const age = now.getTime() - Date.parse(item.remind_at);
  if (item.status !== "PLANNED" || !(age >= 0 && age < 30 * 60_000)) return [];
  return [{
    type: "CHECKLIST_REMINDER", entityId: item.id, title: item.title, body: "Open the checklist for details.",
    dedupeKey: `checklist:${item.id}:${item.remind_at}`, url: `/checklist?focus=${item.id}`,
  }];
}

export function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

export function activityDeadline(item: {
  planned_start_time?: string | null; planned_end_time?: string | null; expected_duration_minutes?: number | null;
  details?: { endTimezone?: string } | null;
}) {
  const start = item.planned_start_time ? timeToMinutes(item.planned_start_time) : null;
  if (start !== null && (item.details?.endTimezone || !item.planned_end_time)) return start + (item.expected_duration_minutes ?? 0);
  if (!item.planned_end_time) return null;
  const end = timeToMinutes(item.planned_end_time);
  return start !== null && end < start ? end + 1440 : end;
}
