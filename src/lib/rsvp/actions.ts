"use server";

import { hasAdminCookie } from "@/lib/gate/auth";
import { sendWeeklyRsvpList } from "@/lib/rsvp/weekly";

export async function sendRsvpListNow() {
  if (!(await hasAdminCookie())) return { error: "admin" as const };
  try {
    const result = await sendWeeklyRsvpList();
    return { error: result.skipped ? result.error ?? "send-failed" : null, result };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "send-failed" };
  }
}
