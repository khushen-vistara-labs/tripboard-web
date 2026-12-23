import { DateTime } from "luxon";
import type { ChecklistItem } from "../../types/domain";
import { hongKongTripId } from "../links/catalog";
import { reorderIds } from "../itinerary/rules";

// Leave the planned day as the source of truth when an item is added or moved.
const dayLabels: Record<string, string> = {
  "2026-12-24": "Before leaving Bengaluru",
  "2026-12-25": "25 Dec · Tsim Sha Tsui",
  "2026-12-26": "26 Dec · The Peak & Central",
  "2026-12-27": "27 Dec · Macau",
  "2026-12-28": "28 Dec · Kowloon",
  "2026-12-29": "29 Dec · Lantau",
  "2026-12-30": "30 Dec · Disneyland",
  "2026-12-31": "31 Dec · New Year’s Eve",
  "2027-01-01": "1 Jan · Hong Kong Island",
  "2027-01-02": "Hong Kong departure",
};

export function checklistSection(item: Pick<ChecklistItem, "tripId" | "groupName" | "plannedDay">) {
  if (item.groupName) return item.groupName;
  if (item.tripId !== hongKongTripId) return "";
  if (!item.plannedDay) return "Any day";
  return dayLabels[item.plannedDay] ?? DateTime.fromISO(item.plannedDay).toFormat("d LLL");
}

// On arrival day the airport comes first. Keep return preparation together after 1 Jan.
function sectionOrder(name: string) {
  switch (name) {
    case "Before leaving Bengaluru":
    case "Hanoi outbound transit":
    case "Hong Kong departure": return 0;
    case "Bengaluru departure":
    case "Hong Kong arrival":
    case "Hanoi return transit": return 1;
    case "Return preparation": return 3;
    default: return 2;
  }
}

export function checklistSections(ordered: ChecklistItem[]) {
  const groups = new Map<string, { name: string; date: string; items: ChecklistItem[] }>();
  for (const item of ordered) {
    const name = checklistSection(item);
    const date = item.plannedDay ?? "9999";
    const group = groups.get(name) ?? { name, date, items: [] };
    group.items.push(item);
    if (date > group.date) group.date = date;
    groups.set(name, group);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)
    || sectionOrder(a.name) - sectionOrder(b.name));
}

// Only exchange visible slots in this section. Supabase requires the complete ID list.
export function reorderSection(ordered: ChecklistItem[], visible: ChecklistItem[], source: string, target: string) {
  const ids = visible.map((item) => item.id);
  const moved = reorderIds(ids, source, target);
  if (!moved) return null;
  const replacements = new Map(ids.map((id, index) => [id, moved[index]]));
  return ordered.map((item) => replacements.get(item.id) ?? item.id);
}
