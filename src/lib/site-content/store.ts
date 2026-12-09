import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { readDurableJson, writeDurableJson } from "@/lib/durable/json";
import { normalizePhotoFolders } from "@/lib/hub/albums";
import { OUR_STORY_COPY } from "@/lib/hub/content";
import type { AccessTag, PhotoQuestion, PredictionQuestion, QuizQuestion } from "@/lib/hub/types";
import type { SiteContent } from "@/lib/site-content/types";

const FILE = path.join(process.cwd(), ".data", "site-content.json");
const KV_KEY = "jeric-site-content";
const SUPABASE_ROW = "site-content";
const DEFAULT_HERO = "/images/casale-bosco.jpg";
const STORY_SAVED_AT = Date.parse("2026-12-08T00:00:00Z");

type SourceRead =
  | { configured: false }
  | { configured: true; ok: true; store: SiteContent | null }
  | { configured: true; ok: false };

const EMPTY: SiteContent = {
  siteCopy: {},
  siteImages: {},
  siteHidden: [],
  hiddenPages: [],
  heroImage: DEFAULT_HERO,
  photoFolders: normalizePhotoFolders(undefined),
};

type GlobalContent = { store?: SiteContent };

function memory() {
  const global = globalThis as typeof globalThis & { __jericSiteContent?: GlobalContent };
  if (!global.__jericSiteContent) global.__jericSiteContent = {};
  return global.__jericSiteContent;
}

function asRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[0] === "string" && typeof entry[1] === "string" && Boolean(entry[1]),
    ),
  );
}

function asQuestionList<T>(value: unknown): T[] | undefined {
  return Array.isArray(value) && value.length ? (value as T[]) : undefined;
}

function asGameQuestions(value: unknown): Record<string, QuizQuestion[]> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>).flatMap(([key, questions]) => {
    const list = asQuestionList<QuizQuestion>(questions);
    return list ? [[key, list] as const] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function asTagMap(value: unknown): Record<string, string[]> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>).flatMap(([key, tags]) => {
    if (!Array.isArray(tags)) return [];
    return [[key, tags.map(String)] as const];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function asAccessTags(value: unknown): AccessTag[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tags = value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const id = String((item as AccessTag).id ?? "").trim();
    const label = String((item as AccessTag).label ?? "").trim();
    return id && label ? [{ id, label }] : [];
  });
  return tags.length ? tags : undefined;
}

function asTimes(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).flatMap(([key, time]) => {
      const stamp = Number(time);
      return Number.isFinite(stamp) ? [[key, stamp] as const] : [];
    }),
  );
}

export function mergeSiteImages(
  current: SiteContent,
  incomingImages: Record<string, string> | undefined,
  incomingTimes: Record<string, number> | undefined,
) {
  const siteImages = { ...current.siteImages };
  const siteImageUpdatedAt = { ...(current.siteImageUpdatedAt ?? {}) };
  for (const [id, src] of Object.entries(incomingImages ?? {})) {
    if (!src) continue;
    const at = Number(incomingTimes?.[id] ?? 0);
    const prevAt = Number(siteImageUpdatedAt[id] ?? 0);
    if (!siteImages[id] || at >= prevAt) {
      siteImages[id] = src;
      if (at) siteImageUpdatedAt[id] = at;
    }
  }
  return { siteImages, siteImageUpdatedAt };
}

function normalizeStore(raw: unknown): SiteContent {
  const value = (raw ?? {}) as Partial<SiteContent>;
  return {
    siteCopy: asRecord(value.siteCopy),
    siteCopyUpdatedAt: asTimes(value.siteCopyUpdatedAt),
    siteImages: asRecord(value.siteImages),
    siteImageUpdatedAt: asTimes(value.siteImageUpdatedAt),
    siteHidden: Array.isArray(value.siteHidden) ? value.siteHidden.map(String) : [],
    hiddenPages: Array.isArray(value.hiddenPages) ? value.hiddenPages.map(String) : [],
    heroImage: typeof value.heroImage === "string" && value.heroImage ? value.heroImage : DEFAULT_HERO,
    photoFolders: normalizePhotoFolders(value.photoFolders),
    gameQuestions: asGameQuestions(value.gameQuestions),
    photoQuestions: asQuestionList<PhotoQuestion>(value.photoQuestions),
    predictionQuestions: asQuestionList<PredictionQuestion>(value.predictionQuestions),
    eventAccess: asTagMap(value.eventAccess),
    pageAccess: asTagMap(value.pageAccess),
    accessTags: asAccessTags(value.accessTags),
    revision: Number.isFinite(Number(value.revision)) ? Number(value.revision) : 0,
  };
}

export function mergeSiteCopy(
  current: SiteContent,
  incomingCopy: Record<string, string> | undefined,
  incomingTimes: Record<string, number> | undefined,
) {
  const siteCopy = { ...current.siteCopy };
  const siteCopyUpdatedAt = { ...(current.siteCopyUpdatedAt ?? {}) };
  for (const [id, value] of Object.entries(incomingCopy ?? {})) {
    if (typeof value !== "string" || !value.trim()) continue;
    const at = Number(incomingTimes?.[id] ?? 0);
    const prevAt = Number(siteCopyUpdatedAt[id] ?? 0);
    if (!siteCopy[id] || at > prevAt) {
      siteCopy[id] = value;
      if (at) siteCopyUpdatedAt[id] = at;
    }
  }
  return { siteCopy, siteCopyUpdatedAt };
}

function mergeContent(current: SiteContent, incoming: SiteContent) {
  const copy = mergeSiteCopy(current, incoming.siteCopy, incoming.siteCopyUpdatedAt);
  const images = mergeSiteImages(current, incoming.siteImages, incoming.siteImageUpdatedAt);
  const newer = (incoming.revision ?? 0) >= (current.revision ?? 0) ? incoming : current;
  return normalizeStore({
    ...newer,
    siteCopy: copy.siteCopy,
    siteCopyUpdatedAt: copy.siteCopyUpdatedAt,
    siteImages: images.siteImages,
    siteImageUpdatedAt: images.siteImageUpdatedAt,
    revision: Math.max(current.revision ?? 0, incoming.revision ?? 0),
  });
}

function ensureStoryCopy(store: SiteContent) {
  let siteCopy = store.siteCopy;
  let siteCopyUpdatedAt = store.siteCopyUpdatedAt ?? {};
  let changed = false;
  for (const [id, value] of Object.entries(OUR_STORY_COPY)) {
    if (siteCopy[id]) continue;
    if (!changed) {
      siteCopy = { ...siteCopy };
      siteCopyUpdatedAt = { ...siteCopyUpdatedAt };
    }
    siteCopy[id] = value;
    siteCopyUpdatedAt[id] = siteCopyUpdatedAt[id] || STORY_SAVED_AT;
    changed = true;
  }
  if (!changed) return store;
  return { ...store, siteCopy, siteCopyUpdatedAt };
}

async function readKv(): Promise<SourceRead> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return { configured: false };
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
    if (!response.ok) return { configured: true, ok: false };
    const payload = (await response.json()) as { result?: string | null };
    if (!payload.result) return { configured: true, ok: true, store: null };
    return { configured: true, ok: true, store: normalizeStore(JSON.parse(payload.result)) };
  } catch {
    return { configured: true, ok: false };
  }
}

async function toKv(store: SiteContent): Promise<boolean | null> {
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
      body: JSON.stringify(["SET", KV_KEY, JSON.stringify(store)]),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function supabaseRest() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

async function readSupabase(): Promise<SourceRead> {
  const rest = supabaseRest();
  if (!rest) return { configured: false };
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
    if (!response.ok) return { configured: true, ok: false };
    const rows = (await response.json()) as { payload?: unknown }[];
    if (!rows[0]?.payload) return { configured: true, ok: true, store: null };
    return { configured: true, ok: true, store: normalizeStore(rows[0].payload) };
  } catch {
    return { configured: true, ok: false };
  }
}

async function toSupabase(store: SiteContent): Promise<boolean | null> {
  const rest = supabaseRest();
  if (!rest) return null;
  try {
    const response = await fetch(`${rest.url}/rest/v1/ride_digest_store`, {
      method: "POST",
      headers: {
        apikey: rest.key,
        Authorization: `Bearer ${rest.key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ id: SUPABASE_ROW, payload: store }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function readFileSource(): Promise<SourceRead> {
  try {
    const raw = await readFile(FILE, "utf8");
    return { configured: true, ok: true, store: normalizeStore(JSON.parse(raw)) };
  } catch {
    return { configured: true, ok: true, store: null };
  }
}

async function toFile(store: SiteContent): Promise<boolean> {
  try {
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

async function readBlobSource(): Promise<SourceRead> {
  const read = await readDurableJson("site-content");
  if (!read.configured) return { configured: false };
  if (!read.ok) return { configured: true, ok: false };
  if (!read.value) return { configured: true, ok: true, store: null };
  return { configured: true, ok: true, store: normalizeStore(read.value) };
}

async function toBlob(store: SiteContent): Promise<boolean | null> {
  return writeDurableJson("site-content", store);
}

async function readSources() {
  return Promise.all([readBlobSource(), readKv(), readSupabase(), readFileSource()]);
}

function combineSources(reads: SourceRead[], includeMemory: boolean) {
  let current = includeMemory && memory().store ? normalizeStore(memory().store) : normalizeStore({});
  for (const read of reads) {
    if (read.configured && read.ok && read.store) current = mergeContent(current, read.store);
  }
  return current;
}

export async function loadSiteContent(): Promise<SiteContent> {
  const reads = await readSources();
  const failed = reads.some((read) => read.configured && !read.ok);
  const seeded = ensureStoryCopy(combineSources(reads, !failed));
  if (!failed) memory().store = seeded;
  return seeded;
}

async function saveSiteContent(store: SiteContent): Promise<boolean> {
  memory().store = store;
  const [blob, kv, supabase, file] = await Promise.all([toBlob(store), toKv(store), toSupabase(store), toFile(store)]);
  const durable = [blob, kv, supabase].filter((result): result is boolean => result !== null);
  if (durable.length) return durable.some(Boolean) || file;
  return file;
}

function withPatch(current: SiteContent, patch: Partial<SiteContent>) {
  const copy = mergeSiteCopy(current, patch.siteCopy, patch.siteCopyUpdatedAt);
  const images = mergeSiteImages(current, patch.siteImages, patch.siteImageUpdatedAt);
  return ensureStoryCopy(
    normalizeStore({
      ...current,
      siteCopy: copy.siteCopy,
      siteCopyUpdatedAt: copy.siteCopyUpdatedAt,
      siteImages: images.siteImages,
      siteImageUpdatedAt: images.siteImageUpdatedAt,
      siteHidden: Array.isArray(patch.siteHidden) ? patch.siteHidden : current.siteHidden,
      hiddenPages: Array.isArray(patch.hiddenPages) ? patch.hiddenPages : current.hiddenPages,
      heroImage: typeof patch.heroImage === "string" && patch.heroImage ? patch.heroImage : current.heroImage,
      photoFolders: Array.isArray(patch.photoFolders) ? patch.photoFolders : current.photoFolders,
      gameQuestions: patch.gameQuestions ?? current.gameQuestions,
      photoQuestions: patch.photoQuestions ?? current.photoQuestions,
      predictionQuestions: patch.predictionQuestions ?? current.predictionQuestions,
      eventAccess: patch.eventAccess ?? current.eventAccess,
      pageAccess: patch.pageAccess ?? current.pageAccess,
      accessTags: patch.accessTags ?? current.accessTags,
      revision: (current.revision ?? 0) + 1,
    }),
  );
}

function copyStuck(next: SiteContent, persisted: SiteContent) {
  return Object.entries(next.siteCopy).some(([id, value]) => {
    if (persisted.siteCopy[id] === value) return false;
    const writtenAt = Number(next.siteCopyUpdatedAt?.[id] ?? 0);
    const keptAt = Number(persisted.siteCopyUpdatedAt?.[id] ?? 0);
    return keptAt < writtenAt || !persisted.siteCopy[id];
  });
}

export async function applySiteContent(patch: Partial<SiteContent>): Promise<SiteContent | null> {
  let savedDoc: SiteContent | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const reads = await readSources();
    if (reads.some((read) => read.configured && !read.ok)) return null;
    const next = withPatch(combineSources(reads, true), patch);
    if (!(await saveSiteContent(next))) return null;
    savedDoc = next;
    const verifiedReads = await readSources();
    if (verifiedReads.some((read) => read.configured && !read.ok)) return next;
    if (!copyStuck(next, combineSources(verifiedReads, false))) return next;
  }
  return savedDoc;
}

export async function replaceSiteContent(content: SiteContent) {
  return applySiteContent(content);
}

export async function resetSiteContent() {
  return loadSiteContent();
}
