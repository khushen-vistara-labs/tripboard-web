import { describe, expect, it } from "vitest";
import { checklistSection, checklistSections, reorderSection } from "../src/features/checklist/sections";
import { hongKongTripId } from "../src/features/links/catalog";
import type { ChecklistItem } from "../src/types/domain";
import update from "../data/updates/checklist-2026-12-24.json";

const task = (id: string, plannedDay?: string, groupName?: string): ChecklistItem => ({
  id, tripId: hongKongTripId, plannedDay, groupName, title: id, kind: "OTHER", priority: "MUST",
  status: "PLANNED", targetCount: 1, completedCount: 0, sortOrder: 0,
});

describe("Checklist sections", () => {
  it("groups by day without duplicating arrivals, return preparation or flexible items", () => {
    const items = [
      task("food"), task("pickup", "2026-12-25", "Hong Kong arrival"),
      task("boarding", "2027-01-02", "Hanoi return transit"), task("cruise", "2026-12-25"),
      task("pass", "2026-12-29", "Return preparation"), task("Macau", "2026-12-27"),
      task("pack", "2027-01-01", "Return preparation"), task("NYE", "2026-12-31"),
      task("transfer", "2026-12-25", "Hanoi outbound transit"), task("checkout", "2027-01-02"),
    ];
    const groups = checklistSections(items);
    expect(groups.map((group) => group.name)).toEqual(["Hanoi outbound transit", "Hong Kong arrival", "25 Dec · Tsim Sha Tsui",
      "27 Dec · Macau", "31 Dec · New Year’s Eve", "Return preparation", "Hong Kong departure", "Hanoi return transit", "Any day"]);
    expect(groups.flatMap((group) => group.items.map((item) => item.id)).sort()).toEqual(items.map((item) => item.id).sort());
  });

  it("follows date edits and respects explicit groups and other trips", () => {
    const item = task("voucher", "2026-12-30");
    expect(checklistSection(item)).toBe("30 Dec · Disneyland");
    expect(checklistSection({ ...item, plannedDay: "2026-12-29" })).toBe("29 Dec · Lantau");
    expect(checklistSection({ ...item, groupName: "Return preparation" })).toBe("Return preparation");
    expect(checklistSection({ ...item, tripId: "other" })).toBe("");
  });

  it("moves only visible items, preserving all other slots", () => {
    const rows = ["a", "b", "c", "d", "e"].map((id) => task(id));
    const visible = [rows[0], rows[2], rows[4]];
    expect(reorderSection(rows, visible, "e", "a")).toEqual(["e", "b", "a", "d", "c"]);
    expect(reorderSection(rows, visible, "b", "a")).toBeNull();
  });

  it("limits live changes to checklist details and keeps new tasks pending", () => {
    expect(update.tripId).toBe(hongKongTripId);
    expect(new Set(update.changes.map((c) => c.id)).size).toBe(update.changes.length);
    for (const change of update.changes) {
      expect(change.table).toBe("checklist_items");
      if (change.before) expect(change.values.status).toBeUndefined();
      else expect(change.values).toMatchObject({ status: "PLANNED", linked_itinerary_item_id: expect.any(String) });
      expect(Object.keys(change.values)).not.toContain("completed_count");
    }
  });
});
