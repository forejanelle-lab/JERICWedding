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
  const email = String(person.email ?? "").trim().toLowerCase();
  const name = String(person.name ?? "").trim().toLowerCase();
  return (
    mergeRsvpLists(rsvps, []).find((rsvp) => {
      const rsvpEmail = String(rsvp.email ?? "").trim().toLowerCase();
      const rsvpName = String(rsvp.name ?? "").trim().toLowerCase();
      if (email && rsvpEmail && rsvpEmail === email) return true;
      if (name && rsvpName === name && (!email || !rsvpEmail || rsvpEmail === email)) return true;
      return false;
    }) ?? null
  );
}
