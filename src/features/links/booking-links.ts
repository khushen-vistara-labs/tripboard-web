import { DateTime } from "luxon";
import type { TripBoardData } from "../trip/use-tripboard-data";
import { links, type LinkId } from "./catalog";
import type { Booking } from "../../types/domain";

type LinkData = Pick<TripBoardData, "trip" | "itinerary" | "bookings" | "places">;
export const hotelPlaces = ["d01f6794-24f0-407c-a633-90f232bca521", "60d936b7-571c-5ef4-b24b-56460a705c02"];
// Where a booking covers several activities, use the boarding or collection point.
const boarding: Record<string, { label: string; place?: string; destination?: LinkId; aliases: string }> = {
  "7b25c42a-24d5-4350-8b7d-9b21d9d32276": { label: "RP cruise · TST Public Pier No. 2", place: "b6e9650d-cdea-5b5e-b01c-14dcda9ad9cd", aliases: "Pier 2 RP Victoria Harbour KKday" },
  "3f3738b1-55cd-4410-baa5-1e220abf144d": { label: "NYE yacht · Yau Ma Tei Landing No. 4", place: "900dbe07-60ba-5dab-ae80-dc4020443066", aliases: "Pier 4 Landing 4 Hoi Fai Road CRUX KKday" },
  "e47dcfe7-c299-4e5e-91b4-858499c17d06": { label: "SmarTone SIM · Airport counter A16", destination: "airportSim", aliases: "SmartOne U Roaming Trip.com airport pickup" },
  "d09f925c-d2c4-43c0-859e-12f7b158cbb5": { label: "CSL SIM · Tsim Sha Tsui pickup", aliases: "1O1O Hankow Road TST KKday" },
  "4ba0732e-4f29-4cb7-8b5d-21be7d25657f": { label: "Bridal Tea House · hotel booking", place: hotelPlaces[0], aliases: "Hong Kong hotel Yau Ma Tei" },
  "55e59c43-5eea-42fb-9f25-542da7e8f370": { label: "Asia Boutique Inn · hotel booking", place: hotelPlaces[1], aliases: "Taipa Macau hotel" },
};

export function placeForBooking(places: LinkData["places"], bookingId: string, activityPlaceId?: string) {
  const placeId = boarding[bookingId]?.place ?? activityPlaceId;
  return places.find((place) => place.id === placeId);
}

export function bookingShortcuts(data: LinkData) {
  return data.bookings.filter((b) => b.status !== "CANCELLED" && !["PASSPORT", "TRAVEL_DOCUMENT", "IMMIGRATION", "WORK_DOCUMENT", "PERSONAL_DOCUMENT", "OTHER_DOCUMENT"].includes(b.type)).map((booking) => {
    const point = boarding[booking.id];
    const activity = data.itinerary.filter((i) => i.bookingId === booking.id)
      .sort((a, b) => a.date.localeCompare(b.date) || a.sequence - b.sequence)[0];
    const place = placeForBooking(data.places, booking.id, activity?.placeId);
    const date = activity?.date ?? (booking.startsAt ? DateTime.fromISO(booking.startsAt, { zone: booking.timezone ?? data.trip.timezone }).toISODate() : null);
    const skypark = booking.provider?.includes("Skypark Macau Tower");
    const slot = skypark && booking.startsAt ? [booking.startsAt, booking.endsAt]
      .filter((time): time is string => Boolean(time))
      .map((time) => DateTime.fromISO(time, { zone: data.trip.timezone }).toFormat("HH:mm")).join("–") : undefined;
    const phone = skypark ? "+85389888656" : booking.type === "CRUISE" ? booking.notes?.match(/\+852[ -]*\d{4}[ -]*\d{4}\b/)?.[0].replace(/[ -]/g, "") : undefined;
    const title = point?.label ?? booking.title;
    const directions = point?.destination ? links[point.destination].url : point?.place ? place?.mapsUrl : activity?.mapsUrl ?? place?.mapsUrl;
    return { booking, date, title, slot, phone, directions,
      aliases: [point?.aliases, title, booking.title, booking.provider, booking.location, "booking ticket voucher QR", statusLabel(booking)].filter(Boolean).join(" ") };
  }).sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));
}

export function statusLabel(b: Booking) {
  return { CONFIRMED: "Confirmed", PLACEHOLDER: "Pending", USED: "Used", CANCELLED: "Cancelled" }[b.status];
}
