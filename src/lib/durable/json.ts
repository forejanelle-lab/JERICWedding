import { BlobNotFoundError, get, put } from "@vercel/blob";

export type DurableRead =
  | { configured: false }
  | { configured: true; ok: true; value: unknown | null }
  | { configured: true; ok: false };

function pathname(name: string) {
  return `jeric/${name}.json`;
}

export function durableConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function readDurableJson(name: string): Promise<DurableRead> {
  if (!durableConfigured()) return { configured: false };
  try {
    const result = await get(pathname(name), { access: "private", useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return { configured: true, ok: true, value: null };
    }
    const text = await new Response(result.stream).text();
    if (!text) return { configured: true, ok: true, value: null };
    return { configured: true, ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { configured: true, ok: true, value: null };
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("not found") || message.includes("404")) {
      return { configured: true, ok: true, value: null };
    }
    return { configured: true, ok: false };
  }
}

/** null when storage is not configured, false when a configured write failed. */
export async function writeDurableJson(name: string, value: unknown): Promise<boolean | null> {
  if (!durableConfigured()) return null;
  try {
    await put(pathname(name), JSON.stringify(value), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    });
    return true;
  } catch {
    return false;
  }
}
