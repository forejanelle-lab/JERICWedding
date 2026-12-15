import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sendAdminHtmlEmail } from "@/lib/brevo/rsvp";
import { getGateSession } from "@/lib/gate/auth";
import { GATE_COOKIE } from "@/lib/gate/session";
import { DEFAULT_GUEST_TAGS } from "@/lib/hub/access";
import type { InviteRecord } from "@/lib/hub/types";
import { findStoredInvite, loadInviteStore, updateInviteContact } from "@/lib/invites/store";
import { replaceDigestEmail } from "@/lib/rides/store";
import { updateRsvpContact } from "@/lib/rsvp/store";

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function POST(request: Request) {
  const session = await getGateSession();
  if (!session?.firstName) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { email?: string; phone?: string; address?: string };
  const hasEmail = Object.prototype.hasOwnProperty.call(body, "email");
  const hasPhone = Object.prototype.hasOwnProperty.call(body, "phone");
  const hasAddress = Object.prototype.hasOwnProperty.call(body, "address");
  if (!hasEmail && !hasPhone && !hasAddress) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const phone = String(body.phone ?? "").trim();
  const address = String(body.address ?? "").trim();
  if (hasEmail && email && !validEmail(email)) {
    return NextResponse.json({ error: "email" }, { status: 400 });
  }
  if (hasPhone && phone.length > 40) {
    return NextResponse.json({ error: "phone" }, { status: 400 });
  }
  if (hasAddress && address.length > 400) {
    return NextResponse.json({ error: "address" }, { status: 400 });
  }

  const { invites } = await loadInviteStore();
  const existing = findStoredInvite(invites, {
    inviteId: session.inviteId,
    email: session.email,
    firstName: session.firstName,
    lastName: session.lastName,
  });
  const previousEmail = String(existing?.email || session.email || "").trim().toLowerCase();
  const previousPhone = String(existing?.phone ?? "").trim();
  const previousAddress = String(existing?.address ?? "").trim();
  const emailChanged = hasEmail && previousEmail !== email;
  const phoneChanged = hasPhone && previousPhone !== phone;
  const addressChanged = hasAddress && previousAddress !== address;
  const changed = emailChanged || phoneChanged || addressChanged;

  const base: InviteRecord = existing ?? {
    id: session.inviteId || `inv-${Date.now().toString(36)}`,
    firstName: session.firstName,
    lastName: session.lastName,
    email: previousEmail,
    phone: previousPhone,
    location: session.location || "",
    address: previousAddress,
    inItaly: false,
    party: [],
    events: ["welcome", "ceremony", "reception", "brunch"],
    tags: [...DEFAULT_GUEST_TAGS],
    invited: true,
    entered: true,
  };
  const nextInvite: InviteRecord = {
    ...base,
    ...(hasEmail ? { email } : {}),
    ...(hasPhone ? { phone } : {}),
    ...(hasAddress ? { address } : {}),
  };

  try {
    await updateInviteContact(nextInvite);
    if (emailChanged) {
      const name = `${session.firstName} ${session.lastName}`.trim();
      await updateRsvpContact({ email: previousEmail, name, nextEmail: email });
      await replaceDigestEmail(previousEmail, email);
    }
  } catch (error) {
    if (error instanceof Error && error.message === "email-taken") {
      return NextResponse.json({ error: "email-taken" }, { status: 409 });
    }
    return NextResponse.json({ error: "save-failed" }, { status: 503 });
  }

  if (hasEmail) {
    const store = await cookies();
    store.set(GATE_COOKIE, JSON.stringify({ ...session, email }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 90,
    });
  }

  let notified = false;
  if (changed) {
    const name = `${session.firstName} ${session.lastName}`.trim() || "Guest";
    const line = (label: string, value: string) =>
      `<p style="font-size:15px;line-height:1.5;margin:0 0 8px"><strong>${label}:</strong> ${escapeHtml(value || "—")}</p>`;
    const details = [
      emailChanged ? line("Previous email", previousEmail) + line("New email", email) : "",
      phoneChanged ? line("Previous phone", previousPhone) + line("New phone", phone) : "",
      addressChanged ? line("Previous address", previousAddress) + line("New address", address) : "",
    ].join("");
    const addressOnly = addressChanged && !emailChanged && !phoneChanged;
    const result = await sendAdminHtmlEmail({
      subject: addressOnly ? `${name} updated their address` : `${name} updated their contact info`,
      tag: addressOnly ? "address-update" : "contact-update",
      htmlContent: `<!doctype html>
<html><body style="margin:0;background:#F9F7F2;font-family:Georgia,serif">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;color:#242424">
    <p style="font-size:16px;line-height:1.5;margin:0 0 16px"><strong>${escapeHtml(name)}</strong> updated their ${addressOnly ? "address" : "contact info"}.</p>
    ${addressOnly && previousEmail ? line("Email", previousEmail) : ""}
    ${details}
  </div>
</body></html>`,
    });
    notified = result.sent;
    if (!result.sent) console.error("contact update email failed:", result.error);
  }

  return NextResponse.json({
    ok: true,
    email: nextInvite.email,
    phone: nextInvite.phone ?? "",
    address: nextInvite.address ?? "",
    notified,
    changed,
  });
}
