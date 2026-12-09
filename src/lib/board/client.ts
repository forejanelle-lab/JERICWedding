import type { BoardDoc } from "@/lib/board/store";

export async function fetchSharedBoard(): Promise<BoardDoc | null> {
  try {
    const response = await fetch("/api/board", { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { board?: BoardDoc | null };
    return data.board ?? null;
  } catch {
    return null;
  }
}

export async function syncSharedBoard(board: BoardDoc) {
  try {
    await fetch("/api/board", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(board),
    });
  } catch {
    // Keep the change on this device and try again on the next edit.
  }
}
