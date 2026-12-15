import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { BlobNotFoundError, BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { readDurableJson, writeDurableJson } from "@/lib/durable/json";
import type { EventId, RsvpRecord, StayArea } from "@/lib/hub/types";
import { rsvpIdentityKey } from "@/lib/rsvp/merge";

export type RsvpStore = {
  rsvps: RsvpRecord[];
};

const EMPTY: RsvpStore = { rsvps: [] };
const FILE = path.join(process.cwd(), ".data", "rsvps.json");
const KV_KEY = "jeric-rsvps";
const SUPABASE_ROW = "rsvps";
const MAX_RSVPS = 2000;
const ALL_EVENTS: EventId[] = ["welcome", "ceremony", "reception", "brunch"];
const STAYS: StayArea[] = ["sorrento", "naples", "caserta", "rome", "amalfi", "villa", "other"];

type GlobalRsvps = { store?: RsvpStore };

function memory() {
  const global = globalThis as typeof globalThis & { __jericRsvps?: GlobalRsvps };
  if (!global.__jericRsvps) global.__jericRsvps = {};
  return global.__jericRsvps;
}

function rsvpKey(rsvp: Pick<RsvpRecord, "email" | "name" | "inviteId">) {
  return rsvpIdentityKey(rsvp);
}

export function normalizeRsvp(raw: Partial<RsvpRecord> | null | undefined, index = 0): RsvpRecord | null {
  const name = String(raw?.name ?? "").trim();
  if (!name) return null;
  const events = Array.isArray(raw?.events)
    ? raw.events.filter((item): item is EventId => ALL_EVENTS.includes(item as EventId))
    : [];
  const stayRaw = String(raw?.stay ?? "").trim();
  const stay = STAYS.includes(stayRaw as StayArea) ? (stayRaw as StayArea) : "";
  const submittedAt = String(raw?.submittedAt ?? "");
  const stamp = Number.isNaN(new Date(submittedAt).getTime()) ? new Date().toISOString() : submittedAt;
  return {
    id: String(raw?.id ?? `rsvp-${index}`).trim() || `rsvp-${index}`,
    name,
    email: String(raw?.email ?? "").trim().toLowerCase(),
    attending: Boolean(raw?.attending),
    events,
    guestCount: Number(raw?.guestCount) || (Array.isArray(raw?.partyAttending) ? raw.partyAttending.length : 0),
    dietary: String(raw?.dietary ?? "").trim(),
    song: String(raw?.song ?? "").trim(),
    airport: String(raw?.airport ?? "").trim(),
    arrivalDate: String(raw?.arrivalDate ?? "").trim(),
    arrivalTime: String(raw?.arrivalTime ?? "").trim(),
    departureDate: String(raw?.departureDate ?? "").trim(),
    departureTime: String(raw?.departureTime ?? "").trim(),
    stay,
    inviteId: String(raw?.inviteId ?? "").trim(),
    partyAttending: Array.isArray(raw?.partyAttending)
      ? raw.partyAttending.map((item) => String(item).trim()).filter(Boolean)
      : [],
    submittedAt: stamp,
  };
}

function normalizeStore(raw: unknown): RsvpStore {
  const value = (raw ?? {}) as Partial<RsvpStore>;
  const rsvps = Array.isArray(value.rsvps)
    ? value.rsvps.map((item, index) => normalizeRsvp(item, index)).filter((item): item is RsvpRecord => Boolean(item))
    : [];
  return { rsvps };
}

async function fromKv(): Promise<RsvpStore | null> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["GET", KV_KEY]),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { result?: string | null };
    if (!payload.result) return null;
    return normalizeStore(JSON.parse(payload.result));
  } catch {
    return null;
  }
}

async function toKv(store: RsvpStore) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["SET", KV_KEY, JSON.stringify(store)]),
  });
}

function supabaseRest() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

async function fromSupabase(): Promise<RsvpStore | null> {
  const rest = supabaseRest();
  if (!rest) return null;
  try {
    const response = await fetch(
      `${rest.url}/rest/v1/ride_digest_store?id=eq.${SUPABASE_ROW}&select=payload`,
      {
        headers: {
          apikey: rest.key,
          Authorization: `Bearer ${rest.key}`,
        },
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as { payload?: unknown }[];
    if (!rows[0]?.payload) return null;
    return normalizeStore(rows[0].payload);
  } catch {
    return null;
  }
}

async function toSupabase(store: RsvpStore) {
  const rest = supabaseRest();
  if (!rest) return;
  await fetch(`${rest.url}/rest/v1/ride_digest_store`, {
    method: "POST",
    headers: {
      apikey: rest.key,
      Authorization: `Bearer ${rest.key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ id: SUPABASE_ROW, payload: store }),
  });
}

async function fromFile(): Promise<RsvpStore | null> {
  try {
    const raw = await readFile(FILE, "utf8");
    return normalizeStore(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function toFile(store: RsvpStore) {
  try {
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(store, null, 2));
  } catch {
    // Vercel and similar hosts are read-only besides /tmp.
  }
}

const RSVP_BLOB = "jeric/rsvps.json";
const RSVP_CONFLICT = "rsvp-conflict";

type RsvpSnapshot = { store: RsvpStore; etag: string | null; missing: boolean };

function blobMissing(error: unknown) {
  if (error instanceof BlobNotFoundError) return true;
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return message.includes("not found") || message.includes("404");
}

export async function loadRsvpStore(): Promise<RsvpStore> {
  const shared = await readDurableJson("rsvps");
  if (shared.configured && !shared.ok) {
    throw new Error("Could not read RSVPs.");
  }
  if (shared.configured && shared.ok && shared.value) {
    const store = normalizeStore(shared.value);
    memory().store = store;
    return store;
  }
  if (shared.configured && shared.ok) {
    const empty = { rsvps: [] as RsvpRecord[] };
    memory().store = empty;
    return empty;
  }
  const cached = memory().store;
  if (cached) return cached;
  const store = (await fromKv()) ?? (await fromSupabase()) ?? (await fromFile()) ?? { ...EMPTY, rsvps: [] };
  memory().store = store;
  return store;
}

async function readRsvpSnapshot(): Promise<RsvpSnapshot> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return { store: await loadRsvpStore(), etag: null, missing: false };
  }
  try {
    const result = await get(RSVP_BLOB, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return { store: { rsvps: [] }, etag: null, missing: true };
    }
    const text = await new Response(result.stream).text();
    const store = text ? normalizeStore(JSON.parse(text)) : { rsvps: [] };
    memory().store = store;
    return { store, etag: result.blob.etag, missing: false };
  } catch (error) {
    if (blobMissing(error)) return { store: { rsvps: [] }, etag: null, missing: true };
    throw new Error("Could not read RSVPs.");
  }
}

async function writeRsvpSnapshot(store: RsvpStore, snapshot: RsvpSnapshot) {
  memory().store = store;
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    await saveRsvpStore(store);
    return;
  }
  try {
    await put(RSVP_BLOB, JSON.stringify(store), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: !snapshot.missing,
      contentType: "application/json",
      cacheControlMaxAge: 60,
      ...(snapshot.etag ? { ifMatch: snapshot.etag } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (
      error instanceof BlobPreconditionFailedError ||
      message.includes("precondition") ||
      message.includes("if-match") ||
      message.includes("etag")
    ) {
      throw new Error(RSVP_CONFLICT);
    }
    if (snapshot.missing && (message.includes("exist") || message.includes("overwrite"))) {
      throw new Error(RSVP_CONFLICT);
    }
    throw new Error("Could not save RSVPs.");
  }
  await Promise.all([toKv(store), toSupabase(store), toFile(store)]);
}

function keepsOtherRsvps(before: RsvpRecord[], after: RsvpRecord[], skip: (item: RsvpRecord) => boolean) {
  return before.every((item) => {
    if (skip(item)) return true;
    const key = rsvpKey(item);
    return after.some((saved) => saved.id === item.id || rsvpKey(saved) === key);
  });
}

async function commitRsvpChange(change: (store: RsvpStore) => RsvpStore | null) {
  let last: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const snapshot = await readRsvpSnapshot();
    const next = change(snapshot.store);
    if (!next) return snapshot.store;
    try {
      await writeRsvpSnapshot(next, snapshot);
      return next;
    } catch (error) {
      last = error;
      if (error instanceof Error && error.message === RSVP_CONFLICT) continue;
      throw error;
    }
  }
  throw last instanceof Error ? last : new Error("Could not save RSVPs.");
}

async function saveRsvpStore(store: RsvpStore) {
  memory().store = store;
  const wrote = await writeDurableJson("rsvps", store);
  await Promise.all([toKv(store), toSupabase(store), toFile(store)]);
  if (wrote === false) throw new Error("Could not save RSVPs.");
}

export async function upsertRsvp(input: Partial<RsvpRecord>) {
  const nextRsvp = normalizeRsvp({
    ...input,
    id: input.id?.trim() || `rsvp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    submittedAt: input.submittedAt || new Date().toISOString(),
  });
  if (!nextRsvp) return loadRsvpStore();

  return commitRsvpChange((store) => {
    const key = rsvpKey(nextRsvp);
    const rsvps = [nextRsvp, ...store.rsvps.filter((item) => rsvpKey(item) !== key && item.id !== nextRsvp.id)].slice(
      0,
      MAX_RSVPS,
    );
    if (!keepsOtherRsvps(store.rsvps, rsvps, (item) => rsvpKey(item) === key || item.id === nextRsvp.id)) {
      throw new Error("Could not save RSVPs.");
    }
    return { rsvps };
  });
}

export async function updateRsvpContact(input: { email?: string; name?: string; nextEmail: string }) {
  const oldEmail = String(input.email ?? "").trim().toLowerCase();
  const name = String(input.name ?? "").trim().toLowerCase();
  const nextEmail = String(input.nextEmail ?? "").trim().toLowerCase();
  return commitRsvpChange((store) => {
    let changed = false;
    const rsvps = store.rsvps.map((rsvp) => {
      const sameEmail = Boolean(oldEmail) && rsvp.email === oldEmail;
      const sameName = Boolean(name) && rsvp.name.trim().toLowerCase() === name;
      if ((!sameEmail && !sameName) || rsvp.email === nextEmail) return rsvp;
      changed = true;
      return { ...rsvp, email: nextEmail };
    });
    if (!changed) return null;
    if (!keepsOtherRsvps(store.rsvps, rsvps, () => false)) throw new Error("Could not save RSVPs.");
    return { rsvps };
  });
}

export async function removeRsvp(id: string) {
  return commitRsvpChange((store) => {
    const rsvps = store.rsvps.filter((item) => item.id !== id);
    if (!keepsOtherRsvps(store.rsvps, rsvps, (item) => item.id === id)) throw new Error("Could not save RSVPs.");
    return { rsvps };
  });
}

export async function resetRsvpStore() {
  const next: RsvpStore = { rsvps: [] };
  memory().store = next;
  await saveRsvpStore(next);
  return next;
}
