"use server";

import { hasAdminCookie } from "@/lib/gate/auth";
import { sendWeeklyRideDigest } from "@/lib/rides/send";

export async function sendRideDigestNow() {
  if (!(await hasAdminCookie())) return { error: "admin" as const };
  try {
    const result = await sendWeeklyRideDigest();
    return { error: null, result };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "send-failed" };
  }
}
