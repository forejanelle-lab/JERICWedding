"use client";

import { useEffect, useState } from "react";
import { setAdminCookie } from "@/lib/gate/admin";
import { allTagIds, inviteTags, tagCatalog, tagLabel } from "@/lib/hub/access";
import { EVENT_LABELS, STAY_LABELS } from "@/lib/hub/content";
import { AccessTagEditor, GameEditor } from "@/components/site/GameEditor";
import { PhotoFolderEditor } from "@/components/site/PhotoFolders";
import { householdNames, useHub } from "@/lib/hub/store";
import { parseInviteCsv, formatDate, formatTime, relativeTime } from "@/lib/hub/utils";
import { sendRideDigestNow } from "@/lib/rides/actions";
import { sendRsvpListNow } from "@/lib/rsvp/actions";
import { mergeRsvpLists } from "@/lib/rsvp/merge";
import type { EventId, InviteRecord, RsvpRecord, StayArea } from "@/lib/hub/types";
import type { SiteVisit, VisitorSummary } from "@/lib/visits/types";

type Tab = "invites" | "visits" | "rsvps" | "access" | "rides" | "games" | "songs" | "photos";

export default function AdminPage() {
  const { state, loginAdmin, signOut, moderateSong, moderatePhoto, reloadRsvps } = useHub();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("invites");

  useEffect(() => {
    if (state.adminAuthed) void setAdminCookie();
  }, [state.adminAuthed]);

  useEffect(() => {
    if (!state.adminAuthed || tab !== "rsvps") return;
    void reloadRsvps();
  }, [state.adminAuthed, tab, reloadRsvps]);

  if (!state.adminAuthed) {
    return (
      <main className="px-5 py-28">
        <form
          className="mx-auto max-w-sm space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!loginAdmin(code)) setError("That code isn't it.");
          }}
        >
          <h1 className="font-serif text-3xl uppercase">Admin</h1>
          <input value={code} onChange={(e) => setCode(e.target.value)} className="input-line" placeholder="Admin code" />
          {error ? <p className="font-sans text-sm text-olive">{error}</p> : null}
          <button type="submit" className="btn-primary w-full">Enter</button>
        </form>
      </main>
    );
  }

  const pendingPhotos = state.photos.filter((photo) => !photo.approved);
  const unmatched = state.rides.filter((ride) => ride.status === "open" || ride.status === "pending");

  return (
    <main className="px-4 pb-10 pt-[calc(5.5rem+env(safe-area-inset-top))] sm:px-5 md:py-28">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl uppercase">Admin</h1>
          <p className="mt-2 max-w-xl font-sans text-sm text-charcoal/65">
            Guest lists and tags live here. Turn on Can edit site for a guest so they can tap Edit, change a line, then Save.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-secondary !min-h-11 !px-4 !py-2" onClick={() => void signOut()}>Sign out</button>
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-6xl flex-wrap gap-2">
        {(["invites", "visits", "rsvps", "access", "rides", "games", "songs", "photos"] as Tab[]).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`min-h-11 rounded-full px-4 py-2.5 font-sans text-[0.65rem] uppercase tracking-[0.14em] sm:min-h-0 sm:text-[0.6rem] sm:tracking-[0.16em] ${
              tab === item ? "bg-forest text-ivory" : "bg-cream"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mx-auto mt-10 max-w-6xl">
        {tab === "invites" ? <InviteManager /> : null}

        {tab === "visits" ? <VisitsBoard /> : null}

        {tab === "rsvps" ? <RsvpBoard rsvps={state.rsvps} /> : null}

        {tab === "rides" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-sans text-sm text-taupe">{unmatched.length} unmatched / open</p>
              <SendRideDigestButton />
            </div>
            {state.rides.map((ride) => (
              <article key={ride.id} className="soft-card p-4">
                <p className="font-serif text-lg">{ride.from} → {ride.to}</p>
                <p className="font-sans text-sm text-taupe">
                  {ride.kind} · {ride.status} · {ride.seatsTaken}/{ride.seats}
                </p>
              </article>
            ))}
          </div>
        ) : null}

        {tab === "access" ? (
          <div className="space-y-10">
            <RegistryLinkEditor />
            <AccessTagEditor />
          </div>
        ) : null}

        {tab === "games" ? (
          <div className="space-y-10">
            <p className="font-sans text-sm text-charcoal/70">
              Edit questions here. Use Delete question to remove one, or Add question to grow a game. Everyone can play — games are not gated by tags.
            </p>
            <section>
              <h2 className="font-serif text-2xl uppercase">How well do you know us?</h2>
              <div className="mt-4"><GameEditor kind="know-us" /></div>
            </section>
            <section>
              <h2 className="font-serif text-2xl uppercase">Wedding trivia</h2>
              <div className="mt-4"><GameEditor kind="trivia" /></div>
            </section>
            <section>
              <h2 className="font-serif text-2xl uppercase">Predictions</h2>
              <div className="mt-4"><GameEditor kind="predictions" /></div>
            </section>
          </div>
        ) : null}

        {tab === "songs" ? (
          <div className="space-y-3">
            {state.songs.map((song) => (
              <div key={song.id} className="soft-card flex items-center justify-between p-4">
                <p>{song.title} — {song.artist} · ▲{song.ups?.length ?? 0} ▼{song.downs?.length ?? 0}</p>
                <button type="button" className="btn-secondary !px-3 !py-2" onClick={() => moderateSong(song.id, false)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {tab === "photos" ? (
          <div className="space-y-10">
            <PhotoFolderEditor />
            <div className="space-y-3">
              <h2 className="font-serif text-2xl uppercase">Pending</h2>
            {pendingPhotos.length === 0 ? <p className="font-sans text-sm text-taupe">No pending photos.</p> : null}
            {pendingPhotos.map((photo) => (
              <div key={photo.id} className="soft-card flex flex-wrap items-center justify-between gap-3 p-4">
                <p className="font-sans text-sm">{photo.caption || "Untitled"} · {state.photoFolders.find((folder) => folder.id === photo.album)?.label ?? photo.album}</p>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary !px-3 !py-2" onClick={() => moderatePhoto(photo.id, true)}>Approve</button>
                  <button type="button" className="btn-secondary !px-3 !py-2" onClick={() => moderatePhoto(photo.id, false)}>Reject</button>
                </div>
              </div>
            ))}
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

function partySize(rsvp: RsvpRecord) {
  const party = Array.isArray(rsvp.partyAttending) ? rsvp.partyAttending : [];
  if (party.length) return party.length;
  return rsvp.guestCount || (rsvp.attending ? 1 : 0);
}

function blankRsvp(): RsvpRecord {
  return {
    id: "",
    name: "",
    email: "",
    attending: true,
    events: ["welcome", "ceremony", "reception", "brunch"],
    guestCount: 1,
    dietary: "",
    song: "",
    airport: "",
    arrivalDate: "",
    arrivalTime: "",
    departureDate: "",
    departureTime: "",
    stay: "",
    inviteId: "",
    partyAttending: [],
    submittedAt: "",
  };
}

function normalizeAdminRsvp(rsvp: RsvpRecord): RsvpRecord {
  const named = String(rsvp.name ?? "").trim();
  const partyAttending = rsvp.attending
    ? (Array.isArray(rsvp.partyAttending) ? rsvp.partyAttending : []).map((name) => String(name).trim()).filter(Boolean)
    : [];
  const party = rsvp.attending && partyAttending.length === 0 && named ? [named] : partyAttending;
  return {
    ...rsvp,
    id: rsvp.id || `rsvp-${Date.now().toString(36)}`,
    name: named,
    email: String(rsvp.email ?? "").trim(),
    events: rsvp.attending ? (Array.isArray(rsvp.events) ? rsvp.events : []) : [],
    partyAttending: party,
    guestCount: rsvp.attending ? party.length || rsvp.guestCount || 1 : 0,
    submittedAt: rsvp.submittedAt || new Date().toISOString(),
  };
}

function RsvpBoard({ rsvps }: { rsvps: RsvpRecord[] }) {
  const { updateRsvp, deleteRsvp } = useHub();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RsvpRecord | null>(null);
  const listed = mergeRsvpLists(rsvps, []);
  const yes = listed.filter((rsvp) => rsvp.attending);
  const no = listed.filter((rsvp) => !rsvp.attending);
  const yesPeople = yes.reduce((sum, rsvp) => sum + partySize(rsvp), 0);
  const eventIds = Object.keys(EVENT_LABELS) as EventId[];

  useEffect(() => {
    if (!pendingDelete) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPendingDelete(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingDelete]);

  function save(rsvp: RsvpRecord) {
    const next = normalizeAdminRsvp(rsvp);
    if (!next.name) return;
    updateRsvp(next);
    setAdding(false);
    setEditingId(null);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl font-sans text-sm text-charcoal/65">
          Change a reply here without sending another confirmation email. Unmatched names are added to the invite list.
        </p>
        <div className="flex flex-wrap gap-2">
          <SendRsvpListButton />
          <button
            type="button"
            className="btn-secondary !min-h-11 !px-4 !py-2"
            onClick={() => {
              setAdding(true);
              setEditingId(null);
            }}
          >
            Add RSVP
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="soft-card p-5">
          <p className="label-caps text-olive">Yes</p>
          <p className="mt-2 font-serif text-4xl">{yes.length}</p>
          <p className="mt-1 font-sans text-sm text-charcoal/65">
            {yesPeople} {yesPeople === 1 ? "person" : "people"} coming
          </p>
        </div>
        <div className="soft-card p-5">
          <p className="label-caps text-taupe">No</p>
          <p className="mt-2 font-serif text-4xl">{no.length}</p>
          <p className="mt-1 font-sans text-sm text-charcoal/65">
            {no.length === 1 ? "reply" : "replies"}
          </p>
        </div>
      </div>

      <div>
        <p className="label-caps">Coming by event</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {eventIds.map((eventId) => {
            const attending = yes.filter((rsvp) => (rsvp.events ?? []).includes(eventId));
            const people = attending.reduce((sum, rsvp) => sum + partySize(rsvp), 0);
            return (
              <div key={eventId} className="rounded-2xl border border-taupe/15 bg-cream/60 px-4 py-4">
                <p className="font-sans text-[0.58rem] uppercase tracking-[0.14em] text-taupe">{EVENT_LABELS[eventId]}</p>
                <p className="mt-2 font-serif text-3xl">{people}</p>
                <p className="mt-1 font-sans text-xs text-charcoal/60">
                  {attending.length} {attending.length === 1 ? "RSVP" : "RSVPs"}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {adding ? (
        <RsvpEditor initial={blankRsvp()} onSave={save} onCancel={() => setAdding(false)} />
      ) : null}

      {listed.length === 0 && !adding ? <p className="font-sans text-sm text-taupe">No RSVPs yet.</p> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <RsvpColumn
            title="Yes"
            items={yes}
            empty="No yes replies yet."
            editingId={editingId}
            onEdit={setEditingId}
            onSave={save}
            onCancel={() => setEditingId(null)}
            onDelete={setPendingDelete}
          />
          <RsvpColumn
            title="No"
            items={no}
            empty="No no replies yet."
            editingId={editingId}
            onEdit={setEditingId}
            onSave={save}
            onCancel={() => setEditingId(null)}
            onDelete={setPendingDelete}
          />
        </div>
      )}

      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#242424]/45 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-rsvp-title"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-[0_16px_40px_rgba(47,58,46,0.18)] sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="label-caps text-olive">Remove RSVP</p>
            <h3 id="delete-rsvp-title" className="mt-2 font-serif text-2xl uppercase">
              Delete {pendingDelete.name}&apos;s reply?
            </h3>
            <p className="mt-3 font-sans text-sm leading-relaxed text-charcoal/70">
              This removes the RSVP. Their invite stays on the guest list unless you remove it there too.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <button
                type="button"
                className="btn-primary min-h-12 w-full sm:w-auto"
                onClick={() => {
                  deleteRsvp(pendingDelete.id);
                  if (editingId === pendingDelete.id) setEditingId(null);
                  setPendingDelete(null);
                }}
              >
                Yes, remove
              </button>
              <button
                type="button"
                className="btn-secondary min-h-12 w-full sm:w-auto"
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RsvpColumn({
  title,
  items,
  empty,
  editingId,
  onEdit,
  onSave,
  onCancel,
  onDelete,
}: {
  title: string;
  items: RsvpRecord[];
  empty: string;
  editingId: string | null;
  onEdit: (id: string) => void;
  onSave: (rsvp: RsvpRecord) => void;
  onCancel: () => void;
  onDelete: (rsvp: RsvpRecord) => void;
}) {
  return (
    <section>
      <h2 className="font-serif text-2xl uppercase">
        {title} <span className="font-sans text-sm tracking-normal text-taupe">({items.length})</span>
      </h2>
      <div className="mt-4 space-y-3">
        {items.length === 0 ? <p className="font-sans text-sm text-taupe">{empty}</p> : null}
        {items.map((rsvp) =>
          editingId === rsvp.id ? (
            <RsvpEditor key={rsvp.id} initial={rsvp} onSave={onSave} onCancel={onCancel} />
          ) : (
            <article key={rsvp.id} className="soft-card p-4 font-sans text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="font-serif text-xl">{rsvp.name}</p>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 font-sans text-[0.55rem] uppercase tracking-[0.14em] ${
                    rsvp.attending ? "bg-forest text-ivory" : "bg-cream text-charcoal/70"
                  }`}
                >
                  {rsvp.attending ? "Yes" : "No"}
                </span>
              </div>
              <p className="mt-1 text-charcoal/70">
                {(rsvp.partyAttending ?? []).join(", ") || `${partySize(rsvp)} ${partySize(rsvp) === 1 ? "guest" : "guests"}`}
              </p>
              {rsvp.email ? <p className="mt-1 text-charcoal/65">{rsvp.email}</p> : null}
              {rsvp.attending ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(Object.keys(EVENT_LABELS) as EventId[]).map((eventId) => {
                    const on = (rsvp.events ?? []).includes(eventId);
                    return (
                      <span
                        key={eventId}
                        className={`rounded-full px-2.5 py-1 font-sans text-[0.5rem] uppercase tracking-[0.12em] ${
                          on ? "bg-forest/10 text-forest" : "bg-cream text-taupe line-through"
                        }`}
                      >
                        {EVENT_LABELS[eventId]}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-taupe">Not attending</p>
              )}
              {rsvp.arrivalDate ? (
                <p className="mt-2 text-charcoal/65">
                  Arrive {[formatDate(rsvp.arrivalDate), rsvp.arrivalTime ? formatTime(rsvp.arrivalTime) : "", rsvp.airport]
                    .filter(Boolean)
                    .join(" ")}
                </p>
              ) : null}
              {rsvp.departureDate ? (
                <p className="text-charcoal/65">
                  Depart {[formatDate(rsvp.departureDate), rsvp.departureTime ? formatTime(rsvp.departureTime) : ""]
                    .filter(Boolean)
                    .join(" ")}
                </p>
              ) : null}
              {rsvp.dietary ? <p className="mt-1 text-charcoal/65">{rsvp.dietary}</p> : null}
              {rsvp.song ? <p className="mt-1 text-charcoal/65">Song: {rsvp.song}</p> : null}
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="min-h-10 font-sans text-xs uppercase tracking-widest text-olive"
                  onClick={() => onEdit(rsvp.id)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="min-h-10 font-sans text-xs uppercase tracking-widest text-taupe"
                  onClick={() => onDelete(rsvp)}
                >
                  Remove
                </button>
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

function RsvpEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: RsvpRecord;
  onSave: (rsvp: RsvpRecord) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [partyText, setPartyText] = useState(initial.partyAttending.join(", "));
  const eventIds = Object.keys(EVENT_LABELS) as EventId[];

  return (
    <form
      className="soft-card grid gap-4 p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          ...form,
          partyAttending: partyText.split(/[;|,]/).map((name) => name.trim()).filter(Boolean),
        });
      }}
    >
      <h3 className="font-serif text-2xl uppercase">{initial.id ? "Edit RSVP" : "Add RSVP"}</h3>
      <label>
        <span className="label-caps">Name</span>
        <input
          required
          className="input-line"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </label>
      <label>
        <span className="label-caps">Email</span>
        <input
          type="email"
          className="input-line"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {[true, false].map((value) => (
          <button
            key={String(value)}
            type="button"
            onClick={() => setForm({ ...form, attending: value, events: value ? form.events : [] })}
            className={`rounded-2xl border px-4 py-3 font-serif text-lg uppercase ${
              form.attending === value ? "border-forest bg-forest text-ivory" : "border-taupe/20"
            }`}
          >
            {value ? "Yes" : "No"}
          </button>
        ))}
      </div>
      {form.attending ? (
        <>
          <fieldset>
            <legend className="label-caps">Events</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {eventIds.map((eventId) => {
                const on = form.events.includes(eventId);
                return (
                  <button
                    key={eventId}
                    type="button"
                    className={`min-h-11 rounded-full px-4 font-sans text-[0.58rem] uppercase tracking-[0.14em] ${
                      on ? "bg-forest text-ivory" : "bg-cream text-taupe"
                    }`}
                    onClick={() =>
                      setForm({
                        ...form,
                        events: on ? form.events.filter((item) => item !== eventId) : [...form.events, eventId],
                      })
                    }
                  >
                    {EVENT_LABELS[eventId]}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label>
            <span className="label-caps">Party / plus-ones</span>
            <input
              className="input-line"
              value={partyText}
              onChange={(event) => setPartyText(event.target.value)}
              placeholder="Jane Doe, Guest Name"
            />
          </label>
        </>
      ) : null}
      <label>
        <span className="label-caps">Dietary</span>
        <input className="input-line" value={form.dietary} onChange={(event) => setForm({ ...form, dietary: event.target.value })} />
      </label>
      <label>
        <span className="label-caps">Song</span>
        <input className="input-line" value={form.song} onChange={(event) => setForm({ ...form, song: event.target.value })} placeholder="Title — Artist" />
      </label>
      <label>
        <span className="label-caps">Airport</span>
        <input className="input-line" value={form.airport} onChange={(event) => setForm({ ...form, airport: event.target.value })} placeholder="NAP or FCO" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label-caps">Arrival date</span>
          <input type="date" className="input-line" value={form.arrivalDate} onChange={(event) => setForm({ ...form, arrivalDate: event.target.value })} />
        </label>
        <label>
          <span className="label-caps">Arrival time</span>
          <input type="time" className="input-line" value={form.arrivalTime} onChange={(event) => setForm({ ...form, arrivalTime: event.target.value })} />
        </label>
        <label>
          <span className="label-caps">Departure date</span>
          <input type="date" className="input-line" value={form.departureDate} onChange={(event) => setForm({ ...form, departureDate: event.target.value })} />
        </label>
        <label>
          <span className="label-caps">Departure time</span>
          <input type="time" className="input-line" value={form.departureTime} onChange={(event) => setForm({ ...form, departureTime: event.target.value })} />
        </label>
      </div>
      <label>
        <span className="label-caps">Stay</span>
        <select
          className="input-line"
          value={form.stay}
          onChange={(event) => setForm({ ...form, stay: event.target.value as StayArea | "" })}
        >
          <option value="">Prefer not to say</option>
          {(Object.keys(STAY_LABELS) as StayArea[]).map((area) => (
            <option key={area} value={area}>
              {STAY_LABELS[area]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <button type="submit" className="btn-primary min-h-12 w-full sm:w-auto">
          Save RSVP
        </button>
        <button type="button" className="btn-secondary min-h-12 w-full sm:w-auto" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function formatWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function VisitsBoard() {
  const [visitors, setVisitors] = useState<VisitorSummary[]>([]);
  const [events, setEvents] = useState<SiteVisit[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/visits", { cache: "no-store" });
        if (!response.ok) {
          if (!cancelled) setError("Couldn't load visits yet. Stay signed in as admin and refresh.");
          return;
        }
        const data = (await response.json()) as { events?: SiteVisit[]; visitors?: VisitorSummary[] };
        if (cancelled) return;
        setEvents(Array.isArray(data.events) ? data.events : []);
        setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
        setError("");
      } catch {
        if (!cancelled) setError("Couldn't load visits yet.");
      }
    }
    const start = window.setTimeout(() => void load(), 300);
    const timer = window.setInterval(() => void load(), 20000);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, []);

  const todayKey = new Date().toISOString().slice(0, 10);
  const today = events.filter((event) => event.at.slice(0, 10) === todayKey).length;

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="soft-card p-5">
          <p className="label-caps text-olive">People</p>
          <p className="mt-2 font-serif text-4xl">{visitors.length}</p>
        </div>
        <div className="soft-card p-5">
          <p className="label-caps text-olive">Today</p>
          <p className="mt-2 font-serif text-4xl">{today}</p>
        </div>
        <div className="soft-card p-5">
          <p className="label-caps text-olive">All activity</p>
          <p className="mt-2 font-serif text-4xl">{events.length}</p>
        </div>
      </div>
      {error ? <p className="font-sans text-sm text-olive">{error}</p> : null}
      {visitors.length === 0 && !error ? (
        <p className="font-sans text-sm text-taupe">No logins or visits yet. They appear here when someone enters the site.</p>
      ) : null}
      {visitors.length ? (
        <div className="overflow-x-auto rounded-2xl border border-taupe/15">
          <table className="min-w-full text-left font-sans text-sm">
            <thead className="bg-cream text-[0.6rem] uppercase tracking-[0.16em] text-taupe">
              <tr>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Last seen</th>
                <th className="px-4 py-3">First visit</th>
                <th className="px-4 py-3">Logins</th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((visitor) => (
                <tr key={visitor.key} className="border-t border-taupe/10">
                  <td className="px-4 py-3">
                    {visitor.firstName} {visitor.lastName}
                  </td>
                  <td className="px-4 py-3">{visitor.email || "—"}</td>
                  <td className="px-4 py-3">
                    <span className="block">{relativeTime(visitor.lastSeen)}</span>
                    <span className="text-xs text-taupe">{formatWhen(visitor.lastSeen)}</span>
                  </td>
                  <td className="px-4 py-3 text-taupe">{formatWhen(visitor.firstSeen)}</td>
                  <td className="px-4 py-3">{visitor.logins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {events.length ? (
        <section>
          <h2 className="font-serif text-2xl uppercase">Recent activity</h2>
          <div className="mt-4 space-y-2">
            {events.slice(0, 40).map((event) => (
              <article key={event.id} className="soft-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <p className="font-sans text-sm">
                  <span className="font-medium">
                    {event.firstName} {event.lastName}
                  </span>
                  <span className="text-charcoal/70">
                    {" "}
                    {event.kind === "login" ? "signed in" : "visited"}
                  </span>
                </p>
                <p className="font-sans text-xs uppercase tracking-[0.12em] text-taupe">
                  {relativeTime(event.at)} · {formatWhen(event.at)}
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function inviteHeadcount(invite: InviteRecord) {
  return householdNames(invite).length;
}

function inviteStatus(invite: InviteRecord) {
  if (invite.invited === false) {
    return { label: "Uninvited · entered", className: "bg-[#C45C4A]/15 text-[#C45C4A]" };
  }
  if (invite.entered) {
    return { label: "Invited · entered", className: "bg-forest/10 text-forest" };
  }
  return { label: "Invited", className: "bg-cream text-taupe" };
}

function csvCell(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function guestSortName(invite: InviteRecord) {
  return `${invite.lastName} ${invite.firstName}`.trim();
}

function sortGuestsAz(invites: InviteRecord[]) {
  return [...invites].sort((a, b) =>
    guestSortName(a).localeCompare(guestSortName(b), undefined, { sensitivity: "base" }),
  );
}

function exportGuestList(invites: InviteRecord[]) {
  const header = [
    "number",
    "firstName",
    "lastName",
    "email",
    "phone",
    "address",
    "location",
    "inItaly",
    "party",
    "events",
    "tags",
    "canEditSite",
  ];
  const lines = [header.join(",")];
  invites.forEach((invite, index) => {
    const events = (invite.events ?? []).map((id) => EVENT_LABELS[id] ?? id).join(", ");
    lines.push(
      [
        String(index + 1),
        invite.firstName ?? "",
        invite.lastName ?? "",
        invite.email ?? "",
        invite.phone ?? "",
        invite.address ?? "",
        invite.location ?? "",
        invite.inItaly ? "TRUE" : "FALSE",
        (invite.party ?? []).join(", "),
        events,
        (invite.tags ?? []).join(", "),
        invite.canEditSite ? "TRUE" : "FALSE",
      ]
        .map(csvCell)
        .join(","),
    );
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "guest-list.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function InviteManager() {
  const { state, upsertInvite, deleteInvite, importInvites, setInviteCanEditSite } = useHub();
  const [editing, setEditing] = useState<InviteRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<InviteRecord | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sortAz, setSortAz] = useState(false);
  const listed = sortAz ? sortGuestsAz(state.invites) : state.invites;
  const households = state.invites.length;
  const guests = state.invites.reduce((sum, invite) => sum + inviteHeadcount(invite), 0);

  useEffect(() => {
    if (!pendingDelete) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPendingDelete(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingDelete]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="grid grid-cols-2 gap-3">
        <div className="soft-card px-4 py-5 sm:p-6">
          <p className="label-caps text-olive">Guests</p>
          <p className="mt-2 font-serif text-4xl leading-none sm:text-5xl">{guests}</p>
          <p className="mt-2 font-sans text-sm text-charcoal/65">Including plus-ones</p>
        </div>
        <div className="soft-card px-4 py-5 sm:p-6">
          <p className="label-caps text-taupe">Households</p>
          <p className="mt-2 font-serif text-4xl leading-none sm:text-5xl">{households}</p>
          <p className="mt-2 font-sans text-sm text-charcoal/65">Invite records</p>
        </div>
      </div>

      <div className="soft-card p-5 sm:p-6">
        <h2 className="font-serif text-2xl uppercase">Upload or update guests</h2>
        <p className="mt-2 max-w-2xl font-sans text-sm text-charcoal/70">
          CSV columns: firstName, lastName, email, phone, address, location, inItaly (true/false), party (names separated by comma), events, tags.
          Location determines RSVP travel questions — Italy guests won&apos;t be asked for arrival times.
        </p>
        <label className="btn-secondary mt-4 inline-flex min-h-11 cursor-pointer">
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              importInvites(parseInviteCsv(text));
              event.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      <InviteForm
        key={editing?.id ?? "new"}
        initial={editing}
        onSave={(invite) => {
          upsertInvite(invite);
          setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl uppercase">Guest list</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`min-h-11 rounded-full px-4 font-sans text-[0.62rem] uppercase tracking-[0.14em] ${
                sortAz ? "bg-forest text-ivory" : "border border-taupe/25 text-charcoal"
              }`}
              aria-pressed={sortAz}
              onClick={() => setSortAz((value) => !value)}
            >
              {sortAz ? "A–Z on" : "Sort A–Z"}
            </button>
            <button
              type="button"
              className="btn-secondary min-h-11"
              disabled={listed.length === 0}
              onClick={() => exportGuestList(listed)}
            >
              Export list
            </button>
          </div>
        </div>
        {listed.length === 0 ? (
          <p className="soft-card mt-3 p-5 font-sans text-sm text-taupe">No guests yet. Add one above.</p>
        ) : (
          <ul className="mt-3 divide-y divide-taupe/10 overflow-hidden rounded-2xl border border-taupe/15">
            {listed.map((invite, index) => {
              const count = inviteHeadcount(invite);
              const status = inviteStatus(invite);
              const phone = invite.phone?.trim() ?? "";
              const open = openId === invite.id;
              return (
                <li key={invite.id} className="bg-ivory">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : invite.id)}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="w-7 shrink-0 text-right font-sans text-xs tabular-nums text-taupe">{index + 1}</span>
                      <span className="min-w-0 truncate font-sans text-sm font-medium">
                        {invite.firstName} {invite.lastName}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-sans text-xs text-taupe">{count}</span>
                      <span className={`rounded-full px-2.5 py-1 font-sans text-[0.55rem] uppercase tracking-[0.12em] ${status.className}`}>
                        {status.label}
                      </span>
                    </span>
                  </button>
                  {open ? (
                    <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                      <p className="font-sans text-sm sm:col-span-2">
                        <span className="label-caps mr-2">Address</span>
                        {invite.address?.trim() || "—"}
                      </p>
                      <p className="font-sans text-sm">
                        <span className="label-caps mr-2">Phone</span>
                        {phone ? (
                          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="text-forest underline-offset-2 hover:underline">
                            {phone}
                          </a>
                        ) : (
                          "—"
                        )}
                      </p>
                      <p className="font-sans text-sm">
                        <span className="label-caps mr-2">Email</span>
                        {invite.email || "—"}
                      </p>
                      <p className="font-sans text-sm">
                        <span className="label-caps mr-2">Location</span>
                        {invite.location || "—"}
                      </p>
                      <p className="font-sans text-sm">
                        <span className="label-caps mr-2">Italy</span>
                        {invite.inItaly ? "Yes" : "No"}
                      </p>
                      <p className="font-sans text-sm sm:col-span-2">
                        <span className="label-caps mr-2">Party</span>
                        {invite.party?.length ? invite.party.join(", ") : "—"}
                      </p>
                      <p className="font-sans text-sm text-taupe sm:col-span-2">
                        <span className="label-caps mr-2">Tags</span>
                        {inviteTags(invite, state).map((id) => tagLabel(id, state)).join(", ")}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                        <button
                          type="button"
                          className={`min-h-10 rounded-full px-3 font-sans text-[0.55rem] uppercase tracking-[0.12em] ${
                            invite.canEditSite ? "bg-forest text-ivory" : "bg-cream text-taupe"
                          }`}
                          onClick={() => setInviteCanEditSite(invite.id, !invite.canEditSite)}
                        >
                          {invite.canEditSite ? "Editor" : "Off"}
                        </button>
                        <button
                          type="button"
                          className="min-h-10 font-sans text-xs uppercase tracking-widest text-olive"
                          onClick={() => {
                            setEditing(invite);
                            document.getElementById("invite-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="min-h-10 font-sans text-xs uppercase tracking-widest text-taupe"
                          onClick={() => setPendingDelete(invite)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#242424]/45 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-invite-title"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-[0_16px_40px_rgba(47,58,46,0.18)] sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="label-caps text-olive">Remove guest</p>
            <h3 id="delete-invite-title" className="mt-2 font-serif text-2xl uppercase">
              Delete {pendingDelete.firstName} {pendingDelete.lastName}?
            </h3>
            <p className="mt-3 font-sans text-sm leading-relaxed text-charcoal/70">
              This takes them off the invite list
              {pendingDelete.party?.length
                ? `, including ${pendingDelete.party.join(", ")}`
                : ""}
              . You can add them again later if you need to.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <button
                type="button"
                className="btn-primary min-h-12 w-full sm:w-auto"
                onClick={() => {
                  deleteInvite(pendingDelete.id);
                  if (editing?.id === pendingDelete.id) setEditing(null);
                  setPendingDelete(null);
                }}
              >
                Yes, remove
              </button>
              <button
                type="button"
                className="btn-secondary min-h-12 w-full sm:w-auto"
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function InviteForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: InviteRecord | null;
  onSave: (invite: InviteRecord) => void;
  onCancel: () => void;
}) {
  const { state } = useHub();
  const catalog = tagCatalog(state);
  const [inItaly, setInItaly] = useState(initial?.inItaly ?? false);
  const [tags, setTags] = useState<string[]>(inviteTags(initial, state));
  const [canEditSite, setCanEditSite] = useState(Boolean(initial?.canEditSite));

  return (
    <form
      id="invite-form"
      className="soft-card grid gap-4 p-5 sm:p-6 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const firstName = String(data.get("firstName")).trim();
        const lastName = String(data.get("lastName")).trim();
        const location = String(data.get("location")).trim();
        onSave({
          id: initial?.id ?? `inv-${Date.now()}`,
          firstName,
          lastName,
          email: String(data.get("email")),
          phone: String(data.get("phone")).trim(),
          location,
          address: String(data.get("address")).trim(),
          inItaly: inItaly || /italy/i.test(location),
          party: String(data.get("party"))
            .split(/[;|,]/)
            .map((name) => name.trim())
            .filter(Boolean),
          events: String(data.get("events") || "welcome,ceremony,reception,brunch")
            .split(",")
            .filter(Boolean) as EventId[],
          tags,
          invited: initial?.invited !== false,
          entered: initial?.entered ?? false,
          canEditSite,
        });
        event.currentTarget.reset();
        setInItaly(false);
        setCanEditSite(false);
        setTags(allTagIds(state));
      }}
    >
      <h2 className="font-serif text-2xl uppercase md:col-span-2">{initial ? "Update guest" : "Add guest"}</h2>
      <label>
        <span className="label-caps">First name</span>
        <input name="firstName" required defaultValue={initial?.firstName} className="input-line" />
      </label>
      <label>
        <span className="label-caps">Last name</span>
        <input name="lastName" required defaultValue={initial?.lastName} className="input-line" />
      </label>
      <label>
        <span className="label-caps">Email</span>
        <input name="email" type="email" defaultValue={initial?.email} className="input-line" inputMode="email" autoComplete="email" />
      </label>
      <label>
        <span className="label-caps">Phone</span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={initial?.phone ?? ""}
          placeholder="917-555-0100"
          className="input-line"
        />
      </label>
      <label className="md:col-span-2">
        <span className="label-caps">Address</span>
        <input name="address" defaultValue={initial?.address ?? ""} placeholder="Street, city, postal code" className="input-line" autoComplete="street-address" />
      </label>
      <label className="md:col-span-2">
        <span className="label-caps">Location</span>
        <input name="location" defaultValue={initial?.location} placeholder="New York, NY or Rome, Italy" className="input-line" />
      </label>
      <label className="flex min-h-11 items-center gap-3 font-sans text-sm md:col-span-2">
        <input type="checkbox" className="h-5 w-5" checked={inItaly} onChange={(event) => setInItaly(event.target.checked)} />
        Lives in Italy (hide arrival / departure times at RSVP)
      </label>
      <label className="flex min-h-11 items-center gap-3 font-sans text-sm md:col-span-2">
        <input type="checkbox" className="h-5 w-5" checked={canEditSite} onChange={(event) => setCanEditSite(event.target.checked)} />
        Can edit the website (Edit / Save on any page)
      </label>
      <label className="md:col-span-2">
        <span className="label-caps">Party / plus-ones</span>
        <input name="party" defaultValue={initial?.party.join(", ")} placeholder="David Fore, Maya Fore" className="input-line" />
      </label>
      <fieldset className="md:col-span-2">
        <legend className="label-caps">Tags — what they can see</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {catalog.map((tag) => {
            const on = tags.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                className={`min-h-11 rounded-full px-4 font-sans text-[0.58rem] uppercase tracking-[0.14em] ${
                  on ? "bg-forest text-ivory" : "bg-cream"
                }`}
                onClick={() => setTags(on ? tags.filter((item) => item !== tag.id) : [...tags, tag.id])}
              >
                {tag.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <input type="hidden" name="events" defaultValue={(initial?.events ?? ["welcome", "ceremony", "reception", "brunch"]).join(",")} />
      <div className="flex flex-col gap-3 sm:flex-row md:col-span-2">
        <button type="submit" className="btn-primary min-h-12 w-full sm:w-auto">{initial ? "Save guest" : "Add guest"}</button>
        {initial ? (
          <button type="button" className="btn-secondary min-h-12 w-full sm:w-auto" onClick={onCancel}>Cancel</button>
        ) : null}
      </div>
    </form>
  );
}

function RegistryLinkEditor() {
  const { state, updateSiteCopy } = useHub();
  const saved = state.siteCopy["registry.url"] ?? "";
  const [value, setValue] = useState(saved);
  const [note, setNote] = useState("");

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  return (
    <section className="soft-card max-w-xl space-y-3 p-5">
      <h2 className="font-serif text-2xl uppercase">Registry button</h2>
      <p className="font-sans text-sm text-charcoal/70">
        Paste the link guests open from View registry. Leave it blank and save to hide the button.
      </p>
      <input
        className="input-line"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="https://"
        inputMode="url"
        autoComplete="off"
      />
      <button
        type="button"
        className="btn-primary"
        onClick={() => {
          const next = value.trim();
          if (!next) {
            updateSiteCopy("registry.url", "");
            setNote("Button hidden.");
            return;
          }
          try {
            const url = new URL(next);
            if (url.protocol !== "https:" && url.protocol !== "http:") {
              setNote("Use a full link, starting with https://");
              return;
            }
            updateSiteCopy("registry.url", url.toString());
            setNote("Saved.");
          } catch {
            setNote("Use a full link, starting with https://");
          }
        }}
      >
        Save link
      </button>
      {note ? <p className="font-sans text-sm text-taupe">{note}</p> : null}
    </section>
  );
}

function SendRsvpListButton() {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className="btn-secondary !min-h-11 !px-4 !py-2"
        onClick={() => {
          setBusy(true);
          void sendRsvpListNow()
            .then((result) => {
              if (result.error) setNote(result.error === "admin" ? "Sign in as admin to send." : result.error);
              else setNote(`Sent the RSVP list to ${result.result?.recipient ?? "admin"}.`);
            })
            .finally(() => setBusy(false));
        }}
      >
        Email RSVP list
      </button>
      {note ? <p className="font-sans text-sm text-taupe">{note}</p> : null}
    </div>
  );
}

function SendRideDigestButton() {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className="btn-secondary !px-3 !py-2"
        onClick={() => {
          setBusy(true);
          void sendRideDigestNow()
            .then((result) => {
              if (result.error) setNote(result.error);
              else if (result.result?.skipped) {
                const why = result.result.reason;
                setNote(
                  why === "empty" || why === "no-requests"
                    ? "No ride requests, so no email went out."
                    : why === "no-recipients"
                      ? "No guest emails to send to."
                      : why === "no-mailer"
                        ? "Mail is not set up on the live site."
                        : "Nothing to send.",
                );
              } else setNote(`Sent to ${result.result?.recipients ?? 0} addresses.`);
            })
            .finally(() => setBusy(false));
        }}
      >
        Send this week's ride emails
      </button>
      {note ? <p className="font-sans text-sm text-taupe">{note}</p> : null}
    </div>
  );
}
