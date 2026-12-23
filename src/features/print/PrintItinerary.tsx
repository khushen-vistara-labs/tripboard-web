"use client";

import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import type { Booking, ItineraryItem } from "../../types/domain";
import { zoneLabel } from "../../lib/dates/trip-time";
import { formatDuration } from "../../lib/dates/duration";
import { bookingStatus, calendarDate, itineraryDays, journeyTime, travelArrangements, travellerNames, visitFacts, type PrintData, type PrintFormat } from "./itinerary";

const titles = { visitor: "Visitor Travel Itinerary", detailed: "Detailed Travel Itinerary" };

export function PrintItinerary({ data, format, preview, notice }: { data: PrintData; format: PrintFormat; preview: boolean; notice?: string }) {
  const visitor = format === "visitor";
  const [names, setNames] = useState<string>();
  const [purpose, setPurpose] = useState<string>();
  const travellers = names ?? travellerNames(data);
  const visit = visitFacts(data);
  const reason = purpose ?? visit.purpose;
  const days = itineraryDays(data);
  const { accommodation, journeys } = travelArrangements(data);
  return <main className="print-workspace">
    <nav className="print-controls" aria-label="Itinerary printing">
      <a className="button secondary" href={visitor ? "/immigration" : "/overview"}><ArrowLeft size={16}/>{visitor ? "Immigration" : "Trip at a Glance"}</a>
      <a className="button secondary" href={visitor ? "/overview/print" : "/immigration/print"}>{visitor ? "View detailed itinerary" : "View immigration itinerary"}</a>
      <button type="button" className="button primary" onClick={() => window.print()}><Printer size={16}/>Print or save PDF</button>
    </nav>
    {notice && <p className="print-notice" role="status">{notice}</p>}
    {visitor && <details className="print-personalise"><summary>Traveller names and purpose of visit</summary>
      <div className="form-stack"><label>Traveller names<input value={travellers} onChange={(e) => setNames(e.target.value)}/></label>
      <label>Purpose of visit<input value={reason} onChange={(e) => setPurpose(e.target.value)}/></label>
      <small>Use the spellings on your passports. Edits apply to this printout.</small></div>
    </details>}
    <article className="itinerary-paper" aria-label={titles[format]}>
      <header className="paper-heading">
        <p className="paper-trip">{data.trip.name}</p>
        <h1>{titles[format]}</h1>
        <p className="paper-dates">Travel dates · {calendarDate(data.trip.startDate)} – {calendarDate(data.trip.endDate)}</p>
        {preview && <small>Sample itinerary</small>}
      </header>
      {visitor && (travellers || reason || visit.dates) && <dl className="paper-facts">
        {travellers && <div><dt>Travellers</dt><dd>{travellers}</dd></div>}
        {reason && <div><dt>Purpose of visit</dt><dd>{reason}</dd></div>}
        {visit.dates && <div><dt>Visit dates</dt><dd>{visit.dates}</dd></div>}
      </dl>}
      {accommodation.length > 0 && <section className="paper-section"><h2>Accommodation</h2>
        <dl className="paper-rows">{accommodation.map(({ booking, name, address, dates }) => <div key={booking.id}>
          <dt>{dates || "Dates to be confirmed"}</dt>
          <dd><strong>{name}</strong> <span className="paper-status">· {bookingStatus(booking)}</span>
          {address && <span className="paper-address">{address}</span>}</dd>
        </div>)}</dl>
      </section>}
      {visitor && journeys.length > 0 && <section className="paper-section"><h2>Travel arrangements</h2>
        <dl className="paper-rows">{journeys.map(({ booking, item }) => <div key={booking.id}>
          <dt>{journeyTime(booking, item, data.trip.timezone)}</dt>
          <dd>{booking.title}{item?.plannedEndTime && <span className="paper-status"> · arrives {item.plannedEndTime.slice(0, 5)} {zoneLabel(item.details?.endTimezone)}{item.plannedStartTime && item.plannedEndTime < item.plannedStartTime ? " (+1)" : ""}</span>} <span className="paper-status">· {bookingStatus(booking)}</span></dd>
        </div>)}</dl>
      </section>}
      {visitor ? <section className="paper-section"><h2>Day-by-day itinerary</h2>
        <dl className="paper-rows">{days.map((day) => <div key={day.date}><dt>{calendarDate(day.date, "ccc, d LLL")}</dt><dd>{day.summary || "No activities scheduled"}</dd></div>)}</dl>
      </section> : days.map((day) => <section className="paper-day" key={day.date}>
        <h2>{calendarDate(day.date, "cccc, d LLLL yyyy")}</h2>
        {day.title && <p className="paper-theme">{day.title}</p>}
        {day.items.map((item) => <DetailedStop key={item.id} item={item} place={data.places.find((p) => p.id === item.placeId)?.address}
          booking={data.bookings.find((b) => b.id === item.bookingId && b.status !== "CANCELLED")}/>)}
        {!day.items.length && <p>No activities scheduled.</p>}
      </section>)}
      {!days.length && <p>No itinerary days have been added.</p>}
    </article>
  </main>;
}

function detailText(value: string) {
  // Keep saved map labels readable on paper and clickable in an exported PDF.
  return value.split(/(\[[^\]\n]+\]\(https:\/\/[^\s)]+\))/g).map((part, i) => {
    const match = /^\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
    return match ? <a key={i} href={match[2]}>{match[1]}</a> : part;
  });
}

function DetailedStop({ item, place, booking }: { item: ItineraryItem; place?: string; booking?: Booking }) {
  const d = item.details;
  const overnight = item.plannedStartTime && item.plannedEndTime && item.plannedEndTime < item.plannedStartTime;
  const clock = [item.plannedStartTime && [item.plannedStartTime.slice(0, 5), zoneLabel(d?.timezone)].join(" ").trim(),
    item.plannedEndTime && [item.plannedEndTime.slice(0, 5), zoneLabel(d?.endTimezone), overnight && "(+1)"].filter(Boolean).join(" ")].filter(Boolean).join("–");
  const description = [...new Set([item.description, item.transportInstructions, d?.quickNote].filter((v): v is string => Boolean(v)))];
  const instructions = description.join(" ").toLowerCase();
  const extra = (text?: string) => text && !instructions.includes(text.trim().toLowerCase().replace(/[.!]$/, "")) ? text : undefined;
  const departure = item.recommendedDepartureTime?.slice(0, 5);
  const meta = [
    departure && departure !== item.plannedStartTime?.slice(0, 5) && "Leave by " + departure,
    item.expectedDurationMinutes && !item.plannedEndTime && formatDuration(item.expectedDurationMinutes),
    booking && (booking.title === item.title ? bookingStatus(booking) : booking.title + " · " + bookingStatus(booking)),
  ].filter(Boolean).join("  ·  ");
  const facts = [
    ["Hours", d?.operatingHours], ["Food", d?.foodNearby?.join(" · ")], ["Dietary", d?.dietaryNote],
    ["Carry", d?.carry?.join(" · ")], ["Weather", d?.weather], ["Fare for two", d?.fareForTwo],
    ["Admission", d?.attractionCost], ["Backup", d?.fallback], ["Timing", d?.priorityRule],
    ["Planning", d?.planningAssumption], ["Notes", item.notes],
  ];
  return <article className="paper-stop">
    <header><span>{clock || "Flexible"}</span><h3>{item.title}</h3></header>
    <div className="paper-stop-body">
      {meta && <p className="paper-meta">{meta}</p>}
      {place && <p>{place}</p>}
      {description.map((v) => <p key={v}>{detailText(v)}</p>)}
      {d?.transportOptions?.map((opt, index) => <p key={index}><b>{opt.name}{opt.name === d.recommended && " (recommended)"}</b>
        {" · "}{[extra(opt.route), opt.approxDurationMinutes && formatDuration(opt.approxDurationMinutes), opt.approxCost, extra(opt.notes)].filter(Boolean).join(" · ")}</p>)}
      {facts.map(([label, value]) => value && !description.includes(value) && <p key={label}><b>{label}</b>{" · "}{detailText(value)}</p>)}
    </div>
  </article>;
}
