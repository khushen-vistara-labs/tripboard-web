import { DateTime } from "luxon";
import type { ItineraryItem } from "../../types/domain";

export type TemporalState = "UPCOMING" | "OVERDUE" | "UNRESOLVED" | "DONE" | "SKIPPED";

export function itineraryTemporalState(
  item: ItineraryItem,
  nowIso: string,
  tripTimezone: string,
  graceMinutes = 30,
): TemporalState {
  if (item.status === "COMPLETED") return "DONE";
  if (item.status === "SKIPPED") return "SKIPPED";

  const zone = item.details?.timezone ?? tripTimezone;
  const now = DateTime.fromISO(nowIso, { setZone: true }).setZone(zone);
  const dayEnd = DateTime.fromISO(item.date, { zone }).endOf("day");
  if (now > dayEnd && !item.plannedStartTime) return "UNRESOLVED";

  // Elapsed flight time accounts for the destination offset and overnight arrivals.
  const elapsed = item.details?.endTimezone && item.plannedStartTime && item.expectedDurationMinutes;
  const endTime = elapsed ? item.plannedStartTime : item.plannedEndTime ?? item.plannedStartTime;
  if (!endTime) return now > dayEnd ? "UNRESOLVED" : "UPCOMING";
  let deadline = DateTime.fromISO(`${item.date}T${endTime}`, { zone });
  if (elapsed || !item.plannedEndTime) deadline = deadline.plus({ minutes: item.expectedDurationMinutes ?? 0 });
  else if (item.plannedStartTime && endTime < item.plannedStartTime) deadline = deadline.plus({ days: 1 });
  deadline = deadline.plus({ minutes: graceMinutes });
  return now > deadline ? (now > dayEnd ? "UNRESOLVED" : "OVERDUE") : "UPCOMING";
}

export function rankWhatNow(items: ItineraryItem[], nowIso: string, tripTimezone: string): ItineraryItem[] {
  const now = DateTime.fromISO(nowIso, { setZone: true }).setZone(tripTimezone);
  const priorityWeight = { MUST: 0, WANT: 1, OPTIONAL: 2 } as const;
  return items
    .filter((item) => item.status === "PLANNED")
    .sort((a, b) => {
      const priority = priorityWeight[a.priority] - priorityWeight[b.priority];
      if (priority) return priority;
      const aToday = a.date === now.toISODate() ? 0 : 1;
      const bToday = b.date === now.toISODate() ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      return (a.expectedDurationMinutes ?? 60) - (b.expectedDurationMinutes ?? 60);
    });
}

export function reorderIds(ids: string[], sourceId: string, targetId: string): string[] | null {
  if (sourceId === targetId) return null;
  const sourceIndex = ids.indexOf(sourceId);
  const targetIndex = ids.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0) return null;

  const reordered = [...ids];
  reordered.splice(sourceIndex, 1);
  reordered.splice(targetIndex, 0, sourceId);
  return reordered;
}
