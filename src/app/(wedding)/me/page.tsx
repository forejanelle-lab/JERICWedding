"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader, SectionWrap } from "@/components/site/PageHeader";
import { canEditWebsite, canSeeEvent, isWeekendEventHidden } from "@/lib/hub/access";
import { PLACES, STAY_LABELS } from "@/lib/hub/content";
import { guestName, useHub } from "@/lib/hub/store";
import { latestRsvpFor } from "@/lib/rsvp/merge";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { EventId, StayArea } from "@/lib/hub/types";
import { formatDate, formatTime } from "@/lib/hub/utils";
import { requestRideDigestUnsubscribe } from "@/lib/rides/client";

const STAY_AREAS = Object.keys(STAY_LABELS) as StayArea[];

export default function DashboardPage() {
  const { state, ready, me, signOut, updateStay, updateMyAddress, updateMyContact, reloadRsvps } = useHub();
  const { t, locale } = useI18n();
  const router = useRouter();
  const [rsvpsChecked, setRsvpsChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void reloadRsvps().finally(() => {
      if (!cancelled) setRsvpsChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadRsvps]);

  if (!state.identity) {
    return (
      <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-28">
        <SectionWrap>
          <PageHeader
            eyebrow="Personal, not public"
            title="My Weekend"
            description="Join the community to keep your RSVP, rides, Italy list, and game score in one place."
          />
          <div className="mt-10 flex justify-center">
            <Link href="/join?next=/me" className="btn-primary">
              {t("me.joinCommunity")}
            </Link>
          </div>
        </SectionWrap>
      </main>
    );
  }

  const personName = `${state.identity.firstName} ${state.identity.lastName}`.trim();
  const myRsvp = latestRsvpFor(state.rsvps, {
    email: state.identity.email,
    name: personName,
  });
  const admin = canEditWebsite(state);
  const listedEvents = (myRsvp?.attending ? myRsvp.events : []) as EventId[];
  const visibleEvents = listedEvents.filter((event) => {
    if (!canSeeEvent(state, event)) return false;
    if (!admin && isWeekendEventHidden(state, event)) return false;
    return true;
  });
  const myRides = me ? state.rides.filter((ride) => ride.authorId === me.id) : [];
  const myAsks = me ? state.seatAsks.filter((ask) => ask.fromGuestId === me.id) : [];
  const saved = PLACES.filter((place) => (state.savedPlaces ?? []).includes(place.id));
  const myPoints = me?.points ?? 0;
  const arrivalAirport = myRsvp?.airport || me?.arrivalAirport || "";
  const arrivalDate = myRsvp?.arrivalDate || me?.arrivalDate || "";
  const stay = myRsvp?.stay || me?.stay || null;
  const rsvpStatus = myRsvp
    ? myRsvp.attending
      ? t("me.confirmed")
      : t("me.regrets")
    : ready && rsvpsChecked
      ? t("me.notSubmitted")
      : "…";

  return (
    <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-28">
      <SectionWrap className="bg-ivory">
        <p className="text-center font-script text-2xl italic text-taupe">{t("me.hi", { name: state.identity.firstName })}</p>
        <h1 className="mt-2 text-center font-serif text-4xl font-light tracking-[0.1em] uppercase">{t("me.yourWeekend")}</h1>
      </SectionWrap>

      <SectionWrap className="bg-cream">
        <AddressEditor
          savedAddress={me?.address || matchingInvite(state.invites, state.identity)?.address || ""}
          onSave={updateMyAddress}
        />
        <ContactEditor
          savedEmail={state.identity.email || ""}
          savedPhone={matchingInvite(state.invites, state.identity)?.phone || ""}
          onSave={async (email, phone) => {
            await updateMyContact(email, phone);
            router.refresh();
          }}
        />
        <div className="mx-auto mt-4 grid max-w-4xl gap-4 md:grid-cols-2">
          <article className="soft-card p-6">
            <p className="label-caps">{t("me.rsvp")}</p>
            <p className="mt-3 font-serif text-2xl">{rsvpStatus}</p>
            {myRsvp?.attending && myRsvp.partyAttending?.length ? (
              <p className="mt-2 font-sans text-sm text-charcoal/70">{myRsvp.partyAttending.join(", ")}</p>
            ) : null}
            <ul className="mt-4 space-y-1 font-sans text-sm text-charcoal/70">
              {visibleEvents.map((event) => (
                <li key={event}>✓ {t(`event.${event}`)}</li>
              ))}
            </ul>
            <Link href="/rsvp" className="mt-4 inline-block font-sans text-[0.65rem] uppercase tracking-[0.18em] text-olive">
              {t("me.updateRsvp")}
            </Link>
          </article>

          <article className="soft-card p-6">
            <p className="label-caps">{t("me.travel")}</p>
            <p className="mt-3 font-sans text-sm text-charcoal/70">
              {arrivalAirport ? t("me.flyingInto", { airport: arrivalAirport }) : t("me.airportNot")}
            </p>
            <p className="mt-1 font-sans text-sm text-charcoal/70">
              {arrivalDate ? t("me.arriving", { date: formatDate(arrivalDate, locale) }) : ""}
            </p>
            <p className="mt-1 font-sans text-sm text-charcoal/70">
              {t("me.stayingIn", { place: stay ? t(`stay.${stay}`) : t("me.areaTbd") })}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {STAY_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => updateStay(area)}
                  className={`rounded-full border px-3 py-1.5 font-sans text-[0.55rem] uppercase tracking-[0.14em] ${
                    stay === area ? "border-forest bg-forest text-ivory" : "border-taupe/20"
                  }`}
                >
                  {t(`stay.${area}`)}
                </button>
              ))}
            </div>
          </article>

          <article className="soft-card p-6">
            <p className="label-caps">{t("me.rides")}</p>
            {myRides.length === 0 && myAsks.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-charcoal/70">{t("me.noneYet")}</p>
            ) : (
              <ul className="mt-3 space-y-2 font-sans text-sm text-charcoal/70">
                {myRides.map((ride) => (
                  <li key={ride.id}>
                    {ride.from} → {ride.to} · {formatDate(ride.date, locale)} {formatTime(ride.time, locale)}
                  </li>
                ))}
                {myAsks.map((ask) => (
                  <li key={ask.id}>{t("me.seatRequest", { status: t(`status.${ask.status}`) })}</li>
                ))}
              </ul>
            )}
            <Link href="/rides" className="mt-4 inline-block font-sans text-[0.65rem] uppercase tracking-[0.18em] text-olive">
              {t("me.rideBoard")}
            </Link>
          </article>

          <article className="soft-card p-6">
            <p className="label-caps">{t("me.italyList")}</p>
            <p className="mt-3 font-serif text-2xl">{t("me.savedPlaces", { n: saved.length })}</p>
            <ul className="mt-3 space-y-1 font-sans text-sm text-charcoal/70">
              {saved.slice(0, 4).map((place) => (
                <li key={place.id}>{place.name}</li>
              ))}
            </ul>
            <Link href="/things-to-do" className="mt-4 inline-block font-sans text-[0.65rem] uppercase tracking-[0.18em] text-olive">
              {t("me.browsePlaces")}
            </Link>
          </article>

          <article className="soft-card p-6">
            <p className="label-caps">{t("me.gameScore")}</p>
            <p className="mt-3 font-serif text-4xl">{myPoints.toLocaleString()}</p>
            <p className="mt-2 font-sans text-sm text-taupe">{t("me.signedIn", { name: me ? guestName(me) : personName })}</p>
            <Link href="/leaderboard" className="mt-4 inline-block font-sans text-[0.65rem] uppercase tracking-[0.18em] text-olive">
              {t("me.leaderboard")}
            </Link>
          </article>
        </div>
        <div className="mt-10 space-y-3 text-center">
          {state.identity.email ? <RideEmailOptOut email={state.identity.email} /> : null}
          <button type="button" className="font-sans text-[0.65rem] uppercase tracking-[0.2em] text-taupe" onClick={() => void signOut()}>
            {t("me.signOut")}
          </button>
        </div>
      </SectionWrap>
    </main>
  );
}

function matchingInvite(
  invites: { email?: string; firstName?: string; lastName?: string; address?: string; phone?: string; party?: string[] }[],
  identity: { email?: string; firstName?: string; lastName?: string } | null,
) {
  if (!identity) return null;
  const email = identity.email?.trim().toLowerCase() ?? "";
  const first = identity.firstName?.trim().toLowerCase() ?? "";
  const last = identity.lastName?.trim().toLowerCase() ?? "";
  const full = `${first} ${last}`.trim();
  return (
    invites.find((invite) => email && (invite.email ?? "").trim().toLowerCase() === email) ??
    invites.find(
      (invite) =>
        (invite.firstName ?? "").trim().toLowerCase() === first &&
        (invite.lastName ?? "").trim().toLowerCase() === last &&
        first,
    ) ??
    invites.find((invite) => (invite.party ?? []).some((name) => name.trim().toLowerCase() === full)) ??
    null
  );
}

function AddressEditor({ savedAddress, onSave }: { savedAddress: string; onSave: (address: string) => Promise<void> }) {
  const { t } = useI18n();
  const [address, setAddress] = useState(savedAddress);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!touched) setAddress(savedAddress);
  }, [savedAddress, touched]);

  return (
    <form
      className="mx-auto flex max-w-4xl flex-col gap-3 rounded-2xl border border-taupe/15 bg-ivory px-4 py-3 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        void onSave(address)
          .then(() => {
            setSaved(true);
            setTouched(false);
          })
          .catch(() => {
            setSaved(false);
            setError(t("me.contactFailed"));
          })
          .finally(() => setBusy(false));
      }}
    >
      <label className="block min-w-0 flex-1">
        <span className="label-caps">{t("me.address")}</span>
        <input
          className="input-line"
          value={address}
          autoComplete="street-address"
          placeholder={t("me.addressPh")}
          onChange={(event) => {
            setAddress(event.target.value);
            setTouched(true);
            setSaved(false);
            setError("");
          }}
        />
      </label>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="submit" className="btn-primary min-h-11 px-5" disabled={busy}>
          {saved ? t("me.addressSaved") : t("me.saveAddress")}
        </button>
        {error ? <p className="font-sans text-xs text-[#C45C4A]">{error}</p> : null}
      </div>
    </form>
  );
}

function ContactEditor({
  savedEmail,
  savedPhone,
  onSave,
}: {
  savedEmail: string;
  savedPhone: string;
  onSave: (email: string, phone: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState(savedEmail);
  const [phone, setPhone] = useState(savedPhone);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!touched) {
      setEmail(savedEmail);
      setPhone(savedPhone);
    }
  }, [savedEmail, savedPhone, touched]);

  return (
    <form
      className="mx-auto mt-4 flex max-w-4xl flex-col gap-3 rounded-2xl border border-taupe/15 bg-ivory px-4 py-3 lg:flex-row lg:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        const nextEmail = email.trim();
        if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          setError(t("me.emailInvalid"));
          setSaved(false);
          return;
        }
        setBusy(true);
        setError("");
        void onSave(nextEmail, phone.trim())
          .then(() => {
            setSaved(true);
            setTouched(false);
          })
          .catch((reason: unknown) => {
            const code = reason instanceof Error ? reason.message : "";
            setSaved(false);
            setError(
              code === "email"
                ? t("me.emailInvalid")
                : code === "email-taken"
                  ? t("me.emailTaken")
                  : t("me.contactFailed"),
            );
          })
          .finally(() => setBusy(false));
      }}
    >
      <label className="block min-w-0 flex-1">
        <span className="label-caps">{t("me.email")}</span>
        <input
          className="input-line"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          placeholder={t("me.emailPh")}
          onChange={(event) => {
            setEmail(event.target.value);
            setTouched(true);
            setSaved(false);
            setError("");
          }}
        />
      </label>
      <label className="block min-w-0 flex-1">
        <span className="label-caps">{t("me.phone")}</span>
        <input
          className="input-line"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          placeholder={t("me.phonePh")}
          onChange={(event) => {
            setPhone(event.target.value);
            setTouched(true);
            setSaved(false);
            setError("");
          }}
        />
      </label>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="submit" className="btn-primary min-h-11 px-5" disabled={busy}>
          {saved ? t("me.contactSaved") : t("me.saveContact")}
        </button>
        {error ? <p className="font-sans text-xs text-[#C45C4A]">{error}</p> : null}
      </div>
    </form>
  );
}

function RideEmailOptOut({ email }: { email: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  if (done) {
    return <p className="font-sans text-[0.65rem] uppercase tracking-[0.2em] text-olive">{t("me.unsubscribedRides")}</p>;
  }
  return (
    <button
      type="button"
      disabled={busy}
      className="font-sans text-[0.65rem] uppercase tracking-[0.2em] text-taupe"
      onClick={() => {
        setBusy(true);
        void requestRideDigestUnsubscribe(email)
          .then(() => setDone(true))
          .finally(() => setBusy(false));
      }}
    >
      {t("me.unsubscribeRides")}
    </button>
  );
}
