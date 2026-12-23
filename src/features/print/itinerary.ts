import { DateTime } from "luxon";
import type { Booking, ItineraryItem } from "../../types/domain";
import type { TripBoardData } from "../trip/use-tripboard-data";
import { inTripTimezone, zoneLabel } from "../../lib/dates/trip-time";
import { placeForBooking, statusLabel } from "../links/booking-links";

export type PrintData = Pick<TripBoardData, "trip" | "days" | "itinerary" | "bookings" | "places" | "notes">;
export type PrintFormat = "visitor" | "detailed";

export function calendarDate(value: string, format = "d LLL yyyy") {
  return DateTime.fromISO(value, { zone: "UTC", locale: "en-GB" }).toFormat(format);
}

export function itineraryDays(data: PrintData) {
  const dates = new Set([...data.days, ...data.itinerary].map((row) => row.date));
  return [...dates].sort().map((date) => {
    const items = data.itinerary.filter((item) => item.date === date && item.status !== "SKIPPED")
      .sort((a, b) => a.sequence - b.sequence);
    const day = data.days.find((d) => d.date === date);
    const title = day?.title.split("•").map((part) => part.trim()).filter(Boolean).join(" · ");
    const sights = items.filter((item) => ["attraction", "activity", "booking"].includes(item.type));
    const stops = sights.length ? sights : items;
    const summary = [...new Set(stops.map((item) => item.title))].slice(0, 4).join(" · ");
    return { date, title, summary: title || summary, items };
  });
}

export function bookingStatus(booking: Booking) {
  return booking.status === "PLACEHOLDER" ? "Planned" : statusLabel(booking);
}

export function travelArrangements(data: PrintData) {
  const booked = data.bookings.filter((b) => b.status !== "CANCELLED")
    .sort((a, b) => (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999"));
  const accommodation = booked.filter((b) => b.type.toUpperCase() === "HOTEL").map((booking) => {
    const linked = data.itinerary.find((item) => item.bookingId === booking.id && item.type === "hotel");
    const place = placeForBooking(data.places, booking.id, linked?.placeId);
    const nights = [booking.startsAt, booking.endsAt].map((v) => v && inTripTimezone(v, data.trip.timezone).toFormat("d LLL"));
    return { booking, name: place?.name || booking.title, address: place?.address || booking.location, dates: nights.filter(Boolean).join(" – ") };
  });
  const transport = booked.filter((b) => ["FLIGHT", "FERRY"].includes(b.type.toUpperCase()));
  const scheduled = transport.map((booking) => ({
    booking, item: data.itinerary.find((i) => i.bookingId === booking.id && i.status !== "SKIPPED" && i.type === "transport")
      ?? data.itinerary.find((i) => i.bookingId === booking.id && i.status !== "SKIPPED"),
  }));
  // The original outward booking covers both connecting flights. Prefer its ticketed legs when available.
  const journeys = scheduled.filter(({ booking }) => !(booking.id === "39b0f2d9-2db3-4b64-8d4b-41ce00930ae2" &&
    booking.startsAt && scheduled.some((leg) => leg.item && leg.booking.id !== booking.id && leg.booking.type === "FLIGHT" && leg.booking.startsAt === booking.startsAt)));
  return { accommodation, journeys };
}

export function travellerNames(data: PrintData) {
  // Prefer the guest list entered on the accommodation bookings. Flight records also allow short names.
  for (const type of ["HOTEL", "FLIGHT"]) {
    const names = data.bookings.filter((b) => b.type.toUpperCase() === type && ["CONFIRMED", "USED"].includes(b.status))
      .flatMap((b) => b.travellers ?? []).map((n) => n.trim()).filter(Boolean);
    if (names.length) return [...new Map(names.map((n) => [n.toLocaleLowerCase(), n])).values()].join(", ");
  }
  return "";
}

export function visitFacts(data: PrintData) {
  const fact = data.notes.find((n) => n.section === "immigration" && n.title === "Shared travel facts");
  const purpose = fact?.body.match(/^Purpose[ \t]*:[ \t]*(.+)$/im)?.[1]?.trim();
  return {
    purpose: /^holiday with (?:your )?spouse$/i.test(purpose ?? "") ? "Tourism" : purpose ?? "",
    dates: fact?.body.match(/^Dates[ \t]*:[ \t]*(.+)$/im)?.[1]?.trim(),
  };
}

export function journeyTime(booking: Booking, item: ItineraryItem | undefined, zone: string) {
  if (item) {
    const start = item.plannedStartTime?.slice(0, 5);
    return [calendarDate(item.date, "d LLL"), [start, zoneLabel(item.details?.timezone)].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  }
  // Standalone bookings store UTC instants. Label the conversion, particularly for flights abroad.
  zone = booking.timezone ?? zone;
  if (booking.startsAt) return inTripTimezone(booking.startsAt, zone).toFormat("d LLL · HH:mm") + " (" + zone.replaceAll("_", " ") + ")";
  return "Time to be confirmed";
}
