import { RSVP_NOTIFY_EMAIL, sendAdminHtmlEmail } from "@/lib/brevo/rsvp";
import { EVENT_LABELS, STAY_LABELS } from "@/lib/hub/content";
import type { EventId, RsvpRecord } from "@/lib/hub/types";
import { formatDate, formatTime } from "@/lib/hub/utils";
import { loadRsvpStore } from "@/lib/rsvp/store";

function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function partySize(rsvp: RsvpRecord) {
  const party = Array.isArray(rsvp.partyAttending) ? rsvp.partyAttending : [];
  if (party.length) return party.length;
  return rsvp.guestCount || (rsvp.attending ? 1 : 0);
}

function byName(a: RsvpRecord, b: RsvpRecord) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function detailLines(rsvp: RsvpRecord) {
  const lines: string[] = [];
  const party = (rsvp.partyAttending ?? []).filter(Boolean);
  if (party.length) lines.push(party.join(", "));
  else if (rsvp.attending) lines.push(`${partySize(rsvp)} ${partySize(rsvp) === 1 ? "guest" : "guests"}`);
  if (rsvp.email) lines.push(rsvp.email);
  if (rsvp.attending) {
    const events = (Object.keys(EVENT_LABELS) as EventId[])
      .filter((eventId) => (rsvp.events ?? []).includes(eventId))
      .map((eventId) => EVENT_LABELS[eventId]);
    if (events.length) lines.push(events.join(", "));
    if (rsvp.stay) lines.push(`Staying: ${STAY_LABELS[rsvp.stay]}`);
    const arrive = [rsvp.arrivalDate ? formatDate(rsvp.arrivalDate) : "", rsvp.arrivalTime ? formatTime(rsvp.arrivalTime) : "", rsvp.airport]
      .filter(Boolean)
      .join(" ");
    if (arrive) lines.push(`Arrive ${arrive}`);
    const depart = [rsvp.departureDate ? formatDate(rsvp.departureDate) : "", rsvp.departureTime ? formatTime(rsvp.departureTime) : ""]
      .filter(Boolean)
      .join(" ");
    if (depart) lines.push(`Depart ${depart}`);
    if (rsvp.dietary) lines.push(rsvp.dietary);
    if (rsvp.song) lines.push(`Song: ${rsvp.song}`);
  }
  return lines;
}

function personBlock(rsvp: RsvpRecord) {
  const lines = detailLines(rsvp)
    .map((line) => `<br/><span style="color:#77736C">${escapeHtml(line)}</span>`)
    .join("");
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.45;color:#242424"><strong>${escapeHtml(rsvp.name)}</strong>${lines}</p>`;
}

function buildHtml(yes: RsvpRecord[], no: RsvpRecord[]) {
  const yesPeople = yes.reduce((sum, rsvp) => sum + partySize(rsvp), 0);
  const eventIds = Object.keys(EVENT_LABELS) as EventId[];
  const eventBlock = yes.length
    ? `<h2 style="font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:#2D3B2D;margin:28px 0 12px">Coming by event</h2>${eventIds
        .map((eventId) => {
          const attending = yes.filter((rsvp) => (rsvp.events ?? []).includes(eventId));
          const people = attending.reduce((sum, rsvp) => sum + partySize(rsvp), 0);
          return `<p style="margin:0 0 8px;font-size:15px;line-height:1.45;color:#242424">${escapeHtml(EVENT_LABELS[eventId])} — ${people} ${people === 1 ? "person" : "people"}</p>`;
        })
        .join("")}`
    : "";
  const yesBlock = yes.length
    ? `<h2 style="font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:#2D3B2D;margin:28px 0 12px">Yes</h2>${yes.map(personBlock).join("")}`
    : "";
  const noBlock = no.length
    ? `<h2 style="font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:#2D3B2D;margin:28px 0 12px">No</h2>${no.map(personBlock).join("")}`
    : "";
  const empty = !yes.length && !no.length ? `<p style="font-size:15px;line-height:1.5;color:#77736C">No RSVPs yet.</p>` : "";
  const origin = siteOrigin();
  return `<!doctype html>
<html><body style="margin:0;background:#F9F7F2;font-family:Georgia,serif">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;background:#F9F7F2;color:#242424">
    <p style="letter-spacing:0.2em;text-transform:uppercase;font-size:11px;color:#77736C;font-family:Helvetica,Arial,sans-serif">Janelle &amp; Eric</p>
    <h1 style="font-weight:300;font-size:28px;letter-spacing:0.08em;text-transform:uppercase;margin:8px 0 8px">RSVP list</h1>
    <p style="font-size:15px;line-height:1.5;color:#77736C">${yes.length} yes · ${yesPeople} ${yesPeople === 1 ? "person" : "people"} coming · ${no.length} no</p>
    ${empty}
    ${eventBlock}
    ${yesBlock}
    ${noBlock}
    <p style="margin-top:28px"><a href="${origin}/admin" style="display:inline-block;background:#2D3B2D;color:#F9F7F2;text-decoration:none;padding:12px 18px;border-radius:999px;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase">Open admin</a></p>
  </div>
</body></html>`;
}

export async function sendWeeklyRsvpList() {
  const store = await loadRsvpStore();
  const yes = store.rsvps.filter((rsvp) => rsvp.attending).sort(byName);
  const no = store.rsvps.filter((rsvp) => !rsvp.attending).sort(byName);
  const people = yes.reduce((sum, rsvp) => sum + partySize(rsvp), 0);
  const subject =
    yes.length || no.length
      ? `RSVP list — ${yes.length} yes, ${no.length} no · Janelle & Eric`
      : "RSVP list — no replies yet · Janelle & Eric";

  const result = await sendAdminHtmlEmail({
    subject,
    htmlContent: buildHtml(yes, no),
    tag: "rsvp-weekly-list",
  });

  if (!result.sent) {
    return {
      sent: 0,
      skipped: true,
      reason: result.error?.includes("BREVO_API_KEY") ? ("no-mailer" as const) : ("send-failed" as const),
      error: result.error,
      yes: yes.length,
      no: no.length,
      people,
      recipient: RSVP_NOTIFY_EMAIL,
    };
  }

  return {
    sent: 1,
    skipped: false,
    yes: yes.length,
    no: no.length,
    people,
    recipient: RSVP_NOTIFY_EMAIL,
  };
}
