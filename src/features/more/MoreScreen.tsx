"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, BellRing, BookOpenCheck, CalendarClock, Check, ChevronRight, Cloud, Copy, Download, ExternalLink, Eye, FileImage, FileText, History, Link2, LockKeyhole, LogOut, MapPinned, MapPin, Pencil, Plane, Plus, RefreshCw, Settings, Share2, ShieldCheck, Smartphone, StickyNote, Ticket, Trash2, Upload, UserMinus, Users, Volume2, Wifi, XCircle } from "lucide-react";
import type { TripBoardData } from "../trip/use-tripboard-data";
import { getSupabaseBrowserClient } from "../../lib/supabase/client";
import { Modal } from "../../components/ui/Modal";
import { enqueueMutation } from "../../lib/offline/queue";
import type { Booking, Place, Priority, TripNote } from "../../types/domain";
import { formatDuration } from "../../lib/dates/duration";
import { zoneLabel, tripDateTimeInputValue, tripDateTimeToUtc } from "../../lib/dates/trip-time";
import { isGuideNote } from "../trip/note-sections";

import { TripLinks } from "../links/TripLinks";

type MoreSection = "overview" | "links" | "notes" | "bookings" | "places" | "alerts" | "members" | "activity" | "settings" | "install";
export interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }>; }

const sections: { id: MoreSection; label: string; help: string; icon: typeof Ticket }[] = [
  { id: "links", label: "Trip Links", help: "Live checks, vouchers and travel shortcuts", icon: Link2 },
  { id: "notes", label: "Trip Guide", help: "Quick reference for the moments you need it", icon: StickyNote },
  { id: "bookings", label: "Documents & files", help: "Bookings, travel records, and private files", icon: FileText },
  { id: "places", label: "Places", help: "Addresses and transport notes", icon: MapPin },
  { id: "alerts", label: "Trip alerts", help: "Reminders and notification preferences", icon: Bell },
  { id: "members", label: "Trip members", help: "Access and invitations", icon: Users },
  { id: "activity", label: "Activity history", help: "Who changed what and when", icon: History },
  { id: "settings", label: "Trip settings", help: "Timezone, export, and account", icon: Settings },
  { id: "install", label: "Install TripBoard", help: "Offline launch and Home Screen access", icon: Smartphone },
];

const supportedFileTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/jpeg", "image/png", "image/webp"];
const fileAccept = supportedFileTypes.join(",");
const documentTypes = [
  ["PASSPORT", "Passport"],
  ["IMMIGRATION", "Immigration / visa"],
  ["TRAVEL_DOCUMENT", "Travel document / PAR slip"],
  ["WORK_DOCUMENT", "Work or office document"],
  ["PERSONAL_DOCUMENT", "Personal document or photo"],
  ["OTHER_DOCUMENT", "Other document"],
] as const;

function isDocumentRecord(record: Pick<Booking, "type">) {
  return ["PASSPORT", "IMMIGRATION", "TRAVEL_DOCUMENT", "WORK_DOCUMENT", "PERSONAL_DOCUMENT", "OTHER_DOCUMENT"].includes(record.type);
}

function recordTypeLabel(record: Pick<Booking, "type">) {
  return isDocumentRecord(record)
    ? documentTypes.find(([value]) => value === record.type)?.[1] ?? "Document"
    : record.type.replaceAll("_", " ");
}

export function MoreScreen({ data, initialSection, installPrompt }: { data: TripBoardData; initialSection: MoreSection; installPrompt: InstallPromptEvent | null }) {
  const [section, setSection] = useState<MoreSection>(initialSection);
  const [message, setMessage] = useState("");
  useEffect(() => {
    queueMicrotask(() => { const requested = new URLSearchParams(window.location.search).get("section") as MoreSection | null; if (requested && sections.some((item) => item.id === requested)) setSection(requested); });
  }, []);

  const uploadBookingFile = async (bookingId: string, file: File) => {
    setMessage("");
    if (!supportedFileTypes.includes(file.type)) { setMessage("Choose a PDF, Word document, JPEG, PNG, or WebP file."); return; }
    if (file.size > 15 * 1024 * 1024) { setMessage("Files must be 15 MB or smaller."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setMessage("Connect Supabase before uploading private files."); return; }
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
    const id = crypto.randomUUID(); const path = `${data.trip.id}/${bookingId}/${id}-${safeName}`;
    if (!navigator.onLine) { await enqueueMutation({ tripId: data.trip.id, entity: "booking-file", command: "upload", payload: { id, bookingId, path, filename: safeName, mimeType: file.type, fileSize: file.size, file } }); setMessage("File saved on this device and queued for upload."); return; }
    const { error: uploadError } = await supabase.storage.from("booking-documents").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) { setMessage("The file could not be uploaded. Try again."); return; }
    const { error: metadataError } = await supabase.from("booking_files").insert({ id, trip_id: data.trip.id, booking_id: bookingId, storage_path: path, filename: safeName, mime_type: file.type, file_size: file.size });
    if (metadataError) { await supabase.storage.from("booking-documents").remove([path]); setMessage("The file could not be saved. Try again."); return; }
    setMessage("File uploaded privately."); await data.refresh();
  };

  const openTicket = async (path?: string) => {
    if (!path) { setMessage("This preview does not include the actual private file."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase) { setMessage("Sign in to open this private file."); return; }
    if (!navigator.onLine) { setMessage("Reconnect to open this private file."); return; }
    // Open on the tap so mobile browsers retain the user gesture while signing.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const { data: signed, error } = await supabase.storage.from("booking-documents").createSignedUrl(path, 120);
      if (error || !signed) throw new Error();
      if (tab) tab.location.replace(signed.signedUrl);
      else window.location.assign(signed.signedUrl);
    } catch {
      tab?.close();
      setMessage("The private file could not be opened. Try again.");
    }
  };
  const downloadFiles = async (files: { name: string; path?: string }[]) => {
    if (files.length === 0) { setMessage("Add a file before downloading."); return; }
    const paths = files.flatMap((file) => file.path ? [file] : []);
    if (paths.length === 0) { setMessage("This preview does not include an available private file."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase) { setMessage("Sign in to download private files."); return; }
    for (const file of paths) {
      const { data: blob, error } = await supabase.storage.from("booking-documents").download(file.path!);
      if (error || !blob) { setMessage("One or more files could not be downloaded. Try again."); return; }
      const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = file.name; document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setMessage(paths.length === 1 ? "Private file download started." : `${paths.length} private file downloads started.`);
  };
  const deleteBookingFile = async (file: { id?: string; path?: string }) => {
    if (!file.id || !file.path || !window.confirm("Delete this private file?")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase) return;
    if (!navigator.onLine) { await enqueueMutation({ tripId: data.trip.id, entity: "booking-file", command: "delete", payload: { fileId: file.id, path: file.path } }); setMessage("File deletion queued until you reconnect."); return; }
    const { error: storageError } = await supabase.storage.from("booking-documents").remove([file.path]);
    if (storageError) { setMessage("The private file could not be deleted."); return; }
    const { error: metadataError } = await supabase.rpc("delete_booking_file_metadata", { p_file_id: file.id });
    if (metadataError) { setMessage("The file was removed but its record needs cleanup. Refresh before uploading it again."); return; }
    setMessage("Private file deleted."); await data.refresh();
  };
  const replaceBookingFile = async (bookingId: string, oldFile: { id?: string; path?: string }, file: File) => {
    if (!oldFile.id || !oldFile.path) return; if (!supportedFileTypes.includes(file.type) || file.size > 15 * 1024 * 1024) { setMessage("Choose a PDF, Word document, JPEG, PNG, or WebP file up to 15 MB."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase) return; const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-"); const id = crypto.randomUUID(); const path = `${data.trip.id}/${bookingId}/${id}-${safeName}`;
    if (!navigator.onLine) { await enqueueMutation({ tripId: data.trip.id, entity: "booking-file", command: "replace", payload: { id, bookingId, path, filename: safeName, mimeType: file.type, fileSize: file.size, file, oldFileId: oldFile.id, oldPath: oldFile.path } }); setMessage("Replacement saved locally and queued until you reconnect."); return; }
    const { error: uploadError } = await supabase.storage.from("booking-documents").upload(path, file, { contentType: file.type, upsert: false }); if (uploadError) { setMessage("The replacement file could not be uploaded."); return; }
    const { error: metadataError } = await supabase.from("booking_files").insert({ id, trip_id: data.trip.id, booking_id: bookingId, storage_path: path, filename: safeName, mime_type: file.type, file_size: file.size }); if (metadataError) { await supabase.storage.from("booking-documents").remove([path]); setMessage("The replacement file could not be saved."); return; }
    const { error: oldStorageError } = await supabase.storage.from("booking-documents").remove([oldFile.path]); if (oldStorageError) { setMessage("The new file is ready, but the old file could not be cleaned up."); await data.refresh(); return; }
    const { error: oldMetadataError } = await supabase.rpc("delete_booking_file_metadata", { p_file_id: oldFile.id }); if (oldMetadataError) { setMessage("The file was replaced, but old metadata needs cleanup."); await data.refresh(); return; }
    setMessage("File replaced safely."); await data.refresh();
  };
  const deleteBookingSafely = async (booking: Booking) => {
    if (!window.confirm(`Delete “${booking.title}” and its ${booking.files.length} private file${booking.files.length === 1 ? "" : "s"}?`)) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase) return;
    if (!navigator.onLine) { for (const file of booking.files) if (file.id && file.path) await enqueueMutation({ tripId: data.trip.id, entity: "booking-file", command: "delete", payload: { fileId: file.id, path: file.path } }); await data.deleteBooking(booking.id); setMessage("Record deletion queued until you reconnect."); return; }
    const paths = booking.files.flatMap((file) => file.path ? [file.path] : []); if (paths.length) { const { error: cleanupError } = await supabase.storage.from("booking-documents").remove(paths); if (cleanupError) { setMessage("Private files could not be cleaned up, so the record was kept."); return; } }
    await data.deleteBooking(booking.id); setMessage("Record and private files deleted.");
  };

  return <>
    <header className="screen-header"><div><p className="eyebrow">TRIP TOOLS</p><h1>{section === "overview" ? "More" : sections.find((item) => item.id === section)?.label}</h1><p>{section === "overview" ? "Documents, places, alerts, members, and settings." : sections.find((item) => item.id === section)?.help}</p></div>{section === "links" ? <a className="button secondary" href="/more">Back to More</a> : section !== "overview" && <button className="button secondary" onClick={() => setSection("overview")}>Back to More</button>}</header>
    {message && <div className="notice-banner" role="status">{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}
    {section === "overview" && <Overview onOpen={setSection}/>}
    {section === "notes" && <ImportantNotes data={data}/>} {section === "bookings" && <Bookings data={data} onOpenTicket={openTicket} onDownload={downloadFiles} onUpload={uploadBookingFile} onReplaceFile={replaceBookingFile} onDeleteFile={deleteBookingFile} onDeleteBooking={deleteBookingSafely}/>}
    {section === "links" && <TripLinks data={data} onOpenTicket={openTicket}/>}
    {section === "places" && <Places data={data}/>}
    {section === "alerts" && <Alerts data={data} onMessage={setMessage}/>}
    {section === "members" && <Members data={data}/>}
    {section === "activity" && <ActivityHistory data={data}/>}
    {section === "settings" && <TripSettings data={data} onMessage={setMessage}/>}
    {section === "install" && <Install installPrompt={installPrompt}/>}
  </>;
}

function ImportantNotes({ data }: { data: TripBoardData }) {
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState<TripNote | null>(null); const [copied, setCopied] = useState<string | null>(null); const [largePhrase, setLargePhrase] = useState<TripNote | null>(null); const [largeHotel, setLargeHotel] = useState<Place | null>(null);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const warmVoices = () => { window.speechSynthesis.getVoices(); };
    warmVoices();
    window.speechSynthesis.addEventListener("voiceschanged", warmVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", warmVoices);
  }, []);
  const grouped = new Map<string, TripNote[]>(); for (const note of data.notes.filter(isGuideNote).sort((a, b) => a.sortOrder - b.sortOrder)) { const category = guideCategory(note.section); grouped.set(category, [...(grouped.get(category) ?? []), note]); }
  const copy = async (note: TripNote) => { const text = note.copyText || copyableFor(note.body); if (!text) return; await navigator.clipboard.writeText(text); setCopied(note.id); window.setTimeout(() => setCopied((id) => id === note.id ? null : id), 1800); };
  const copyAddress = async (address?: string) => { if (!address) return; await navigator.clipboard.writeText(address); setCopied("hotel-address"); window.setTimeout(() => setCopied((id) => id === "hotel-address" ? null : id), 1800); };
  const hotels = data.places.filter((place) => place.category?.toLowerCase().includes("hotel"));
  const hotel = hotels.find((place) => data.bookings.some((booking) => booking.type === "HOTEL" && booking.status === "CONFIRMED" && [booking.title, booking.provider].some((name) => name?.trim().toLowerCase() === place.name.trim().toLowerCase()))) ?? hotels[0];
  const guideCategories = [...new Set(data.notes.filter(isGuideNote).map((note) => guideCategory(note.section)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const category = (name: string) => grouped.get(name) ?? [];
  const phrases = category("Food & language");
  const additionalCategories = [...grouped.keys()].filter((name) => !["Food & language", "Emergency / Help", "After landing", "Money", "Macau", "Connectivity", "Transport", "Food"].includes(name));
  return <><div className="guide-toolbar"><button className="button secondary" onClick={() => setAdding(true)}><Plus size={16}/> Add reference</button></div><section className="field-guide">{phrases.length > 0 && <section className="guide-panel guide-phrases"><GuideHeading icon="🍜" title="Essentials & language"/><div className="phrase-grid">{phrases.map((phrase, index) => <PhraseCard key={phrase.id} note={phrase} featured={index === 0} copied={copied} onCopy={copy} onShowLarge={setLargePhrase} onEdit={setEditing} onDelete={() => void data.deleteNote(phrase.id)}/>)}</div></section>}{hotel && <section className="guide-panel guide-hotel"><GuideHeading icon="🏨" title="Get me home"/><strong>{hotel.name}</strong><address>{hotel.address}</address><div className="guide-actions"><button className="text-button" onClick={() => void copyAddress(hotel.address)}><Copy size={14}/>{copied === "hotel-address" ? "Copied" : "Copy address"}</button><button className="text-button" onClick={() => setLargeHotel(hotel)}>Show large</button>{hotel.mapsUrl && <a className="text-button" href={hotel.mapsUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open map</a>}</div></section>}{category("Emergency / Help").length > 0 && <section className="guide-panel guide-checks guide-emergency"><GuideHeading icon={guideIcon("Emergency / Help")} title="Emergency / Help"/>{category("Emergency / Help").map((note) => <GuideReference key={note.id} note={note} copied={copied} onCopy={copy} onEdit={setEditing} onDelete={() => void data.deleteNote(note.id)}/>)}</section>}{category("After landing").map((note) => <section className="guide-panel guide-sequence" key={note.id}><GuideHeading icon="✈️" title="After landing at HKG"/><ol>{splitPoints(note.body).map((step, index) => <li key={step}><span>{index + 1}</span>{step}</li>)}</ol>{note.summary && <aside className="guide-warning"><strong>Airport cash</strong><p>{note.summary}</p></aside>}<GuideActions note={note} copied={copied} onCopy={copy} onEdit={setEditing} onDelete={() => void data.deleteNote(note.id)}/></section>)}{category("Money").length > 0 && <section className="guide-panel guide-money"><GuideHeading icon="💳" title="Money & payments"/><div className="guide-rules">{category("Money").map((note) => <MoneyReference key={note.id} note={note} onEdit={setEditing} onDelete={() => void data.deleteNote(note.id)}/>)}</div></section>}{["Macau", "Connectivity", "Transport", "Food"].map((name) => category(name).length ? <section className="guide-panel guide-checks" key={name}><GuideHeading icon={guideIcon(name)} title={name}/>{category(name).map((note) => <GuideReference key={note.id} note={note} copied={copied} onCopy={copy} onEdit={setEditing} onDelete={() => void data.deleteNote(note.id)}/>)}</section> : null)}{additionalCategories.map((name) => <section className="guide-panel guide-checks" key={name}><GuideHeading icon={guideIcon(name)} title={name}/>{category(name).map((note) => <GuideReference key={note.id} note={note} copied={copied} onCopy={copy} onEdit={setEditing} onDelete={() => void data.deleteNote(note.id)}/>)}</section>)}</section>{grouped.size === 0 && <div className="panel empty-state"><StickyNote size={28}/><h3>No quick references yet</h3><p>Add a reusable phrase, payment rule, or travel essential.</p></div>}{largePhrase && <Modal title={largePhrase.title} description="Show this directly to staff." onClose={() => setLargePhrase(null)}><div className="large-phrase"><strong>{largePhrase.copyText || copyableFor(largePhrase.body)}</strong><span>{friendlyPronunciation(largePhrase)}</span><p>{phraseMeaning(largePhrase)}</p></div></Modal>}{largeHotel && <Modal title="Get me home" description={largeHotel.name} onClose={() => setLargeHotel(null)}><div className="large-address"><strong>{largeHotel.address}</strong><p>{largeHotel.name}</p></div></Modal>}{adding && <NoteModal categories={guideCategories} onClose={() => setAdding(false)} onSave={async (note) => { await data.addNote(note); setAdding(false); }}/>} {editing && <NoteModal categories={guideCategories} note={editing} onClose={() => setEditing(null)} onSave={async (note) => { await data.editNote(editing.id, note); setEditing(null); }}/>}</>;
}

function GuideHeading({ icon, title }: { icon: string; title: string }) { return <h3><span aria-hidden="true">{icon}</span>{title}</h3>; }
function MoneyReference({ note, onEdit, onDelete }: { note: TripNote; onEdit: (note: TripNote) => void; onDelete: () => void }) { const isDcc = note.title.toLowerCase() === "atm"; const rules = (note.summary ?? summaryFor(note.body)).split(" · "); return <article className={isDcc ? "money-reference dcc-reference" : "money-reference"}><strong>{note.title}</strong>{isDcc ? <p className="dcc-rule"><b>Choose HKD</b><span>·</span><b>Decline INR conversion / DCC</b></p> : <ul className="money-rules">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>}<details className="guide-detail-toggle"><summary>{isDcc ? "ATM guidance" : "Payment details"}</summary><p>{note.body}</p></details><GuideAdmin note={note} onEdit={onEdit} onDelete={onDelete}/></article>; }
function GuideReference({ note, copied, onCopy, onEdit, onDelete }: { note: TripNote; copied: string | null; onCopy: (note: TripNote) => Promise<void>; onEdit: (note: TripNote) => void; onDelete: () => void }) { return <article><strong>{note.title}</strong><ul>{referenceItems(note).map((item) => <li key={item}>{item}</li>)}</ul>{note.body && <details className="guide-detail-toggle"><summary>{detailLabel(note)}</summary><p>{note.body}</p></details>}<GuideActions note={note} copied={copied} onCopy={onCopy} onEdit={onEdit} onDelete={onDelete}/></article>; }
function PhraseCard({ note, featured, copied, onCopy, onShowLarge, onEdit, onDelete }: { note: TripNote; featured: boolean; copied: string | null; onCopy: (note: TripNote) => Promise<void>; onShowLarge: (note: TripNote) => void; onEdit: (note: TripNote) => void; onDelete: () => void }) { return <article className={`phrase-card${featured ? " featured" : ""}`}><div className="phrase-card-heading"><div><p>{note.title}</p><strong className="phrase-chinese">{note.copyText || copyableFor(note.body)}</strong></div><button className="phrase-speak" onClick={() => speakPhrase(note)} aria-label={`Play the easy pronunciation for ${note.title}`} title="Play easy pronunciation"><Volume2 size={18}/></button></div><p className="phrase-pronunciation">Say it like: {friendlyPronunciation(note)}</p><p className="phrase-meaning">Meaning: {phraseMeaning(note)}</p><div className="phrase-card-actions"><button className="text-button" onClick={() => void onCopy(note)}><Copy size={14}/>{copied === note.id ? "Copied" : "Copy"}</button><button className="text-button" onClick={() => onShowLarge(note)}>Show large</button><GuideAdmin note={note} onEdit={onEdit} onDelete={onDelete}/></div></article>; }
function GuideActions({ note, copied, onCopy, onEdit, onDelete }: { note: TripNote; copied: string | null; onCopy: (note: TripNote) => Promise<void>; onEdit: (note: TripNote) => void; onDelete: () => void }) { return <div className="guide-actions">{(note.copyText || copyableFor(note.body)) && <button className="text-button" onClick={() => void onCopy(note)}><Copy size={14}/>{copied === note.id ? "Copied" : "Copy"}</button>}<GuideAdmin note={note} onEdit={onEdit} onDelete={onDelete}/></div>; }
function GuideAdmin({ note, onEdit, onDelete }: { note: TripNote; onEdit: (note: TripNote) => void; onDelete: () => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => { if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) close(); };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, []);
  return <details className="guide-admin" ref={menu}><summary aria-label="Edit guide reference">•••</summary><div><button className="text-button" onClick={() => { close(); onEdit(note); }}><Pencil size={14}/> Edit</button><button className="text-button danger" onClick={() => { close(); if (window.confirm(`Delete “${note.title}”?`)) onDelete(); }}><Trash2 size={14}/> Delete</button></div></details>;
}

function guideCategory(section: string) { const value = section.toLowerCase(); if (value.includes("arrival") || value.includes("after landing")) return "After landing"; if (value.includes("food") && value.includes("strategy")) return "Food"; if (value.includes("food") || value.includes("language")) return "Food & language"; if (value.includes("money")) return "Money"; if (value.includes("transport") || value.includes("octopus")) return "Transport"; if (value.includes("connect")) return "Connectivity"; if (value.includes("macau")) return "Macau"; return section; }
function guideIcon(category: string) { return ({ "Food & language": "🍜", Money: "💳", Transport: "🚇", Connectivity: "📶", Macau: "🇲🇴", "Emergency / Help": "🆘", Essentials: "🧳" } as Record<string, string>)[category] ?? "📌"; }
function summaryFor(body: string) { const sentence = body.split(/(?<=[.!?。])\s+/)[0] ?? body; return sentence.length > 118 ? `${sentence.slice(0, 115)}…` : sentence; }
function copyableFor(body: string) { return body.match(/[\u3400-\u9fff][\u3400-\u9fff，。]+/)?.[0]; }
function phrasePronunciation(note: TripNote) { return note.pronunciation || (note.title.toLowerCase().includes("no beef") ? "m4 jiu3 ngau4 juk6, m4 jiu3 ngau4 tong1" : "Add pronunciation"); }
function friendlyPronunciation(note: TripNote) { return note.title.toLowerCase().includes("no beef") ? "Mmm yiu ngow yook, mmm yiu ngow tong." : phrasePronunciation(note).replace(/\d/g, ""); }
function phraseMeaning(note: TripNote) { return note.meaning || (note.title.toLowerCase().includes("no beef") ? "No beef, no beef broth." : note.summary || summaryFor(note.body)); }
function speakPhrase(note: TripNote) {
  if (!("speechSynthesis" in window)) return;
  const chinese = note.copyText || copyableFor(note.body);
  const easyPronunciation = friendlyPronunciation(note);
  if (!easyPronunciation || easyPronunciation === "Add pronunciation") return;

  const engine = window.speechSynthesis;
  const voices = engine.getVoices();
  if (!voices.length) {
    // Loading the voice list is asynchronous on Safari/Chromium. Wait for it
    // instead of using the temporary default voice on the first button press.
    let retried = false;
    const retry = () => { if (retried) return; retried = true; engine.removeEventListener("voiceschanged", retry); speakPhrase(note); };
    engine.addEventListener("voiceschanged", retry, { once: true });
    window.setTimeout(() => { if (retried) return; retried = true; engine.removeEventListener("voiceschanged", retry); if (engine.getVoices().length) speakPhrase(note); }, 500);
    return;
  }
  const cantoneseVoice = voices.find((voice) => /^(yue|zh-hk|zh-mo)/i.test(voice.lang));
  const englishVoice = voices.find((voice) => /^en(-|$)/i.test(voice.lang));
  // Most devices do not ship a Cantonese voice. In that case, say the practical
  // English pronunciation shown on the card through an explicit English voice.
  const speech = new SpeechSynthesisUtterance(cantoneseVoice && chinese ? chinese : easyPronunciation);
  speech.lang = cantoneseVoice?.lang ?? englishVoice?.lang ?? "en-US";
  speech.voice = cantoneseVoice ?? englishVoice ?? null;
  speech.rate = 0.82;
  engine.cancel();
  engine.resume();
  engine.speak(speech);
}
function splitPoints(value: string) { return value.split(/(?:\r?\n|[•;]|(?<=\.)\s+)/).map((item) => item.trim()).filter(Boolean); }
function referenceItems(note: TripNote) { const source = note.summary || note.body; return source.includes(" · ") ? source.split(" · ").map((item) => item.trim()).filter(Boolean) : splitPoints(source); }
function detailLabel(note: TripNote) { return note.title === "Useful apps" ? "What each app is for" : note.title === "Macau day essentials" ? "Macau details" : "More detail"; }

function NoteModal({ note, categories, onClose, onSave }: { note?: TripNote; categories: string[]; onClose: () => void; onSave: (note: Pick<TripNote, "section" | "title" | "body" | "summary" | "icon" | "copyText" | "pronunciation" | "meaning">) => Promise<void> }) {
  const newCategoryValue = "__new_category__";
  const existingCategory = note ? guideCategory(note.section) : undefined;
  const availableCategories = [...new Set([...categories, existingCategory].filter((category): category is string => Boolean(category)))];
  const initialSection = existingCategory ?? "";
  const [selectedCategory, setSelectedCategory] = useState(initialSection);
  const [newCategory, setNewCategory] = useState(availableCategories.includes(initialSection) ? "" : initialSection);
  const [title, setTitle] = useState(note?.title ?? ""); const [summary, setSummary] = useState(note?.summary ?? ""); const [body, setBody] = useState(note?.body ?? ""); const [icon, setIcon] = useState(note?.icon ?? ""); const [copyText, setCopyText] = useState(note?.copyText ?? ""); const [pronunciation, setPronunciation] = useState(note?.pronunciation ?? ""); const [meaning, setMeaning] = useState(note?.meaning ?? ""); const [saving, setSaving] = useState(false);
  const section = selectedCategory === newCategoryValue ? newCategory.trim() : selectedCategory;

  return <Modal title={note ? "Edit quick reference" : "Add quick reference"} description="Keep it reusable and easy to scan while travelling." onClose={onClose}><form className="form-stack" onSubmit={async (event) => { event.preventDefault(); setSaving(true); await onSave({ section, title, summary, body, icon, copyText, pronunciation, meaning }); setSaving(false); }}><label>Category<select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} required>{!note && <option value="" disabled>Choose a category</option>}{availableCategories.map((category) => <option key={category} value={category}>{category}</option>)}<option value={newCategoryValue}>New category…</option></select></label>{selectedCategory === newCategoryValue && <label>New category<input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} maxLength={80} required placeholder="e.g. Hotel, Emergency, Shopping"/></label>}<label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required placeholder="e.g. Choose HKD at the ATM"/></label><label>Short answer<input value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={240} placeholder="The one-line answer shown on the guide"/></label><label>Chinese phrase <span className="optional">optional</span><input value={copyText} onChange={(event) => setCopyText(event.target.value)} placeholder="Text to show and copy"/></label><label>Easy pronunciation <span className="optional">optional</span><input value={pronunciation} onChange={(event) => setPronunciation(event.target.value)} placeholder="e.g. mmm yiu ngow yook"/></label><label>English meaning <span className="optional">optional</span><input value={meaning} onChange={(event) => setMeaning(event.target.value)} placeholder="What the phrase means"/></label><label>Icon <span className="optional">optional</span><input value={icon} onChange={(event) => setIcon(event.target.value)} maxLength={16} placeholder="e.g. 💳"/></label><label>More detail<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={6} required placeholder="Extra context shown only when opened"/></label><div className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : "Save reference"}</button></div></form></Modal>;
}

function Overview({ onOpen }: { onOpen: (section: MoreSection) => void }) {
  return <div className="more-grid"><a className="more-overview-link" href="/overview"><span className="more-icon more-overview"><MapPinned size={20}/></span><div><strong>Trip at a Glance</strong><p>Your full route, day by day, in seconds</p></div><ChevronRight size={18}/></a>{sections.map((item) => { const Icon = item.icon; const content = <><span className={`more-icon more-${item.id}`}><Icon size={20}/></span><div><strong>{item.label}</strong><p>{item.help}</p></div><ChevronRight size={18}/></>; return item.id === "links" ? <a className="more-overview-link" key={item.id} href="/more?section=links">{content}</a> : <button key={item.id} onClick={() => onOpen(item.id)}>{content}</button>; })}<article className="security-card"><ShieldCheck size={21}/><div><strong>Private by design</strong><p>Trip records and private files are only available to active members.</p></div></article><article className="sync-card"><Cloud size={21}/><div><strong>Everything is synced</strong><p>Offline changes automatically retry when you reconnect.</p></div></article></div>;
}

function Bookings({ data, onOpenTicket, onDownload, onUpload, onReplaceFile, onDeleteFile, onDeleteBooking }: { data: TripBoardData; onOpenTicket: (path?: string) => Promise<void>; onDownload: (files: { name: string; path?: string }[]) => Promise<void>; onUpload: (bookingId: string, file: File) => Promise<void>; onReplaceFile: (bookingId: string, oldFile: { id?: string; path?: string }, file: File) => Promise<void>; onDeleteFile: (file: { id?: string; path?: string }) => Promise<void>; onDeleteBooking: (booking: Booking) => Promise<void> }) {
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState<Booking | null>(null); const [selected, setSelected] = useState<Booking | null>(null); const [filter, setFilter] = useState<"all" | "travel" | "documents">("all"); const handledOpen = useRef(false);
  useEffect(() => { if (handledOpen.current) return; const booking = data.bookings.find((item) => item.id === new URLSearchParams(window.location.search).get("open")); if (booking) { handledOpen.current = true; queueMicrotask(() => setSelected(booking)); } }, [data.bookings]);
  const cancel = async (booking: Booking) => { await data.editBooking(booking.id, { type: booking.type, title: booking.title, provider: booking.provider, reference: booking.reference, startsAt: booking.startsAt, location: booking.location, travellers: booking.travellers, amount: booking.amount, currency: booking.currency, notes: booking.notes, status: "CANCELLED" }); };
  const records = data.bookings.filter((record) => {
    if (filter === "all") return true;
    return filter === "documents" ? isDocumentRecord(record) : !isDocumentRecord(record);
  });
  const addFiles = async (recordId: string, files: File[]) => { for (const file of files) await onUpload(recordId, file); };
  return <><div className="records-toolbar"><div className="record-filters" aria-label="Filter records"><button className={filter === "all" ? "active" : ""} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button><button className={filter === "travel" ? "active" : ""} aria-pressed={filter === "travel"} onClick={() => setFilter("travel")}>Travel bookings</button><button className={filter === "documents" ? "active" : ""} aria-pressed={filter === "documents"} onClick={() => setFilter("documents")}>Documents</button></div><button className="button primary" onClick={() => setAdding(true)}><Plus size={16}/> Add record</button></div><section className="booking-list">{records.map((booking) => { const isDocument = isDocumentRecord(booking); const hasDownloadableFiles = booking.files.some((file) => Boolean(file.path)); const Icon = isDocument ? FileText : Plane; return <article className={`panel booking-card${isDocument ? " document-card" : ""}`} key={booking.id}><div className="booking-icon"><Icon size={21}/></div><button className="booking-main booking-open" onClick={() => setSelected(booking)}><div className="booking-title"><span>{isDocument ? "DOCUMENT" : booking.type}</span><h2>{booking.title}</h2><p>{isDocument ? [booking.provider && `Issued by ${booking.provider}`, booking.travellers?.length && `For ${booking.travellers.join(", ")}`].filter(Boolean).join(" · ") || "Private file" : booking.provider || "Provider not added"}</p></div><div className="booking-details"><span><CalendarClock size={15}/>{booking.startsAt ? new Intl.DateTimeFormat("en", { dateStyle: "medium", ...(isDocument ? {} : { timeStyle: "short" }), timeZone: booking.timezone ?? data.trip.timezone }).format(new Date(booking.startsAt)) + (booking.timezone ? " " + zoneLabel(booking.timezone) : "") : isDocument ? "No date added" : "Date to be confirmed"}</span><span><BookOpenCheck size={15}/>{isDocument ? "Document no." : "Reference"} <b>{booking.reference || (booking.files.length ? `${booking.files.length} file${booking.files.length === 1 ? "" : "s"}` : "Not added")}</b></span></div></button><div className="booking-actions"><span className={`booking-status ${isDocument ? "record-private" : `status-${booking.status.toLowerCase()}`}`}><Check size={13}/>{isDocument ? "PRIVATE" : booking.status}</span><div className="record-actions"><button className="record-icon-button" aria-label={`View ${booking.title}`} title="View details" onClick={() => setSelected(booking)}><Eye size={17}/></button><button className="record-icon-button" aria-label={`Download files for ${booking.title}`} title={hasDownloadableFiles ? "Download files" : "Add a file before downloading"} disabled={!hasDownloadableFiles} onClick={() => void onDownload(booking.files)}><Download size={17}/></button><label className="record-icon-button upload-button" aria-label={`Add file to ${booking.title}`} title="Add file"><Upload size={17}/><input aria-label={`Add file to ${booking.title}`} type="file" accept={fileAccept} onChange={(event) => { const file = event.target.files?.[0]; if (file) void onUpload(booking.id, file); event.currentTarget.value = ""; }}/></label></div></div></article>; })}{records.length === 0 && <div className="panel empty-state"><FileText size={28}/><h3>{data.bookings.length ? "No matching records" : "No documents or bookings yet"}</h3><p>{data.bookings.length ? "Try a different filter." : "Save a booking, passport, PAR slip, immigration paper, photo, or work document."}</p></div>}</section>
    {adding && <RecordFormModal timezone={data.trip.timezone} onClose={() => setAdding(false)} onSave={async (booking, files) => { const id = await data.addBooking(booking); await addFiles(id, files); setAdding(false); }}/>} {editing && <RecordFormModal timezone={editing.timezone ?? data.trip.timezone} booking={editing} onClose={() => setEditing(null)} onSave={async (booking, files) => { await data.editBooking(editing.id, booking); await addFiles(editing.id, files); setEditing(null); }}/>} {selected && <BookingDetailModal booking={data.bookings.find((item) => item.id === selected.id) ?? selected} timezone={selected.timezone ?? data.trip.timezone} onClose={() => setSelected(null)} onEdit={() => { setEditing(selected); setSelected(null); }} onCancel={async () => { await cancel(selected); setSelected(null); }} onDelete={async () => { await onDeleteBooking(selected); setSelected(null); }} onOpenTicket={onOpenTicket} onDownload={onDownload} onReplaceFile={onReplaceFile} onDeleteFile={onDeleteFile}/>}
  </>;
}

type EditableBooking = Omit<Booking, "id" | "tripId" | "files">;
function RecordFormModal({ booking, timezone, onClose, onSave }: { booking?: Booking; timezone: string; onClose: () => void; onSave: (booking: EditableBooking, files: File[]) => Promise<void> }) {
  const initialIsDocument = booking ? isDocumentRecord(booking) : false;
  const [recordKind, setRecordKind] = useState<"booking" | "document">(initialIsDocument ? "document" : "booking");
  const [title, setTitle] = useState(booking?.title ?? ""); const [type, setType] = useState(booking?.type ?? "OTHER"); const [provider, setProvider] = useState(booking?.provider ?? ""); const [reference, setReference] = useState(booking?.reference ?? ""); const [startsAt, setStartsAt] = useState(tripDateTimeInputValue(booking?.startsAt, timezone)); const [location, setLocation] = useState(booking?.location ?? ""); const [travellers, setTravellers] = useState(booking?.travellers?.join(", ") ?? ""); const [amount, setAmount] = useState(booking?.amount ?? ""); const [currency, setCurrency] = useState(booking?.currency ?? "INR"); const [notes, setNotes] = useState(booking?.notes ?? ""); const [status, setStatus] = useState<Booking["status"]>(booking?.status ?? "CONFIRMED"); const [files, setFiles] = useState<File[]>([]); const [saving, setSaving] = useState(false);
  const isDocument = recordKind === "document";
  const submitting = useRef(false);
  const [saveError, setSaveError] = useState("");
  const setKind = (next: "booking" | "document") => { setRecordKind(next); if (next === "document" && !isDocumentRecord({ type })) setType("TRAVEL_DOCUMENT"); if (next === "booking") { if (isDocumentRecord({ type })) setType("OTHER"); if (startsAt.length === 10) setStartsAt(`${startsAt}T00:00`); } };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setSaving(true); setSaveError("");
    try {
      const input = isDocument ? startsAt.slice(0, 10) : startsAt;
      // An unrelated edit must preserve the exact stored instant (including seconds).
      const savedStartsAt = input === tripDateTimeInputValue(booking?.startsAt, timezone, isDocument)
        ? booking?.startsAt : tripDateTimeToUtc(input, timezone, isDocument);
      await onSave({ title: title.trim(), type, provider: provider.trim() || undefined, reference: reference.trim() || undefined, startsAt: savedStartsAt, location: isDocument ? undefined : location.trim() || undefined, travellers: travellers.split(",").map((value) => value.trim()).filter(Boolean), amount: isDocument || !amount ? undefined : amount, currency: isDocument || !amount ? undefined : currency, notes: notes.trim() || undefined, status: isDocument ? "CONFIRMED" : status }, files);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "This record could not be saved. Try again.");
    } finally {
      submitting.current = false; setSaving(false);
    }
  };
  return <Modal title={booking ? isDocument ? "Edit document" : "Edit booking" : "Add document or booking"} description="Keep travel confirmations and the important files you may need together." onClose={onClose} wide><form className="form-stack" onSubmit={submit}><div className="record-kind-picker" role="group" aria-label="Record type"><button type="button" className={recordKind === "booking" ? "active" : ""} onClick={() => setKind("booking")}><Plane size={16}/> Travel booking</button><button type="button" className={recordKind === "document" ? "active" : ""} onClick={() => setKind("document")}><FileText size={16}/> Document / file</button></div>{isDocument ? <><label>Document name<input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="e.g. Alex's passport or PAR slip"/></label><div className="form-grid"><label>Category<select value={type} onChange={(event) => setType(event.target.value)}>{documentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Issuer or source<input value={provider} onChange={(event) => setProvider(event.target.value)} placeholder="Government, employer, airline…"/></label><label>Document number <span className="optional">optional</span><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Passport, visa, or employee ID number"/></label><label>Relevant date <span className="optional">expiry, issue, or travel date</span><input type="date" value={startsAt.slice(0, 10)} onChange={(event) => setStartsAt(event.target.value)}/></label></div><label>For / owner <span className="optional">comma separated</span><input value={travellers} onChange={(event) => setTravellers(event.target.value)} placeholder="Alex, Sam"/></label><div className="form-upload-field"><span>Attach files <small>PDF, Word, JPEG, PNG, or WebP · up to 15 MB each</small></span><label className="file-picker"><Upload size={16}/> Choose files<input type="file" accept={fileAccept} multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))}/></label>{files.length > 0 && <p>{files.map((file) => file.name).join(", ")}</p>}</div><label>Notes <span className="optional">optional</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="What this document is for, where it may be needed, or a reminder…"/></label></> : <><label>Booking title<input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="e.g. Ferry to Macau"/></label><div className="form-grid"><label>Type<select value={type} onChange={(event) => setType(event.target.value)}>{["FLIGHT","HOTEL","ATTRACTION","FERRY","CRUISE","THEME_PARK","CABLE_CAR","TOUR","INSURANCE","ESIM","OTHER"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Status<select value={status} onChange={(event) => setStatus(event.target.value as Booking["status"])}><option>PLACEHOLDER</option><option>CONFIRMED</option><option>USED</option><option>CANCELLED</option></select></label><label>Provider<input value={provider} onChange={(event) => setProvider(event.target.value)} placeholder="Airline, hotel, operator"/></label><label>Reference<input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Confirmation or ticket number"/></label><label>Date and time<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)}/></label><label>Location<input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Terminal, hotel, meeting point"/></label></div><label>Travellers <span className="optional">comma separated</span><input value={travellers} onChange={(event) => setTravellers(event.target.value)} placeholder="Alex, Sam"/></label><div className="form-grid"><label>Amount<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00"/></label><label>Currency<select value={currency} onChange={(event) => setCurrency(event.target.value)}><option>INR</option><option>HKD</option><option>MOP</option><option>USD</option><option>EUR</option><option>GBP</option></select></label></div><label>Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="Check-in instructions, baggage, cancellation terms…"/></label></>}{saveError && <p role="alert">{saveError}</p>}<div className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : booking ? isDocument ? "Save document" : "Save booking" : isDocument ? "Save document" : "Add booking"}</button></div></form></Modal>;
}

function BookingDetailModal({ booking, timezone, onClose, onEdit, onCancel, onDelete, onOpenTicket, onDownload, onReplaceFile, onDeleteFile }: { booking: Booking; timezone: string; onClose: () => void; onEdit: () => void; onCancel: () => Promise<void>; onDelete: () => Promise<void>; onOpenTicket: (path?: string) => Promise<void>; onDownload: (files: { name: string; path?: string }[]) => Promise<void>; onReplaceFile: (bookingId: string, oldFile: { id?: string; path?: string }, file: File) => Promise<void>; onDeleteFile: (file: { id?: string; path?: string }) => Promise<void> }) {
  const isDocument = isDocumentRecord(booking);
  const dateLabel = isDocument ? "Relevant date" : "Date and time";
  const dateValue = booking.startsAt ? new Intl.DateTimeFormat("en", { dateStyle: "full", ...(isDocument ? {} : { timeStyle: "short" }), timeZone: timezone }).format(new Date(booking.startsAt)) + (booking.timezone ? " " + zoneLabel(booking.timezone) : "") : isDocument ? "Not added" : "Not confirmed";
  return <Modal title={booking.title} description={`${recordTypeLabel(booking)} · ${isDocument ? "Private document" : booking.status}`} onClose={onClose} wide><div className="detail-grid"><div><span>{isDocument ? "Issuer or source" : "Provider"}</span><strong>{booking.provider || "Not added"}</strong></div><div><span>{isDocument ? "Document number" : "Reference"}</span><strong className="reference-value">{booking.reference || "Not added"}</strong></div><div><span>{dateLabel}</span><strong>{dateValue}</strong></div>{isDocument ? <div><span>For / owner</span><strong>{booking.travellers?.join(", ") || "Not added"}</strong></div> : <><div><span>Location</span><strong>{booking.location || "Not added"}</strong></div><div><span>Travellers</span><strong>{booking.travellers?.join(", ") || "Not added"}</strong></div><div><span>Amount</span><strong>{booking.amount ? `${booking.currency} ${booking.amount}` : "Not added"}</strong></div></>}</div>{booking.notes && <section className="detail-notes"><h3>Notes</h3><p>{booking.notes}</p></section>}<section className="detail-files"><h3>Files</h3>{booking.files.length === 0 ? <div className="mini-empty">No files uploaded yet.</div> : booking.files.map((file) => <article key={file.path ?? file.name}><button className="file-open" onClick={() => void onOpenTicket(file.path)}>{file.kind === "Image" || file.kind === "QR" ? <FileImage size={16}/> : <FileText size={16}/>}<span><strong>{file.name}</strong><small>Open private file</small></span><ExternalLink size={14}/></button><button className="text-button" onClick={() => void onDownload([file])}><Download size={13}/> Download</button><label className="text-button upload-button"><RefreshCw size={13}/> Replace<input aria-label={`Replace ${file.name}`} type="file" accept={fileAccept} onChange={(event) => { const replacement = event.target.files?.[0]; if (replacement) void onReplaceFile(booking.id, file, replacement); event.currentTarget.value = ""; }}/></label><button className="text-button danger" onClick={() => void onDeleteFile(file)}><Trash2 size={13}/> Delete</button></article>)}</section><div className="form-actions detail-actions"><button className="button secondary" onClick={onEdit}><Pencil size={14}/> Edit</button>{!isDocument && booking.status !== "CANCELLED" && <button className="button secondary" onClick={() => void onCancel()}><XCircle size={14}/> Cancel booking</button>}<button className="button danger" onClick={() => void onDelete()}><Trash2 size={14}/> Delete {isDocument ? "document" : "booking"}</button></div></Modal>;
}

function Places({ data }: { data: TripBoardData }) {
  const [search, setSearch] = useState(""); const [adding, setAdding] = useState(false); const [editing, setEditing] = useState<Place | null>(null); const [selected, setSelected] = useState<Place | null>(null);
  const places = data.places.filter((place) => `${place.name} ${place.neighbourhood ?? ""} ${place.category ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  return <><div className="section-actions"><button className="button primary" onClick={() => setAdding(true)}><Plus size={16}/> Add place</button></div><section className="panel places-panel"><label className="search-field"><MapPin size={16}/><span className="sr-only">Search places</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search places or neighbourhoods"/></label><div className="places-list">{places.map((place) => <article key={place.id}><span className="place-pin"><MapPin size={17}/></span><button className="place-open" onClick={() => setSelected(place)}><div><h2>{place.name}</h2><span className={`priority-badge ${place.priority.toLowerCase()}`}>{place.priority}</span></div><p>{[place.category, place.neighbourhood].filter(Boolean).join(" · ") || "Place"}</p><address>{place.address || "Address not added"}</address></button><button className="button secondary" onClick={() => setEditing(place)}><Pencil size={14}/> Edit</button></article>)}{places.length === 0 && <div className="empty-state"><MapPin size={28}/><h3>{data.places.length ? "No places match" : "No places yet"}</h3><p>Add somewhere you want to visit, eat, shop, or stay.</p></div>}</div></section>{adding && <PlaceFormModal onClose={() => setAdding(false)} onSave={async (place) => { await data.addPlace(place); setAdding(false); }}/>} {editing && <PlaceFormModal place={editing} onClose={() => setEditing(null)} onSave={async (place) => { await data.editPlace(editing.id, place); setEditing(null); }}/>} {selected && <PlaceDetailModal place={selected} onClose={() => setSelected(null)} onEdit={() => { setEditing(selected); setSelected(null); }} onDelete={async () => { if (window.confirm(`Delete “${selected.name}”? Linked itinerary and checklist items will remain but lose this link.`)) { await data.deletePlace(selected.id); setSelected(null); } }}/>}</>;
}

type EditablePlace = Omit<Place, "id" | "tripId">;
function PlaceFormModal({ place, onClose, onSave }: { place?: Place; onClose: () => void; onSave: (place: EditablePlace) => Promise<void> }) {
  const [name, setName] = useState(place?.name ?? ""); const [address, setAddress] = useState(place?.address ?? ""); const [mapsUrl, setMapsUrl] = useState(place?.mapsUrl ?? ""); const [neighbourhood, setNeighbourhood] = useState(place?.neighbourhood ?? ""); const [category, setCategory] = useState(place?.category ?? "Attraction"); const [hours, setHours] = useState(place?.openingHoursNotes ?? ""); const [notes, setNotes] = useState(place?.notes ?? ""); const [duration, setDuration] = useState(place?.expectedDurationMinutes?.toString() ?? ""); const [priority, setPriority] = useState<Priority>(place?.priority ?? "WANT"); const [saving, setSaving] = useState(false);
  return <Modal title={place ? "Edit place" : "Add place"} description="Save the practical details everyone will need." onClose={onClose} wide><form className="form-stack" onSubmit={async (event) => { event.preventDefault(); setSaving(true); await onSave({ name: name.trim(), address: address.trim() || undefined, mapsUrl: mapsUrl.trim() || undefined, neighbourhood: neighbourhood.trim() || undefined, category: category.trim() || undefined, openingHoursNotes: hours.trim() || undefined, notes: notes.trim() || undefined, expectedDurationMinutes: duration ? Number(duration) : undefined, priority }); setSaving(false); }}><label>Place name<input value={name} onChange={(event) => setName(event.target.value)} required placeholder="e.g. Tian Tan Buddha"/></label><div className="form-grid"><label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Attraction, restaurant, hotel…"/></label><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Priority)}><option>MUST</option><option>WANT</option><option>OPTIONAL</option></select></label><label>Neighbourhood<input value={neighbourhood} onChange={(event) => setNeighbourhood(event.target.value)} placeholder="Lantau"/></label><label>Expected duration (minutes)<input type="number" min="1" value={duration} onChange={(event) => setDuration(event.target.value)}/></label></div><label>Address<input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Full street address"/></label><label>Map link<input type="url" value={mapsUrl} onChange={(event) => setMapsUrl(event.target.value)} placeholder="https://maps.google.com/…"/></label><label>Opening hours and timing notes<textarea value={hours} onChange={(event) => setHours(event.target.value)} rows={3} placeholder="Closed Tuesdays; last entry 17:30"/></label><label>Shared notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="What to see, accessibility, food nearby…"/></label><div className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : place ? "Save place" : "Add place"}</button></div></form></Modal>;
}

function PlaceDetailModal({ place, onClose, onEdit, onDelete }: { place: Place; onClose: () => void; onEdit: () => void; onDelete: () => Promise<void> }) {
  return <Modal title={place.name} description={[place.category, place.neighbourhood].filter(Boolean).join(" · ")} onClose={onClose} wide><div className="detail-grid"><div><span>Priority</span><strong>{place.priority}</strong></div><div><span>Duration</span><strong>{place.expectedDurationMinutes ? formatDuration(place.expectedDurationMinutes) : "Not added"}</strong></div><div className="detail-wide"><span>Address</span><strong>{place.address || "Not added"}</strong></div><div className="detail-wide"><span>Opening hours</span><strong>{place.openingHoursNotes || "Not added"}</strong></div></div>{place.notes && <section className="detail-notes"><h3>Notes</h3><p>{place.notes}</p></section>}<div className="form-actions detail-actions">{place.mapsUrl && <a className="button secondary" href={place.mapsUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open map</a>}<button className="button secondary" onClick={onEdit}><Pencil size={14}/> Edit</button><button className="button danger" onClick={() => void onDelete()}><Trash2 size={14}/> Delete</button></div></Modal>;
}

function Alerts({ data, onMessage }: { data: TripBoardData; onMessage: (message: string) => void }) {
  const [enabled, setEnabled] = useState(false);
  const [preferenceVersion, setPreferenceVersion] = useState<number | null>(null);
  const [preferences, setPreferences] = useState({ morning: true, leave: true, overdue: true, endOfDay: true, budget: true, booking: true, wallet: false });
  const [notifications, setNotifications] = useState<{ id: string; type: string; entity_id: string | null; title: string; body: string; created_at: string; read_at: string | null }[]>([]);
  useEffect(() => { const load = async () => { const client = getSupabaseBrowserClient(); if (!client || !data.trip.id) return; const { data: userData } = await client.auth.getUser(); if (!userData.user) return; const [{ data: saved }, { data: inbox }] = await Promise.all([client.from("notification_preferences").select("*").eq("trip_id", data.trip.id).eq("user_id", userData.user.id).maybeSingle(), client.from("notifications").select("id,type,entity_id,title,body,created_at,read_at").eq("trip_id", data.trip.id).order("created_at", { ascending: false }).limit(20)]); if (saved) { setPreferences({ morning: saved.morning_summary, leave: saved.leave_soon, overdue: saved.overdue_item, endOfDay: saved.end_of_day, budget: saved.budget_warning, booking: saved.booking_reminder, wallet: saved.low_wallet }); setPreferenceVersion(saved.version ?? 1); } setNotifications(inbox ?? []); }; void load(); const client = getSupabaseBrowserClient(); if (!client) return; const channel = client.channel(`inbox:${data.trip.id}`).on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `trip_id=eq.${data.trip.id}` }, () => { void load(); }).on("postgres_changes", { event: "*", schema: "public", table: "notification_preferences", filter: `trip_id=eq.${data.trip.id}` }, () => { void load(); }).subscribe(); return () => { void client.removeChannel(channel); }; }, [data.trip.id]);
  const savePreferences = async (next: typeof preferences) => { const previous = preferences; setPreferences(next); const client = getSupabaseBrowserClient(); if (!client) return; const { data: userData } = await client.auth.getUser(); if (!userData.user) return; const payload = { user_id: userData.user.id, trip_id: data.trip.id, morning_summary: next.morning, leave_soon: next.leave, overdue_item: next.overdue, end_of_day: next.endOfDay, budget_warning: next.budget, booking_reminder: next.booking, low_wallet: next.wallet, ...(preferenceVersion ? { expectedVersion: preferenceVersion } : {}) }; if (!navigator.onLine) { await enqueueMutation({ tripId: data.trip.id, entity: "notification-preference", command: "upsert", payload }); onMessage("Alert preference saved on this device and queued."); return; } const databasePayload = { ...payload }; delete databasePayload.expectedVersion; const { error } = await client.from("notification_preferences").upsert(databasePayload); if (error) { setPreferences(previous); onMessage("Alert preference could not be saved."); } else setPreferenceVersion((version) => (version ?? 0) + 1); };
  const enable = async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) { onMessage("Push is not supported here. In-app alerts will still work."); return; }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { onMessage("Notification permission was not granted. In-app alerts remain available."); return; }
    const client = getSupabaseBrowserClient();
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!client || !publicKey) { setEnabled(true); onMessage("Visible browser alerts are allowed. Connect Supabase and a VAPID public key to enable remote trip push."); return; }
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) as BufferSource });
      const json = subscription.toJSON(); const { data: userData } = await client.auth.getUser();
      if (!userData.user || !json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error("Push subscription is incomplete");
      const { error } = await client.from("push_subscriptions").upsert({ user_id: userData.user.id, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, device_label: navigator.platform || "Web device", last_used_at: new Date().toISOString() }, { onConflict: "endpoint" });
      if (error) throw error;
      setEnabled(true); onMessage("Trip alerts are enabled on this device.");
    } catch { onMessage("Browser permission is enabled, but this device could not be registered for remote push. In-app alerts still work."); }
  };
  const rows = [{ key: "morning", title: "Morning summary", help: "Today’s plan and first departure" }, { key: "leave", title: "Leave soon", help: "A practical departure reminder" }, { key: "overdue", title: "Overdue items", help: "Actions that still need a decision" }, { key: "endOfDay", title: "End-of-day review", help: "Unresolved activities before the day ends" }, { key: "budget", title: "Budget warnings", help: "One alert at 80% and 100%" }, { key: "booking", title: "Booking reminders", help: "Tickets when you need them" }, { key: "wallet", title: "Low wallet", help: "Optional Octopus and cash alerts" }] as const;
  const toggleRead = async (notice: typeof notifications[number]) => { const client = getSupabaseBrowserClient(); if (!client) return; const next = notice.read_at ? null : new Date().toISOString(); setNotifications((items) => items.map((item) => item.id === notice.id ? { ...item, read_at: next } : item)); const { error } = await client.from("notifications").update({ read_at: next }).eq("id", notice.id); if (error) onMessage("This alert could not be updated."); };
  const openNotification = async (notice: typeof notifications[number]) => { if (!notice.read_at) await toggleRead(notice); const id = notice.entity_id ? encodeURIComponent(notice.entity_id) : ""; let target = "/plan"; if (notice.type === "CHECKLIST_REMINDER") target = `/checklist?focus=${id}`; else if (notice.type === "BOOKING_REMINDER") target = `/bookings${id ? `?open=${id}` : ""}`; else if (["BUDGET_WARNING", "LOW_WALLET"].includes(notice.type)) target = notice.type === "BUDGET_WARNING" ? "/money#budgets" : "/money#accounts"; else if (["LEAVE_SOON", "OVERDUE_ITEM"].includes(notice.type) && id) target = `/plan?open=${id}`; else if (notice.type === "MORNING_SUMMARY") target = "/today"; window.location.assign(target); };
  return <div className="settings-grid"><section className="panel alert-enable"><span className="alert-hero-icon"><BellRing size={24}/></span><div><h2>{enabled ? "Trip alerts enabled" : "Enable trip alerts"}</h2><p>Get timely departures, booking reminders, and end-of-day reviews on this device.</p></div><button className="button primary" onClick={() => void enable()} disabled={enabled}>{enabled ? <><Check size={16}/> Enabled</> : "Enable alerts"}</button></section><section className="panel preference-list"><h2>Alert preferences</h2>{rows.map((row) => <label key={row.key}><div><strong>{row.title}</strong><p>{row.help}</p></div><input aria-label={row.title} type="checkbox" checked={preferences[row.key]} onChange={(event) => void savePreferences({...preferences, [row.key]: event.target.checked})}/><span className="toggle"/></label>)}</section><section className="panel notification-inbox"><div className="panel-heading"><div><h2>Recent alerts</h2><p>{notifications.filter((notice) => !notice.read_at).length} unread</p></div></div>{notifications.length ? notifications.map((notice) => <article key={notice.id} className={notice.read_at ? "" : "unread"}><Bell size={15}/><button className="notification-open" onClick={() => void openNotification(notice)}><strong>{notice.title}</strong><p>{notice.body}</p><span>Open related item</span></button><button className="text-button" onClick={() => void toggleRead(notice)}>{notice.read_at ? "Mark unread" : "Mark read"}</button></article>) : <div className="mini-empty">No trip alerts yet.</div>}</section></div>;
}

function base64UrlToBytes(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

type MemberRow = { user_id: string; role: string; version?: number; profiles: { display_name: string | null; email: string } | null };
type InviteRow = { id: string; email: string; expires_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string };

function Members({ data }: { data: TripBoardData }) {
  const [inviteOpen, setInviteOpen] = useState(false); const [email, setEmail] = useState(""); const [inviteLink, setInviteLink] = useState("");
  const [error, setError] = useState(""); const [creating, setCreating] = useState(false); const [copied, setCopied] = useState(false);
  const [members, setMembers] = useState<MemberRow[]>([]); const [invites, setInvites] = useState<InviteRow[]>([]); const [removing, setRemoving] = useState<MemberRow | null>(null);
  const reloadMembers = useCallback(async () => {
    const client = getSupabaseBrowserClient(); if (!client) return;
    const [{ data: activeMembers }, { data: inviteRows }] = await Promise.all([
      client.from("trip_members").select("user_id,role,version,profiles(display_name,email)").eq("trip_id", data.trip.id).is("removed_at", null),
      client.from("trip_invites").select("id,email,expires_at,accepted_at,revoked_at,created_at").eq("trip_id", data.trip.id).order("created_at", { ascending: false }),
    ]);
    setMembers((activeMembers ?? []).map((member) => ({ user_id: String(member.user_id), role: String(member.role), version: member.version ?? 1, profiles: Array.isArray(member.profiles) ? (member.profiles[0] ?? null) : member.profiles })) as MemberRow[]);
    setInvites((inviteRows ?? []) as InviteRow[]);
  }, [data.trip.id]);
  useEffect(() => {
    queueMicrotask(() => { void reloadMembers(); }); const client = getSupabaseBrowserClient(); if (!client) return;
    const channel = client.channel(`members:${data.trip.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_members", filter: `trip_id=eq.${data.trip.id}` }, () => { void reloadMembers(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_invites", filter: `trip_id=eq.${data.trip.id}` }, () => { void reloadMembers(); }).subscribe();
    return () => { void client.removeChannel(channel); };
  }, [data.trip.id, reloadMembers]);

  const issueInvite = async (targetEmail: string) => {
    const client = getSupabaseBrowserClient(); if (!client) throw new Error("Connect Supabase before inviting someone.");
    if (!navigator.onLine) throw new Error("Creating an invite needs a connection because the secure link is issued by the server.");
    const { data: result, error: inviteError } = await client.rpc("create_trip_invite", { p_trip_id: data.trip.id, p_email: targetEmail.trim().toLowerCase() });
    if (inviteError) throw new Error(inviteError.message);
    const response = result as { token?: string } | null; if (!response?.token) throw new Error("The server did not return an invite link.");
    const link = `${window.location.origin}/login?invite=${encodeURIComponent(response.token)}`; setEmail(targetEmail.trim().toLowerCase()); setInviteLink(link); await reloadMembers(); return link;
  };
  const createInvite = async (event: React.FormEvent) => { event.preventDefault(); setCreating(true); setError(""); setCopied(false); try { await issueInvite(email); } catch (cause) { setError(cause instanceof Error ? cause.message : "The invite could not be created."); } finally { setCreating(false); } };
  const renewAndCopy = async (targetEmail: string) => { setCreating(true); setError(""); try { const link = await issueInvite(targetEmail); await navigator.clipboard.writeText(link); setCopied(true); setInviteOpen(true); } catch (cause) { setError(cause instanceof Error ? cause.message : "The invite could not be renewed."); } finally { setCreating(false); } };
  const copyInvite = async () => { await navigator.clipboard.writeText(inviteLink); setCopied(true); };
  const revokeInvite = async (id: string) => { const client = getSupabaseBrowserClient(); if (!client) return; const now = new Date().toISOString(); if (!navigator.onLine) { await enqueueMutation({ tripId: data.trip.id, entity: "member", command: "revoke-invite", payload: { id, revokedAt: now } }); setInvites((items) => items.map((item) => item.id === id ? { ...item, revoked_at: now, expires_at: now } : item)); return; } const { error: revokeError } = await client.from("trip_invites").update({ expires_at: now, revoked_at: now }).eq("id", id); if (revokeError) setError(revokeError.message); await reloadMembers(); };

  return <>
    {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
    <div className="settings-grid"><section className="panel member-list"><div className="panel-heading"><div><h2>Travelling together</h2><p>Each traveller has a separate sign-in and shared trip access.</p></div><button className="button primary" onClick={() => { setInviteOpen(true); setEmail(""); setInviteLink(""); setError(""); }}><Plus size={15}/> Invite traveller</button></div>
      {members.map((member) => <article key={member.user_id}><span className={`member-avatar ${member.role === "OWNER" ? "owner" : ""}`}>{(member.profiles?.display_name ?? member.profiles?.email ?? "?").slice(0, 1).toUpperCase()}</span><div><strong>{member.profiles?.display_name ?? "Trip member"}</strong><p>{member.profiles?.email} · {member.role === "OWNER" ? "Owner" : "Member"}</p></div>{member.role === "OWNER" ? <span>Active</span> : <button className="text-button" onClick={() => setRemoving(member)}><UserMinus size={14}/> Remove</button>}</article>)}
    </section><section className="panel shared-principle"><Users size={22}/><h2>One shared trip</h2><p>Removing someone immediately ends their access without deleting the activities or financial history they contributed.</p></section></div>
    <section className="panel invite-history"><div className="panel-heading"><div><h2>Invitation history</h2><p>Pending, accepted, expired, and revoked invitations.</p></div></div>{invites.length === 0 ? <div className="mini-empty">No invitations yet.</div> : invites.map((invite) => { const status = invite.accepted_at ? "Accepted" : invite.revoked_at ? "Revoked" : new Date(invite.expires_at) <= new Date() ? "Expired" : "Pending"; return <article key={invite.id}><div><strong>{invite.email}</strong><p>Created {new Date(invite.created_at).toLocaleDateString()} · expires {new Date(invite.expires_at).toLocaleDateString()}</p></div><span className={`invite-status ${status === "Accepted" ? "accepted" : status === "Pending" ? "pending" : "expired"}`}>{status}</span>{!invite.accepted_at && <div className="invite-actions"><button className="text-button" disabled={creating} onClick={() => void renewAndCopy(invite.email)}><RefreshCw size={13}/> Renew & copy</button>{status === "Pending" && <button className="text-button danger" onClick={() => void revokeInvite(invite.id)}>Revoke</button>}</div>}</article>; })}</section>
    {inviteOpen && <Modal title="Invite a traveller" description="The private link works only for this email and expires after seven days." onClose={() => setInviteOpen(false)}><form className="form-stack" onSubmit={createInvite}>{!inviteLink ? <><label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="traveller@example.com" required/></label><button className="button primary full" disabled={creating}>{creating ? "Creating secure link…" : "Create invite link"}</button></> : <><div className="invite-ready"><Check size={18}/><div><strong>Invite ready for {email}</strong><p>Only the most recently generated link remains valid.</p></div></div><label>Private invite link<input className="invite-link" value={inviteLink} readOnly onFocus={(event) => event.currentTarget.select()}/></label><button type="button" className="button primary full" onClick={() => void copyInvite()}><Copy size={15}/>{copied ? "Copied" : "Copy link"}</button></>}{error && <div className="form-error" role="alert">{error}</div>}</form></Modal>}
    {removing && <RemoveMemberModal member={removing} tripId={data.trip.id} onClose={() => setRemoving(null)} onRemoved={async () => { const removedId = removing.user_id; setRemoving(null); if (navigator.onLine) await reloadMembers(); else setMembers((items) => items.filter((item) => item.user_id !== removedId)); }}/>}
  </>;
}

function RemoveMemberModal({ member, tripId, onClose, onRemoved }: { member: MemberRow; tripId: string; onClose: () => void; onRemoved: () => Promise<void> }) {
  const [reason, setReason] = useState(""); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const name = member.profiles?.display_name ?? member.profiles?.email ?? "this member";
  return <Modal title={`Remove ${name}?`} description="They will immediately lose access. Their past edits, itinerary changes, and money history stay attached to the trip." onClose={onClose}><form className="form-stack" onSubmit={async (event) => { event.preventDefault(); const client = getSupabaseBrowserClient(); if (!client) return; setSaving(true); setError(""); if (!navigator.onLine) { await enqueueMutation({ tripId, entity: "member", command: "remove", payload: { userId: member.user_id, expectedVersion: member.version ?? 1, reason: reason.trim() || null } }); setSaving(false); await onRemoved(); return; } const { error: removeError } = await client.rpc("remove_trip_member", { p_trip_id: tripId, p_user_id: member.user_id, p_reason: reason.trim() || null }); setSaving(false); if (removeError) { setError(removeError.message); return; } await onRemoved(); }}><label>Reason <span className="optional">optional, saved in activity history</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} placeholder="Why access is being removed"/></label>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Keep member</button><button className="button danger" disabled={saving}><UserMinus size={15}/>{saving ? "Removing…" : "Remove access"}</button></div></form></Modal>;
}

type AuditRow = { id: string; entity_type: string; event_type: string; before_json: Record<string, unknown> | null; after_json: Record<string, unknown> | null; created_at: string; profiles: { display_name: string | null; email: string } | { display_name: string | null; email: string }[] | null };

function ActivityHistory({ data }: { data: TripBoardData }) {
  const [events, setEvents] = useState<AuditRow[]>([]); const [error, setError] = useState("");
  useEffect(() => {
    const client = getSupabaseBrowserClient(); if (!client) return;
    const load = async () => { const { data: rows, error: loadError } = await client.from("audit_events").select("id,entity_type,event_type,before_json,after_json,created_at,profiles(display_name,email)").eq("trip_id", data.trip.id).order("created_at", { ascending: false }).limit(100); if (loadError) setError("Activity history could not be loaded."); else setEvents((rows ?? []) as AuditRow[]); };
    void load(); const channel = client.channel(`activity:${data.trip.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "audit_events", filter: `trip_id=eq.${data.trip.id}` }, () => { void load(); }).subscribe();
    return () => { void client.removeChannel(channel); };
  }, [data.trip.id]);
  return <section className="panel activity-history"><div className="panel-heading"><div><h2>Shared activity</h2><p>The latest changes across this trip.</p></div></div>{error && <div className="form-error">{error}</div>}{events.length === 0 && !error ? <div className="mini-empty">No recorded changes yet.</div> : events.map((event) => { const profile = Array.isArray(event.profiles) ? event.profiles[0] : event.profiles; return <article key={event.id}><span className="activity-avatar">{(profile?.display_name ?? profile?.email ?? "S").slice(0, 1).toUpperCase()}</span><div><strong>{profile?.display_name ?? profile?.email ?? "System"}</strong><p>{describeAuditEvent(event)}</p></div><time dateTime={event.created_at}>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: data.trip.timezone }).format(new Date(event.created_at))}</time></article>; })}</section>;
}

function describeAuditEvent(event: AuditRow) {
  const value = event.after_json ?? event.before_json ?? {}; const label = String(value.title ?? value.name ?? value.email ?? "an item");
  if (event.event_type === "MEMBER_REMOVED") return `removed a trip member${value.reason ? `: ${String(value.reason)}` : ""}`;
  if (event.entity_type === "itinerary_items" && event.event_type === "UPDATE") {
    const before = event.before_json ?? {}; const after = event.after_json ?? {}; const reason = after.change_reason ? `: ${String(after.change_reason)}` : "";
    if (before.date !== after.date) return `moved activity “${label}” to ${String(after.date)}${reason}`;
    if (before.sequence !== after.sequence) return `reordered activity “${label}”${reason}`;
    if (before.status !== after.status) return `marked activity “${label}” ${String(after.status).toLowerCase()}${reason}`;
  }
  if (event.entity_type === "checklist_items" && event.event_type === "UPDATE" && event.before_json?.status !== event.after_json?.status) return `marked checklist item “${label}” ${String(event.after_json?.status).toLowerCase()}`;
  const noun: Record<string, string> = { trip_invites: "invitation", trip_members: "member access", itinerary_days: "travel day", itinerary_items: "activity", checklist_items: "checklist item", places: "place", bookings: "booking", payment_accounts: "payment account", financial_transactions: "money entry", budgets: "budget", trips: "trip settings" };
  const action: Record<string, string> = { INSERT: "added", UPDATE: "updated", DELETE: "deleted" };
  return `${action[event.event_type] ?? event.event_type.toLowerCase()} ${noun[event.entity_type] ?? event.entity_type.replaceAll("_", " ")} “${label}”`;
}

function TripSettings({ data, onMessage }: { data: TripBoardData; onMessage: (message: string) => void }) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [name, setName] = useState(data.trip.name);
  const [timezone, setTimezone] = useState(data.trip.timezone);
  const [currency, setCurrency] = useState(data.trip.baseCurrency);
  const [savingSettings, setSavingSettings] = useState(false);
  const logout = async () => { const client = getSupabaseBrowserClient(); if (client) await client.auth.signOut(); window.location.href = "/login"; };
  const exportTrip = () => {
    const exportedAt = new Date().toISOString();
    const snapshot = {
      exportedAt,
      trip: data.trip,
      days: data.days,
      itinerary: data.itinerary,
      notes: data.notes,
      checklist: data.checklist,
      places: data.places,
      bookings: data.bookings,
      budgets: data.budgets,
      accounts: data.accounts,
      financialEvents: data.financialEvents,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tripboard-export-${exportedAt.replace(/[:.]/g, "-")}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onMessage("Trip export downloaded with all planning notes and money records.");
  };
  return <><div className="settings-grid"><form className="panel settings-form" onSubmit={async (event) => { event.preventDefault(); setSavingSettings(true); await data.updateTripSettings({ name, timezone, baseCurrency: currency }); setSavingSettings(false); onMessage("Trip settings saved for everyone."); }}><h2>Trip configuration</h2><label>Trip name<input value={name} onChange={(event) => setName(event.target.value)} required/></label><label>Trip timezone<select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option value="Asia/Hong_Kong">Asia/Hong_Kong</option><option value="Asia/Kolkata">Asia/Kolkata</option><option value="Asia/Tokyo">Asia/Tokyo</option><option value="Europe/London">Europe/London</option></select><small>Airport times use the local timezone when specified.</small></label><label>Base currency<select value={currency} onChange={(event) => setCurrency(event.target.value)}><option>INR</option><option>HKD</option><option>MOP</option></select></label><button className="button primary" disabled={savingSettings}>{savingSettings ? "Saving…" : "Save settings"}</button></form><section className="panel account-tools"><h2>Your account</h2><button onClick={() => setPasswordOpen(true)}><LockKeyhole size={17}/><div><strong>Set sign-in password</strong><p>Use a password instead of an email sign-in link.</p></div><ChevronRight size={17}/></button><button onClick={exportTrip}><Download size={17}/><div><strong>Export trip JSON</strong><p>Download the current plan, all notes, bookings, and money records.</p></div><ChevronRight size={17}/></button><button onClick={() => void logout()}><LogOut size={17}/><div><strong>Log out</strong><p>Remove this account’s session from this device.</p></div><ChevronRight size={17}/></button></section></div>{passwordOpen && <SetPasswordModal onClose={() => setPasswordOpen(false)} onSaved={(notice) => { setPasswordOpen(false); onMessage(notice); }}/>}</>;
}

function SetPasswordModal({ onClose, onSaved }: { onClose: () => void; onSaved: (notice: string) => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) { setError("The two passwords do not match."); return; }
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Connect Supabase before setting a password."); return; }
    setSaving(true); setError("");
    const { error: updateError } = await client.auth.updateUser({ password });
    setSaving(false);
    if (updateError) { setError("Your password could not be updated. Please try again while signed in."); return; }
    onSaved("Password saved. You can now sign in without an email link on any device.");
  };
  return <Modal title="Set sign-in password" description="Set this once while you are signed in. Use it the next time you open TripBoard on a new device." onClose={onClose}><form className="form-stack" onSubmit={save}><label>New password<input type="password" autoComplete="new-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" required/></label><label>Confirm password<input type="password" autoComplete="new-password" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Repeat your password" required/></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="button primary full" disabled={saving}>{saving ? "Saving…" : "Save password"}</button></form></Modal>;
}

type InstallMethod = "installed" | "native" | "ios" | "android" | "desktop";

function Install({ installPrompt }: { installPrompt: InstallPromptEvent | null }) {
  const [method, setMethod] = useState<InstallMethod>("desktop");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const updateMethod = () => {
      const nav = navigator as Navigator & { standalone?: boolean };
      const installed = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      setMethod(installed ? "installed" : installPrompt ? "native" : ios ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "desktop");
    };
    updateMethod();
    window.addEventListener("appinstalled", updateMethod);
    return () => window.removeEventListener("appinstalled", updateMethod);
  }, [installPrompt]);
  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setStatus(choice.outcome === "accepted" ? "TripBoard was added to this device." : "No problem. You can install it whenever you are ready.");
  };
  const action = method === "installed"
    ? <p className="install-guidance">TripBoard is already installed on this device.</p>
    : method === "native"
      ? <><button className="button primary" onClick={() => void install()}><Download size={17}/> Install TripBoard</button>{status && <p className="install-guidance" role="status">{status}</p>}</>
      : method === "ios"
        ? <div className="install-guidance"><strong>On iPhone or iPad</strong><span>Tap Share, choose Add to Home Screen, then tap Add.</span></div>
        : method === "android"
          ? <div className="install-guidance"><strong>On Android</strong><span>Open your browser menu, then choose Install app or Add to Home screen.</span></div>
          : <div className="install-guidance"><strong>In this browser</strong><span>Use the install icon in the address bar, or choose Install app from the browser menu.</span></div>;
  return <div className="install-layout"><section className="install-hero panel"><span><Smartphone size={31}/></span><h2>Keep TripBoard one tap away</h2><p>Install the private PWA for a fast app-like launch, cached trip details, and supported trip alerts.</p>{action}</section><section className="panel install-benefits"><article><Wifi size={20}/><div><strong>Useful offline</strong><p>See itinerary, addresses, notes, balances, and recent history without a connection.</p></div></article><article><Bell size={20}/><div><strong>Timely alerts</strong><p>Home Screen web apps can receive trip reminders where standards-based push is supported.</p></div></article><article><Share2 size={20}/><div><strong>Normal browser URLs</strong><p>Every screen still works from a regular link. Installation is optional.</p></div></article></section></div>;
}
