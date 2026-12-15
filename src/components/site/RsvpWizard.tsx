"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EVENT_LABELS, STAY_LABELS } from "@/lib/hub/content";
import { DEFAULT_GUEST_TAGS, EVENT_ACCESS, EVENT_ID_TAG, hasTagAccess, inviteTags, isWeekendEventHidden } from "@/lib/hub/access";
import { PageHeader, SectionWrap } from "@/components/site/PageHeader";
import { householdNames, lookupInvites, useHub } from "@/lib/hub/store";
import { latestRsvpFor } from "@/lib/rsvp/merge";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { EventId, InviteRecord, StayArea } from "@/lib/hub/types";
import { formatDate, formatTime } from "@/lib/hub/utils";

function hasEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function namePartsFromQuery(query: string) {
  return query.trim().split(/\s+/).filter(Boolean);
}

export function RsvpWizard({ initialName = "" }: { initialName?: string }) {
  const { submitRsvp, suggestSong, state } = useHub();
  const { t, locale } = useI18n();
  function eventsForInvite(record: InviteRecord | null) {
    const tags = inviteTags(record, state);
    return (Object.keys(EVENT_LABELS) as EventId[]).filter((event) => {
      if (isWeekendEventHidden(state, event)) return false;
      if (tags.includes(event)) return true;
      return hasTagAccess(tags, EVENT_ACCESS[event] ?? [EVENT_ID_TAG[event]]);
    });
  }
  const [query, setQuery] = useState(initialName);
  const [queryTouched, setQueryTouched] = useState(false);
  const [invite, setInvite] = useState<InviteRecord | null>(null);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (queryTouched || query.trim()) return;
    const fromIdentity = [state.identity?.firstName, state.identity?.lastName].filter(Boolean).join(" ").trim();
    if (fromIdentity) {
      setQuery(fromIdentity);
      return;
    }
    try {
      const fromGate = window.localStorage.getItem("jeric-gate-name")?.trim() ?? "";
      if (fromGate) setQuery(fromGate);
    } catch {
      // The name field stays empty if storage is blocked.
    }
  }, [query, queryTouched, state.identity?.firstName, state.identity?.lastName]);

  const matches = useMemo(() => lookupInvites(state.invites, query), [state.invites, query]);
  const names = invite ? householdNames(invite) : [];
  const showTravel = invite ? !invite.inItaly : true;
  const allowedEvents = eventsForInvite(invite);

  const [form, setForm] = useState({
    name: "",
    email: "",
    attending: true,
    events: ["welcome", "ceremony", "reception", "brunch"] as EventId[],
    guestCount: 1,
    dietary: "",
    songTitle: "",
    songArtist: "",
    songBy: "",
    airport: "",
    arrivalDate: "",
    arrivalTime: "",
    departureDate: "",
    departureTime: "",
    stay: "" as StayArea | "",
    inviteId: "",
    partyAttending: [] as string[],
    extraGuest: "",
  });

  const stepKeys = [
    "find",
    "attending",
    ...(allowedEvents.length ? (["events"] as const) : []),
    "party",
    "dietary",
    "song",
    ...(showTravel ? (["travel"] as const) : []),
    "confirm",
  ];
  const currentKey = stepKeys[step] ?? "confirm";
  const unmatchedName = namePartsFromQuery(query);
  const canContinueWithoutMatch = unmatchedName.length > 0;
  const savedName = [state.identity?.firstName, state.identity?.lastName].filter(Boolean).join(" ").trim() || initialName;
  const savedRsvp = latestRsvpFor(state.rsvps, { email: state.identity?.email, name: savedName });

  function eventLabel(event: EventId) {
    return t(`event.${event}`);
  }

  function stayLabel(area: StayArea) {
    return t(`stay.${area}`);
  }

  function selectInvite(record: InviteRecord) {
    const household = householdNames(record);
    setInvite(record);
    setForm((prev) => ({
      ...prev,
      name: `${record.firstName} ${record.lastName}`,
      email: record.email || state.identity?.email || prev.email,
      events: eventsForInvite(record),
      guestCount: household.length,
      inviteId: record.id,
      partyAttending: household,
      songBy: `${record.firstName} ${record.lastName}`.trim(),
    }));
    setStep(1);
  }

  function rsvpPayload(overrides: Partial<typeof form> & { guestCount: number; events?: EventId[]; partyAttending?: string[] }) {
    const songTitle = (overrides.songTitle ?? form.songTitle).trim();
    const songArtist = (overrides.songArtist ?? form.songArtist).trim();
    const songBy = (overrides.songBy ?? form.songBy).trim() || form.name;
    return {
      name: form.name,
      email: form.email,
      attending: form.attending,
      events: overrides.events ?? form.events,
      guestCount: overrides.guestCount,
      dietary: form.dietary,
      song: [songTitle, songArtist].filter(Boolean).join(" — "),
      airport: form.airport,
      arrivalDate: form.arrivalDate,
      arrivalTime: form.arrivalTime,
      departureDate: form.departureDate,
      departureTime: form.departureTime,
      stay: form.stay,
      inviteId: form.inviteId,
      partyAttending: overrides.partyAttending ?? form.partyAttending,
      songTitle,
      songArtist,
      songBy,
    };
  }

  async function finishRsvp(record: ReturnType<typeof rsvpPayload>) {
    const { songTitle, songArtist, songBy, ...rsvp } = record;
    setSaving(true);
    setError("");
    let saved = false;
    try {
      saved = await submitRsvp(rsvp);
    } catch {
      saved = false;
    }
    setSaving(false);
    if (!saved) {
      setError(t("rsvp.saveError"));
      return;
    }
    if (songTitle && songArtist) {
      suggestSong(songTitle, songArtist, songBy);
    }
    setDone(true);
  }

  function partyWithExtra(current = form) {
    const name = current.extraGuest.trim();
    const party = current.partyAttending ?? [];
    if (!name || party.some((item) => item.toLowerCase() === name.toLowerCase())) return party;
    return [...party, name];
  }

  function next() {
    if (currentKey === "party") {
      const partyAttending = partyWithExtra();
      if (partyAttending !== form.partyAttending || form.extraGuest) {
        setForm({ ...form, partyAttending, extraGuest: "" });
      }
    }
    if ((step === 1 && !form.attending) || step >= stepKeys.length - 1) {
      if (!hasEmail(form.email)) return;
    }
    if (step === 1 && !form.attending) {
      finishRsvp(rsvpPayload({ events: [], guestCount: 0, partyAttending: [] }));
      return;
    }
    if (step >= stepKeys.length - 1) {
      const partyAttending = partyWithExtra();
      finishRsvp(rsvpPayload({ guestCount: partyAttending.length || form.guestCount, partyAttending }));
      return;
    }
    setStep((value) => value + 1);
  }

  if (done) {
    return (
      <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-28">
        <SectionWrap className="bg-ivory">
          <div className="mx-auto max-w-lg text-center">
            <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-full bg-sage/20 font-serif text-4xl text-forest">
              ✓
            </div>
            <p className="font-script text-2xl italic text-taupe">Grazie</p>
            <h1 className="mt-3 font-serif text-[1.85rem] font-light leading-tight tracking-[0.06em] uppercase md:text-4xl md:tracking-[0.1em]">
              {form.attending ? t("rsvp.seeYou") : t("rsvp.missYou")}
            </h1>
            <p className="mt-5 font-sans text-charcoal/70">
              {form.attending
                ? `${form.partyAttending.join(", ") || form.name} · ${form.events.map((event) => eventLabel(event)).join(", ")}`
                : t("rsvp.thanksKnow")}
            </p>
            <div className="mt-10 flex justify-center">
              <Link href="/" className="btn-primary">
                {t("rsvp.backHome")}
              </Link>
            </div>
          </div>
        </SectionWrap>
      </main>
    );
  }

  const label = t(`rsvp.step.${currentKey}`);

  return (
    <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-28">
      <SectionWrap className="bg-ivory">
        <PageHeader eyebrow="Kindly reply" title="RSVP" description="Find your invitation — we'll fill in your party from our list." editId="rsvp" />
        <div className="mx-auto mt-10 flex max-w-xl justify-between gap-1">
          {stepKeys.map((item, index) => (
            <div key={item} className={`h-1 flex-1 rounded-full ${index <= step ? "bg-forest" : "bg-beige"}`} />
          ))}
        </div>
        <p className="mt-4 text-center label-caps">
          {t("rsvp.stepLabel", { n: step + 1, label })}
        </p>

        <div className="mx-auto mt-10 max-w-md">
          {step === 0 ? (
            <div>
              {savedRsvp ? (
                <div className="mb-8 rounded-2xl border border-taupe/20 bg-cream/50 px-5 py-5">
                  <p className="label-caps">{t("rsvp.latest")}</p>
                  <p className="mt-2 font-serif text-2xl">{savedRsvp.attending ? t("rsvp.seeYou") : t("rsvp.missYou")}</p>
                  <p className="mt-2 font-sans text-sm text-charcoal/70">
                    {savedRsvp.name}
                    {savedRsvp.attending && savedRsvp.partyAttending?.length
                      ? ` · ${savedRsvp.partyAttending.join(", ")}`
                      : ""}
                  </p>
                </div>
              ) : null}
              <label className="block">
                <span className="label-caps">{t("rsvp.yourName")}</span>
                <input
                  className="input-line"
                  value={query}
                  onChange={(event) => {
                    setQueryTouched(true);
                    setQuery(event.target.value);
                  }}
                  placeholder={t("rsvp.namePlaceholder")}
                />
              </label>
              <div className="mt-4 space-y-2">
                {matches.map((record) => {
                  const party = Array.isArray(record.party) ? record.party : [];
                  return (
                  <button
                    key={record.id}
                    type="button"
                    className="w-full rounded-2xl border border-taupe/20 px-4 py-4 text-left hover:border-forest"
                    onClick={() => selectInvite(record)}
                  >
                    <p className="font-serif text-xl">
                      {record.firstName} {record.lastName}
                    </p>
                    <p className="mt-1 font-sans text-sm text-charcoal/65">
                      {record.location}
                      {record.inItaly ? ` · ${t("rsvp.italyGuest")}` : ""}
                      {party.length ? ` · ${t("rsvp.partyOf", { n: party.length + 1 })}` : ""}
                    </p>
                    {party.length ? (
                      <p className="mt-1 font-sans text-xs text-taupe">{t("rsvp.with", { names: party.join(", ") })}</p>
                    ) : null}
                  </button>
                  );
                })}
              </div>
              {query.length >= 2 && matches.length === 0 ? (
                <p className="mt-4 font-sans text-sm text-taupe">
                  {t("rsvp.noMatch")}
                </p>
              ) : null}
              <button
                type="button"
                className={`mt-6 w-full disabled:opacity-40 ${matches.length === 0 && canContinueWithoutMatch ? "btn-primary" : "btn-secondary"}`}
                disabled={!canContinueWithoutMatch}
                onClick={() => {
                  const [first, ...rest] = unmatchedName;
                  if (!first) return;
                  selectInvite({
                    id: `new-${Date.now()}`,
                    firstName: first,
                    lastName: rest.join(" "),
                    email: state.identity?.email || "",
                    location: "",
                    inItaly: false,
                    party: [],
                    events: ["welcome", "ceremony", "reception", "brunch"],
                    tags: [...DEFAULT_GUEST_TAGS],
                  });
                }}
              >
                {t("rsvp.continueWithout")}
              </button>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-4">
              <p className="text-center font-sans text-sm text-charcoal/70">
                {invite?.inItaly ? t("rsvp.italyGuestLine", { name: form.name }) : form.name}
              </p>
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => setForm({ ...form, attending: value })}
                  className={`rounded-2xl border px-6 py-6 font-serif text-2xl uppercase ${
                    form.attending === value ? "border-forest bg-forest text-ivory" : "border-taupe/20"
                  }`}
                >
                  {value ? t("rsvp.yes") : t("rsvp.no")}
                </button>
              ))}
              {!hasEmail(form.email) ? (
                <label className="block text-left">
                  <span className="label-caps">{t("join.email")}</span>
                  <input
                    className="input-line"
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                    autoComplete="email"
                  />
                </label>
              ) : null}
            </div>
          ) : null}

          {currentKey === "events" ? (
            <div className="space-y-3">
              {allowedEvents.map((event) => {
                const on = (form.events ?? []).includes(event);
                return (
                  <label
                    key={event}
                    className={`flex w-full cursor-pointer items-center gap-4 rounded-2xl border px-5 py-4 text-left ${on ? "border-forest bg-sage/15" : "border-taupe/20"}`}
                  >
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-forest"
                      checked={on}
                      onChange={() =>
                        setForm({
                          ...form,
                          events: on ? (form.events ?? []).filter((item) => item !== event) : [...(form.events ?? []), event],
                        })
                      }
                    />
                    <span className="font-sans text-charcoal">{eventLabel(event)}</span>
                  </label>
                );
              })}
            </div>
          ) : null}

          {currentKey === "party" ? (
            <div className="space-y-3">
              <p className="font-sans text-sm text-charcoal/70">{t("rsvp.whoComing")}</p>
              {[...names, ...(form.partyAttending ?? []).filter((name) => !names.some((item) => item.toLowerCase() === name.toLowerCase()))].map((name) => {
                const on = (form.partyAttending ?? []).includes(name);
                return (
                  <label
                    key={name}
                    className={`flex w-full cursor-pointer items-center gap-4 rounded-2xl border px-5 py-4 text-left ${on ? "border-forest bg-sage/15" : "border-taupe/20"}`}
                  >
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-forest"
                      checked={on}
                      onChange={() =>
                        setForm({
                          ...form,
                          partyAttending: on
                            ? form.partyAttending.filter((item) => item !== name)
                            : [...form.partyAttending, name],
                        })
                      }
                    />
                    <span className="font-sans text-charcoal">{name}</span>
                  </label>
                );
              })}
              <label className="block pt-2">
                <span className="label-caps">{t("rsvp.addGuest")}</span>
                <input
                  className="input-line"
                  value={form.extraGuest}
                  onChange={(event) => setForm({ ...form, extraGuest: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    const name = form.extraGuest.trim();
                    if (!name || (form.partyAttending ?? []).some((item) => item.toLowerCase() === name.toLowerCase())) return;
                    setForm({
                      ...form,
                      extraGuest: "",
                      partyAttending: [...form.partyAttending, name],
                    });
                  }}
                  placeholder={t("rsvp.addGuestPh")}
                  autoComplete="off"
                />
              </label>
            </div>
          ) : null}

          {currentKey === "dietary" ? (
            <label className="block">
              <span className="label-caps">{t("rsvp.dietary")}</span>
              <input className="input-line" value={form.dietary} onChange={(e) => setForm({ ...form, dietary: e.target.value })} placeholder={t("rsvp.dietaryPh")} />
            </label>
          ) : null}

          {currentKey === "song" ? (
            <div className="space-y-4">
              <p className="font-sans text-sm text-charcoal/70">{t("rsvp.song")}</p>
              <input
                className="input-line"
                value={form.songTitle}
                onChange={(event) => setForm({ ...form, songTitle: event.target.value })}
                placeholder={t("songs.titleField")}
                autoComplete="off"
              />
              <input
                className="input-line"
                value={form.songArtist}
                onChange={(event) => setForm({ ...form, songArtist: event.target.value })}
                placeholder={t("songs.artist")}
                autoComplete="off"
              />
              <input
                className="input-line"
                value={form.songBy}
                onChange={(event) => setForm({ ...form, songBy: event.target.value })}
                placeholder={t("songs.yourName")}
                autoComplete="name"
              />
            </div>
          ) : null}

          {currentKey === "travel" ? (
            <div className="space-y-6">
              <p className="font-sans text-sm text-charcoal/70">
                {t("rsvp.travelHelp")}
              </p>
              <label className="block">
                <span className="label-caps">{t("rsvp.arrivalAirport")}</span>
                <input className="input-line" value={form.airport} onChange={(e) => setForm({ ...form, airport: e.target.value })} placeholder="NAP or FCO" />
              </label>
              <div className="grid gap-6 sm:grid-cols-2">
                <label>
                  <span className="label-caps">{t("rsvp.arrivalDate")}</span>
                  <input type="date" className="input-line" value={form.arrivalDate} onChange={(e) => setForm({ ...form, arrivalDate: e.target.value })} />
                </label>
                <label>
                  <span className="label-caps">{t("rsvp.arrivalTime")}</span>
                  <input type="time" className="input-line" value={form.arrivalTime} onChange={(e) => setForm({ ...form, arrivalTime: e.target.value })} />
                </label>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <label>
                  <span className="label-caps">{t("rsvp.departureDate")}</span>
                  <input type="date" className="input-line" value={form.departureDate} onChange={(e) => setForm({ ...form, departureDate: e.target.value })} />
                </label>
                <label>
                  <span className="label-caps">{t("rsvp.departureTime")}</span>
                  <input type="time" className="input-line" value={form.departureTime} onChange={(e) => setForm({ ...form, departureTime: e.target.value })} />
                </label>
              </div>
              <label className="block">
                <span className="label-caps">{t("rsvp.stay")}</span>
                <select className="input-line" value={form.stay} onChange={(e) => setForm({ ...form, stay: e.target.value as StayArea | "" })}>
                  <option value="">{t("rsvp.preferNot")}</option>
                  {(Object.keys(STAY_LABELS) as StayArea[]).map((area) => (
                    <option key={area} value={area}>{stayLabel(area)}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {currentKey === "confirm" ? (
            <dl className="space-y-3 font-sans text-sm text-charcoal/80">
              <div className="flex justify-between"><dt>{t("rsvp.name")}</dt><dd>{form.name}</dd></div>
              {hasEmail(form.email) ? (
                <div className="flex justify-between gap-6"><dt>{t("join.email")}</dt><dd className="text-right">{form.email}</dd></div>
              ) : (
                <label className="block text-left">
                  <span className="label-caps">{t("join.email")}</span>
                  <input
                    className="input-line"
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                    autoComplete="email"
                  />
                </label>
              )}
              <div className="flex justify-between"><dt>{t("rsvp.attending")}</dt><dd>{form.attending ? t("rsvp.yes") : t("rsvp.no")}</dd></div>
              <div className="flex justify-between gap-6"><dt>{t("rsvp.party")}</dt><dd className="text-right">{(form.partyAttending ?? []).join(", ") || form.name}</dd></div>
              <div className="flex justify-between gap-6"><dt>{t("rsvp.events")}</dt><dd className="text-right">{(form.events ?? []).map((e) => eventLabel(e)).join(", ")}</dd></div>
              {form.songTitle || form.songArtist ? (
                <div className="flex justify-between gap-6">
                  <dt>{t("rsvp.song")}</dt>
                  <dd className="text-right">{[form.songTitle, form.songArtist].filter(Boolean).join(" — ")}</dd>
                </div>
              ) : null}
              {showTravel && form.arrivalDate ? (
                <div className="flex justify-between gap-6">
                  <dt>{t("rsvp.arrival")}</dt>
                  <dd className="text-right">
                    {[formatDate(form.arrivalDate, locale), form.arrivalTime ? formatTime(form.arrivalTime, locale) : "", form.airport]
                      .filter(Boolean)
                      .join(" ")}
                  </dd>
                </div>
              ) : null}
              {showTravel && form.departureDate ? (
                <div className="flex justify-between gap-6">
                  <dt>{t("rsvp.departure")}</dt>
                  <dd className="text-right">
                    {[formatDate(form.departureDate, locale), form.departureTime ? formatTime(form.departureTime, locale) : ""]
                      .filter(Boolean)
                      .join(" ")}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {step > 0 ? (
            <div className="mt-10">
              {((step === 1 && !form.attending) || step >= stepKeys.length - 1) && !hasEmail(form.email) ? (
                <p className="mb-4 text-center font-sans text-sm text-charcoal/70">{t("rsvp.needEmail")}</p>
              ) : null}
              {error ? <p className="mb-4 text-center font-sans text-sm text-charcoal">{error}</p> : null}
              <div className="flex justify-between">
                <button type="button" className="btn-secondary" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={saving}>
                  {t("rsvp.back")}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={next}
                  disabled={saving || (((step === 1 && !form.attending) || step >= stepKeys.length - 1) && !hasEmail(form.email))}
                >
                  {saving ? t("rsvp.saving") : step >= stepKeys.length - 1 ? t("rsvp.submit") : t("rsvp.continue")}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </SectionWrap>
    </main>
  );
}
