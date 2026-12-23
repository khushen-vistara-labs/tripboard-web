"use client";

import { useEffect, useState } from "react";
import { itineraryDate } from "../../lib/dates/trip-time";
import { DateTime } from "luxon";
import { ExternalLink, Search } from "lucide-react";
import type { TripBoardData } from "../trip/use-tripboard-data";
import { bookingShortcuts, hotelPlaces, statusLabel } from "./booking-links";
import { cameraAdvice, cameras, handyGroups, hongKongTripId, links, checksByDate, type LinkId } from "./catalog";

function LinkButtons({ ids, primary }: { ids: LinkId[]; primary?: LinkId }) {
  return <div className="guide-actions">{ids.map((id) => <a className={id === primary ? "button primary" : "button secondary"} key={id} href={links[id].url} target="_blank" rel="noreferrer">{links[id].title}<ExternalLink size={13}/></a>)}</div>;
}

function DateGroup({ date, today, expanded, children }: { date: string; today: string; expanded: boolean; children: React.ReactNode }) {
  return <details className="trip-details" open={expanded}><summary>{date === today ? "Today · " : ""}{DateTime.fromISO(date).toFormat("ccc, d LLL")}</summary>{children}</details>;
}

export function TripLinks({ data, onOpenTicket }: { data: TripBoardData; onOpenTicket: (path?: string) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = data.demoMode ? "2026-12-28" : itineraryDate(DateTime.fromMillis(now, { zone: data.trip.timezone }), data.itinerary);
  const thisTrip = data.trip.id === hongKongTripId || data.demoMode;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => terms.every((term) => text.toLowerCase().includes(term));
  const filter = (ids: LinkId[], context = "") => ids.filter((id) => matches([links[id].title, links[id].aliases, context].join(" ")));
  const pins = thisTrip ? filter(cameras) : [];
  const tripDates = checksByDate(data.itinerary);
  const dates = thisTrip ? Object.keys(tripDates).sort((a, b) => Number(b === today) - Number(a === today) || a.localeCompare(b)).map((date) => ({
    date, ids: filter(tripDates[date].filter((id) => !cameras.includes(id)), DateTime.fromISO(date).toFormat("ccc d LLLL yyyy")),
  })).filter((day) => day.ids.length) : [];
  const bookings = bookingShortcuts(data).filter((entry) => matches(entry.aliases));
  const bookingDates = [...new Set(bookings.map((b) => b.date))].sort((a,b) => Number(b === today) - Number(a === today) || (a ?? "9999").localeCompare(b ?? "9999"));
  const groups = thisTrip ? Object.entries(handyGroups).map(([name, ids]) => ({ name, ids: filter(ids, name) })).filter((g) => g.ids.length) : [];
  const hotels = data.places.filter((p) => hotelPlaces.includes(p.id) && p.mapsUrl && matches("Hotel directions " + p.name));
  return <>
    <label className="search-field"><Search size={16}/><span className="sr-only">Search trip links</span><input type="search" placeholder="Search links, vouchers or operators" value={query} onChange={(e) => setQuery(e.target.value)}/></label>
    <div className="field-guide">
      {(pins.length > 0 || dates.length > 0) && <section className="guide-panel"><h3>Check Now</h3>
        {pins.length > 0 && <><LinkButtons ids={pins} primary="harbour"/><p>{cameraAdvice}</p></>}
        {dates.map(({ date, ids }) => <DateGroup key={date} date={date} today={today} expanded={date === today || terms.length > 0}><LinkButtons ids={ids}/></DateGroup>)}
      </section>}
      {bookings.length > 0 && <section className="guide-panel guide-checks"><h3>Tickets &amp; Booking Info</h3>{bookingDates.map((date) => {
        const rows = bookings.filter((b) => b.date === date).map(({ booking, title, slot, phone, directions }) => <article key={booking.id}><strong>{title}</strong><small> · {statusLabel(booking)}{slot && ` · ${slot}`}</small><div className="guide-actions">
          <a className="text-button" href={`/bookings?open=${booking.id}`}>Booking details</a>
          {booking.files.length === 1 && booking.files[0].path && <button className="text-button" onClick={() => void onOpenTicket(booking.files[0].path)}>Open voucher</button>}
          {booking.files.length > 1 && <a className="text-button" href={`/bookings?open=${booking.id}`}>Choose voucher</a>}
          {directions && <a className="text-button" href={directions} target="_blank" rel="noreferrer">Directions</a>}
          {phone && <a className="text-button" href={`tel:${phone}`}>Call operator</a>}
        </div></article>);
        return date ? <DateGroup key={date} date={date} today={today} expanded={date === today || terms.length > 0}>{rows}</DateGroup> : <div key="undated">{rows}</div>;
      })}</section>}
      {(groups.length > 0 || hotels.length > 0) && <section className="guide-panel"><h3>Handy Anytime</h3>{groups.map((group) => <details className="trip-details" key={group.name} open={terms.length > 0}><summary>{group.name}</summary><LinkButtons ids={group.ids}/></details>)}
        {hotels.length > 0 && <details className="trip-details" open={terms.length > 0}><summary>Hotel directions</summary><div className="guide-actions">{hotels.map((p) => <a className="button secondary" key={p.id} href={p.mapsUrl} target="_blank" rel="noreferrer">{p.name}<ExternalLink size={13}/></a>)}</div></details>}
      </section>}
      {!pins.length && !dates.length && !bookings.length && !groups.length && !hotels.length && <p className="mini-empty">No matching trip links.</p>}
    </div>
  </>;
}
