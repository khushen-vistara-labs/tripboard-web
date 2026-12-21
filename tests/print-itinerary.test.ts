import { describe, expect, it } from "vitest";
import { bookingStatus, itineraryDays, journeyTime, travelArrangements, travellerNames, type PrintData } from "../src/features/print/itinerary";
import type { Booking, ItineraryItem } from "../src/types/domain";

const trip = { id: "test", name: "Holiday", timezone: "Asia/Hong_Kong", startDate: "2026-12-24", endDate: "2027-01-02", baseCurrency: "HKD" };
function booking(id: string, patch: Partial<Booking> = {}): Booking {
  return { id, tripId: trip.id, title: id, type: "FLIGHT", status: "CONFIRMED", files: [], ...patch };
}
function item(id: string, patch: Partial<ItineraryItem> = {}): ItineraryItem {
  return { id, tripId: trip.id, title: id, date: "2026-12-24", type: "transport", sequence: 1, priority: "MUST", status: "PLANNED", ...patch };
}
const blank: PrintData = { trip, days: [], itinerary: [], bookings: [], places: [], notes: [] };

describe("itinerary print documents", () => {
  it("uses departure-local itinerary dates for connecting flights and labels a standalone booking's time zone", () => {
    const flight = booking("linked flight", { startsAt: "2026-12-24T18:05:00Z" });
    const leg = item("flight", { bookingId: flight.id, plannedStartTime: "23:35" });
    const aggregate = booking("39b0f2d9-2db3-4b64-8d4b-41ce00930ae2", { startsAt: flight.startsAt });
    const data = { ...blank, itinerary: [leg], bookings: [flight, aggregate, booking("cancelled", { status: "CANCELLED" })] };
    expect(travelArrangements(data).journeys.map((j) => j.booking.id)).toEqual([flight.id]);
    expect(journeyTime(flight, leg, trip.timezone)).toBe("24 Dec · 23:35");
    expect(journeyTime(flight, undefined, trip.timezone)).toBe("25 Dec · 02:05 (Asia/Hong Kong)");
    expect(travelArrangements({ ...blank, bookings: [aggregate] }).journeys).toHaveLength(1);
    expect(bookingStatus(booking("ferry", { status: "PLACEHOLDER" }))).toBe("Planned");
  });
  it("uses saved hotel addresses and guest names and omits skipped stops", () => {
    const stay = booking("hotel", { type: "HOTEL", travellers: ["First Guest", "Second Guest"] });
    const data: PrintData = { ...blank,
      bookings: [stay, booking("passport", { type: "PASSPORT", travellers: ["Private document"] })],
      places: [{ id: "place", tripId: trip.id, name: "Hotel", address: "Main Street", priority: "MUST" }],
      itinerary: [item("stay", { type: "hotel", bookingId: stay.id, placeId: "place" }), item("skipped", { status: "SKIPPED" })],
    };
    expect(travelArrangements(data).accommodation[0]).toMatchObject({ name: "Hotel", address: "Main Street" });
    expect(travellerNames(data)).toBe("First Guest, Second Guest");
    expect(itineraryDays(data)[0].items.map((i) => i.id)).toEqual(["stay"]);
  });
});
