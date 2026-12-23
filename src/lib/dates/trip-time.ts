import type { ItineraryItem } from "../../types/domain";
import { DateTime } from "luxon";

export function inTripTimezone(utcIso: string, timezone: string): DateTime {
  return DateTime.fromISO(utcIso, { zone: "utc" }).setZone(timezone);
}

export function tripDateLabel(date: string, timezone: string): string {
  return DateTime.fromISO(date, { zone: timezone }).toLocaleString({ weekday: "long", day: "numeric", month: "long" });
}

/** A datetime-local input is a wall clock in the trip, never the device's zone. */
export function tripDateTimeInputValue(utcIso: string | undefined, timezone: string, dateOnly = false): string {
  if (!utcIso) return "";
  return inTripTimezone(utcIso, timezone).toFormat(dateOnly ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm");
}

export function tripDateTimeToUtc(value: string, timezone: string, dateOnly = false): string | undefined {
  if (!value) return undefined;
  const input = dateOnly ? value.slice(0, 10) : value;
  const parsed = DateTime.fromISO(input, { zone: timezone });
  // Reject invalid dates and clocks skipped by a daylight-saving transition.
  if (!parsed.isValid || tripDateTimeInputValue(parsed.toISO() ?? undefined, timezone, dateOnly) !== input) {
    throw new Error("Enter a valid date and time.");
  }
  return parsed.toUTC().toISO()!;
}

export function zoneLabel(zone?: string) {
  switch (zone) {
    case "Asia/Kolkata": return "IST";
    case "Asia/Ho_Chi_Minh": return "ICT";
    case "Asia/Hong_Kong": return "HKT";
    default: return zone ?? "";
  }
}

// Keep the departure day's plan available while the trip clock is already past midnight.
export function itineraryDate(now: DateTime, items: ItineraryItem[]) {
  const yesterday = now.minus({ days: 1 }).toISODate();
  const last = items.filter((item) => item.date === yesterday && item.status !== "SKIPPED")
    .sort((a, b) => b.sequence - a.sequence)[0];
  if (last?.details?.timezone) {
    const local = now.setZone(last.details.timezone);
    if (local.toISODate() === last.date) return last.date;
    if (last.plannedStartTime && last.expectedDurationMinutes) {
      const end = DateTime.fromISO(last.date + "T" + last.plannedStartTime, { zone: last.details.timezone })
        .plus({ minutes: last.expectedDurationMinutes });
      if (local < end) return last.date;
    }
  }
  return now.toISODate()!;
}
