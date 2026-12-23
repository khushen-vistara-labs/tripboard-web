import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import manifest from "../data/updates/airports-2026-12-23.json";
import seed from "../seed/hong-kong-2026.json";
import { digest, planUpdate, type Update } from "../scripts/lib/scoped-trip-update";
import { itineraryTemporalState } from "../src/features/itinerary/rules";
import { isLinkId } from "../src/features/links/catalog";
import { itineraryDate, tripDateTimeInputValue } from "../src/lib/dates/trip-time";
import type { ItineraryItem } from "../src/types/domain";
import { activityDeadline, checklistReminder, preferenceAllows, zonedParts } from "../supabase/functions/_shared/notification-rules";

const { tripId, timezone, changes } = manifest;
const rows = (table: string) => changes.filter((row) => row.table === table);
const items = rows("itinerary_items");
const checklist = rows("checklist_items");
const legs = seed.itinerary.filter((row) => row.bookingKey?.startsWith("flight-vn"));

describe("Airport plan", () => {
  it("matches each ticket and elapsed time across all three local clocks", () => {
    const expected = [
      ["2026-12-24T18:10", "2026-12-24T22:45", 275, "16E", "16G"],
      ["2026-12-25T03:30", "2026-12-25T05:30", 120, "37G", "37E"],
      ["2027-01-02T06:30", "2027-01-02T08:45", 135, "14B", "14A"],
      ["2027-01-02T11:50", "2027-01-02T16:55", 305, "15G", "15E"],
    ] as const;
    expect(legs).toHaveLength(4);
    legs.forEach((leg, index) => {
      const [start, end, minutes, first, second] = expected[index];
      const ticket = seed.bookings.find((b) => b.key === leg.bookingKey)!;
      const patch = rows("bookings").find((b) => b.label === ticket.title)!.values;
      const plan = items.find((i) => i.label === leg.title)!.values;
      const departure = patch.starts_at ?? ticket.startsAt!;
      const arrival = patch.ends_at ?? ticket.endsAt!;
      expect(Date.parse(departure)).toBe(Date.parse(start + "Z"));
      expect(Date.parse(arrival)).toBe(Date.parse(end + "Z"));
      expect((Date.parse(arrival) - Date.parse(departure)) / 60000).toBe(minutes);
      expect(plan.expected_duration_minutes).toBe(minutes);
      expect(plan.transport_instructions).toContain("Harshith " + first + ", Meghana " + second);
      expect(tripDateTimeInputValue(departure, patch.timezone!)).toBe(leg.date + "T" + leg.start);
      expect(tripDateTimeInputValue(arrival, plan.details!.endTimezone!)?.slice(-5)).toBe(leg.end);
      expect(Date.parse(ticket.startsAt!)).toBe(Date.parse(departure));
      expect(Date.parse(ticket.endsAt!)).toBe(Date.parse(arrival));
    });
  });

  it("keeps estimated steps separate from tickets, including the midnight exit", () => {
    expect(new Set(changes.map((c) => c.id)).size).toBe(changes.length);
    for (const { values: row } of items) {
      for (const id of row.details?.linkIds ?? []) expect(isLinkId(id)).toBe(true);
      if (!row.date || !row.planned_start_time) continue;
      expect(row.details?.timingType).not.toBe("FIXED");
      const start = DateTime.fromISO(row.date + "T" + row.planned_start_time, { zone: row.details?.timezone });
      expect(start.plus({ minutes: row.expected_duration_minutes }).toFormat("HH:mm:ss")).toBe(row.planned_end_time);
    }
    expect(rows("bookings").find((b) => b.label === "080 International Lounge")?.values).toMatchObject({ starts_at: "2026-12-24T15:15:00+00:00", status: "CONFIRMED" });
    expect(rows("bookings").find((b) => b.label.includes("Ha Noi"))?.values.status).toBe("PLACEHOLDER");
    expect(new Set(checklist.map((c) => c.values.group_name)).size).toBe(8);
    expect(checklist.filter((c) => c.values.status === "COMPLETED").map((c) => c.label)).toEqual(["Submit both FTI-TTP applications"]);
  });

  it("keeps the local plan and avoids false overdue alerts after Hong Kong midnight", () => {
    const leg = items.find((i) => i.label.includes("VN982:"))!.values;
    const item: ItineraryItem = {
      id: "a", tripId, title: "VN982", date: "2026-12-24", type: "transport", priority: "MUST", sequence: 100, status: "PLANNED",
      plannedStartTime: leg.planned_start_time, plannedEndTime: leg.planned_end_time, expectedDurationMinutes: leg.expected_duration_minutes,
      details: { timezone: leg.details!.timezone, endTimezone: leg.details!.endTimezone },
    };
    const now = DateTime.fromISO("2026-12-24T18:00Z", { zone: timezone });
    expect(itineraryDate(now, [item])).toBe(item.date);
    expect(itineraryDate(now.plus({ hours: 5 }), [item])).toBe("2026-12-25");
    expect(itineraryTemporalState(item, "2026-12-24T22:44Z", timezone)).toBe("UPCOMING");
    expect(activityDeadline(leg)).toBe(24 * 60 + 255);
    expect(activityDeadline(items.find((i) => i.label === "Customs and exit")!.values)).toBe(1445);
    expect(zonedParts(now.toJSDate(), item.details!.timezone!)).toEqual({ date: item.date, minutes: 23 * 60 + 30 });
  });

  it("sends only due, unresolved checklist reminders at 14:30 and 08:00 HKT", () => {
    const tasks = checklist.filter((c) => c.values.remind_at);
    expect(tasks.map((t) => t.values.remind_at)).toEqual(["2027-01-01T06:30:00+00:00", "2027-01-02T00:00:00+00:00"]);
    expect(preferenceAllows("CHECKLIST_REMINDER", { booking_reminder: false })).toBe(false);
    for (const { id, values } of tasks) {
      const task = { id, title: values.title!, status: values.status!, remind_at: values.remind_at! };
      const now = Date.parse(task.remind_at);
      const [alert] = checklistReminder(task, new Date(now));
      expect(alert.url).toBe("/checklist?focus=" + id);
      expect(checklistReminder(task, new Date(now + 300000))[0].dedupeKey).toBe(alert.dedupeKey);
      expect(checklistReminder(task, new Date(now - 1))).toEqual([]);
      expect(checklistReminder(task, new Date(now + 1800000))).toEqual([]);
      for (const status of ["SKIPPED", "COMPLETED"]) expect(checklistReminder({ ...task, status }, new Date(now))).toEqual([]);
    }
  });

  it("limits confirmed ticket corrections to reviewed flight fields", () => {
    const booking = { id: "ticket", trip_id: tripId, status: "CONFIRMED", type: "FLIGHT", starts_at: "old", amount: 123 };
    const snapshot = { trips: [{ id: tripId, timezone }], bookings: [booking] };
    const update: Update = { tripId, timezone, changes: [{ table: "bookings", id: "ticket", label: "Ticket", flightSchedule: true,
      before: { starts_at: digest("old"), amount: digest(123) }, values: { starts_at: "new" } }] };
    expect(planUpdate(snapshot, update)[0].values).toEqual({ starts_at: "new" });
    booking.type = "HOTEL";
    expect(() => planUpdate(snapshot, update)).toThrow("Preserving CONFIRMED");
    booking.type = "FLIGHT";
    update.changes[0].values = { amount: 0 };
    expect(() => planUpdate(snapshot, update)).toThrow("Preserving CONFIRMED");
  });
});
