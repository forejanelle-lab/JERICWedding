import type { RsvpRecord } from "@/lib/hub/types";

export function rsvpIdentityKey(rsvp: Pick<RsvpRecord, "email" | "name" | "inviteId">) {
  const email = String(rsvp.email ?? "").trim().toLowerCase();
  if (email) return `email:${email}`;
  return `name:${String(rsvp.name ?? "").trim().toLowerCase()}|${String(rsvp.inviteId ?? "").trim().toLowerCase()}`;
}

function newerRsvp(current: RsvpRecord, incoming: RsvpRecord) {
  return String(incoming.submittedAt ?? "") >= String(current.submittedAt ?? "");
}

export function mergeRsvpLists(local: RsvpRecord[], remote: RsvpRecord[]) {
  const byKey = new Map<string, RsvpRecord>();
  for (const rsvp of [...local, ...remote]) {
    if (!rsvp?.id || !String(rsvp.name ?? "").trim()) continue;
    const key = rsvpIdentityKey(rsvp);
    const current = byKey.get(key);
    if (!current || newerRsvp(current, rsvp)) byKey.set(key, rsvp);
  }
  return [...byKey.values()].sort((a, b) => String(b.submittedAt ?? "").localeCompare(String(a.submittedAt ?? "")));
}

export function latestRsvpFor(
  rsvps: RsvpRecord[],
  person: { email?: string; name?: string },
): RsvpRecord | null {
  const name = String(person.name ?? "").trim().toLowerCase();
  if (!name) return null;
  const email = String(person.email ?? "").trim().toLowerCase();
  const named = mergeRsvpLists(rsvps, []).filter((rsvp) => String(rsvp.name ?? "").trim().toLowerCase() === name);
  if (!named.length) return null;
  if (!email) return named[0];
  return named.find((rsvp) => String(rsvp.email ?? "").trim().toLowerCase() === email) ?? named[0];
}
