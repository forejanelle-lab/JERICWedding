import { readDurableJson, writeDurableJson } from "@/lib/durable/json";
import type {
  Announcement,
  ChatMessage,
  Guest,
  GuestbookNote,
  Ride,
  SeatAsk,
  Song,
} from "@/lib/hub/types";

export type BoardDoc = {
  guests: Guest[];
  rides: Ride[];
  seatAsks: SeatAsk[];
  messages: ChatMessage[];
  guestbook: GuestbookNote[];
  songs: Song[];
  announcements: Announcement[];
  removed: string[];
};

const EMPTY: BoardDoc = {
  guests: [],
  rides: [],
  seatAsks: [],
  messages: [],
  guestbook: [],
  songs: [],
  announcements: [],
  removed: [],
};

type GlobalBoard = { store?: BoardDoc | null };

function memory() {
  const global = globalThis as typeof globalThis & { __jericBoard?: GlobalBoard };
  if (!global.__jericBoard) global.__jericBoard = {};
  return global.__jericBoard;
}

function asList<T extends { id: string }>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is T =>
      Boolean(item) && typeof item === "object" && typeof (item as { id?: unknown }).id === "string" && Boolean((item as { id: string }).id),
  );
}

export function normalizeBoard(raw: unknown): BoardDoc {
  const value = (raw ?? {}) as Partial<BoardDoc>;
  return {
    guests: asList<Guest>(value.guests),
    rides: asList<Ride>(value.rides),
    seatAsks: asList<SeatAsk>(value.seatAsks),
    messages: asList<ChatMessage>(value.messages),
    guestbook: asList<GuestbookNote>(value.guestbook),
    songs: asList<Song>(value.songs),
    announcements: asList<Announcement>(value.announcements),
    removed: Array.isArray(value.removed) ? value.removed.map(String).filter(Boolean) : [],
  };
}

function mergeLists<T extends { id: string }>(current: T[], incoming: T[], removed: Set<string>) {
  const map = new Map(current.filter((item) => !removed.has(item.id)).map((item) => [item.id, item]));
  for (const item of incoming) {
    if (!removed.has(item.id)) map.set(item.id, item);
  }
  return [...map.values()];
}

export function mergeBoard(current: BoardDoc, incoming: BoardDoc): BoardDoc {
  const removed = [...new Set([...current.removed, ...incoming.removed])];
  const gone = new Set(removed);
  return {
    guests: mergeLists(current.guests, incoming.guests, gone),
    rides: mergeLists(current.rides, incoming.rides, gone),
    seatAsks: mergeLists(current.seatAsks, incoming.seatAsks, gone),
    messages: mergeLists(current.messages, incoming.messages, gone),
    guestbook: mergeLists(current.guestbook, incoming.guestbook, gone),
    songs: mergeLists(current.songs, incoming.songs, gone),
    announcements: mergeLists(current.announcements, incoming.announcements, gone),
    removed,
  };
}

export async function loadBoard(): Promise<BoardDoc | null> {
  const shared = await readDurableJson("board");
  if (shared.configured && shared.ok && shared.value) {
    const store = normalizeBoard(shared.value);
    memory().store = store;
    return store;
  }
  const cached = memory().store;
  if (shared.configured && !shared.ok && cached) return cached;
  return cached ?? null;
}

export async function saveBoard(incoming: BoardDoc) {
  const current = (await loadBoard()) ?? EMPTY;
  const next = mergeBoard(current, normalizeBoard(incoming));
  memory().store = next;
  const wrote = await writeDurableJson("board", next);
  if (wrote === false) throw new Error("Could not save shared updates.");
  return next;
}

export async function resetBoard() {
  const current = (await loadBoard()) ?? EMPTY;
  const removed = [
    ...current.removed,
    ...current.guests.map((item) => item.id),
    ...current.rides.map((item) => item.id),
    ...current.seatAsks.map((item) => item.id),
    ...current.messages.map((item) => item.id),
    ...current.guestbook.map((item) => item.id),
    ...current.songs.map((item) => item.id),
    ...current.announcements.map((item) => item.id),
  ];
  const next = normalizeBoard({ ...EMPTY, removed });
  memory().store = next;
  const wrote = await writeDurableJson("board", next);
  if (wrote === false) throw new Error("Could not clear shared updates.");
  return next;
}
