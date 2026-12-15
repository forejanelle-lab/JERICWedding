const BREVO_API = "https://api.brevo.com/v3";
const RSVP_LIST_NAME = "Website RSVPs";
const YES_CAMPAIGN = "RSVP Yes Confirmation";
const NO_CAMPAIGN = "RSVP No Confirmation";
const SENDER_FALLBACK = { name: "JERIC Wedding", email: "janellefore98@gmail.com" };
export const RSVP_NOTIFY_EMAIL = "emperorpenguin0522@gmail.com";

export type RsvpBrevoInput = {
  attending: boolean;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
};

type CampaignSummary = {
  id: number;
  name: string;
  subject?: string;
  htmlContent?: string;
  previewText?: string;
  sender?: { email?: string; name?: string };
  replyTo?: string;
};

let listIdCache: number | null | undefined;
let campaignCache: { at: number; campaigns: CampaignSummary[] } | null = null;

function apiKey() {
  return process.env.BREVO_API_KEY?.trim() ?? "";
}

function splitName(fullName?: string, firstName?: string, lastName?: string) {
  const first = firstName?.trim() ?? "";
  const last = lastName?.trim() ?? "";
  if (first || last) return { firstName: first, lastName: last };
  const parts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function substituteContactFields(html: string, fields: { FIRSTNAME: string; LASTNAME: string; EMAIL: string }) {
  return html.replace(/\{\{\s*contact\.(FIRSTNAME|LASTNAME|EMAIL)\s*\}\}/gi, (_, key: string) => {
    const value = fields[key.toUpperCase() as keyof typeof fields];
    return value ?? "";
  });
}

function mailError(text: string, fallback: string) {
  if (/unrecognised IP|unrecognized IP|authorised_ips|authorized_ips/i.test(text)) {
    return "Brevo is blocking the site because its address changes. In Brevo, open Security, then Authorized IPs, and deactivate blocking for API keys.";
  }
  return text || fallback;
}

async function brevoFetch(path: string, init?: RequestInit) {
  const key = apiKey();
  const response = await fetch(`${BREVO_API}${path}`, {
    ...init,
    headers: {
      "api-key": key,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      json = { raw: text };
    }
  }
  return { ok: response.ok || response.status === 204, status: response.status, json, text };
}

async function resolveRsvpListId(): Promise<number | null> {
  const fromEnv = Number.parseInt(process.env.BREVO_RSVP_LIST_ID?.trim() ?? "", 10);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  if (listIdCache !== undefined) return listIdCache;

  const { ok, json } = await brevoFetch("/contacts/lists?limit=50&offset=0");
  if (!ok) {
    listIdCache = null;
    return null;
  }
  const lists = (json as { lists?: { id: number; name: string }[] }).lists ?? [];
  const match = lists.find((list) => list.name === RSVP_LIST_NAME);
  listIdCache = match?.id ?? null;
  return listIdCache;
}

async function resolveCampaign(name: string): Promise<CampaignSummary | null> {
  const now = Date.now();
  if (!campaignCache || now - campaignCache.at > 5 * 60 * 1000) {
    const { ok, json } = await brevoFetch("/emailCampaigns?limit=50");
    if (!ok) return null;
    campaignCache = {
      at: now,
      campaigns: ((json as { campaigns?: CampaignSummary[] }).campaigns ?? []).map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        subject: campaign.subject,
        htmlContent: campaign.htmlContent,
        previewText: campaign.previewText,
        sender: campaign.sender,
        replyTo: campaign.replyTo,
      })),
    };
  }
  return campaignCache.campaigns.find((campaign) => campaign.name === name) ?? null;
}

async function upsertRsvpContact(input: RsvpBrevoInput & { firstName: string; lastName: string; email: string }) {
  const attending = input.attending;
  const rsvpValue = attending ? "Yes" : "No";
  const listId = await resolveRsvpListId();
  const attributes: Record<string, unknown> = {
    RSVP: [rsvpValue],
  };
  if (input.firstName) attributes.FIRSTNAME = input.firstName;
  if (input.lastName) attributes.LASTNAME = input.lastName;

  const payload: Record<string, unknown> = {
    email: input.email,
    updateEnabled: true,
    attributes,
    tags: [`RSVP ${rsvpValue}`],
  };
  if (listId) payload.listIds = [listId];

  const created = await brevoFetch("/contacts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (created.ok) return { synced: true as const };

  const updated = await brevoFetch(`/contacts/${encodeURIComponent(input.email)}`, {
    method: "PUT",
    body: JSON.stringify({
      attributes,
      ...(listId ? { listIds: [listId] } : {}),
    }),
  });
  if (updated.ok) return { synced: true as const };

  return {
    synced: false as const,
    error: mailError(created.text || updated.text, "Brevo contact sync failed"),
  };
}

function fallbackConfirmation(input: { attending: boolean; firstName: string }) {
  const hello = input.firstName ? `Hi ${escapeHtml(input.firstName)},` : "Hi,";
  const line = input.attending
    ? "We have you down as coming. We cannot wait to celebrate with you in Italy."
    : "We have you down as unable to attend. Thank you for letting us know.";
  return {
    subject: input.attending ? "You're on the list · Janelle & Eric" : "We received your RSVP · Janelle & Eric",
    htmlContent: `<!doctype html>
<html><body style="margin:0;background:#F9F7F2;font-family:Georgia,serif">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;color:#242424">
    <p style="letter-spacing:0.2em;text-transform:uppercase;font-size:11px;color:#77736C;font-family:Helvetica,Arial,sans-serif">Janelle &amp; Eric</p>
    <p style="font-size:16px;line-height:1.5;margin:16px 0 12px">${hello}</p>
    <p style="font-size:16px;line-height:1.5;margin:0">${line}</p>
  </div>
</body></html>`,
  };
}

async function sendRsvpConfirmation(input: RsvpBrevoInput & { firstName: string; lastName: string; email: string }) {
  const campaign = await resolveCampaign(input.attending ? YES_CAMPAIGN : NO_CAMPAIGN);
  const fallback = !campaign?.htmlContent || !campaign.subject ? fallbackConfirmation(input) : null;
  const htmlContent = fallback
    ? fallback.htmlContent
    : substituteContactFields(campaign?.htmlContent ?? "", {
        FIRSTNAME: input.firstName,
        LASTNAME: input.lastName,
        EMAIL: input.email,
      });
  const senderEmail = campaign?.sender?.email?.trim() || SENDER_FALLBACK.email;
  const senderName = campaign?.sender?.name?.trim() || SENDER_FALLBACK.name;
  const displayName = [input.firstName, input.lastName].filter(Boolean).join(" ");

  const sent = await brevoFetch("/smtp/email", {
    method: "POST",
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: input.email, ...(displayName ? { name: displayName } : {}) }],
      subject: fallback?.subject || campaign?.subject,
      htmlContent,
      ...(campaign?.replyTo ? { replyTo: { email: campaign.replyTo } } : {}),
      tags: [input.attending ? "rsvp-yes-confirmation" : "rsvp-no-confirmation"],
    }),
  });

  if (sent.ok) return { sent: true as const };
  return { sent: false as const, error: mailError(sent.text, "Brevo confirmation email failed") };
}

export async function sendBrevoHtmlEmail(input: { to: string; subject: string; htmlContent: string; tag: string }) {
  if (!apiKey()) {
    return { sent: false as const, error: "BREVO_API_KEY is not configured" };
  }
  const sent = await brevoFetch("/smtp/email", {
    method: "POST",
    body: JSON.stringify({
      sender: SENDER_FALLBACK,
      to: [{ email: input.to }],
      subject: input.subject,
      htmlContent: input.htmlContent,
      tags: [input.tag],
    }),
  });
  if (sent.ok) return { sent: true as const };
  return { sent: false as const, error: mailError(sent.text, "Brevo email failed") };
}

export async function sendAdminHtmlEmail(input: { subject: string; htmlContent: string; tag: string }) {
  return sendBrevoHtmlEmail({
    to: RSVP_NOTIFY_EMAIL,
    subject: input.subject,
    htmlContent: input.htmlContent,
    tag: input.tag,
  });
}

async function sendRsvpNotify(input: {
  displayName: string;
  attending: boolean;
  email: string;
}) {
  const answer = input.attending ? "Yes" : "No";
  const name = input.displayName.trim() || "Guest";
  const htmlContent = `<!doctype html>
<html><body style="margin:0;background:#F9F7F2;font-family:Georgia,serif">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;color:#242424">
    <p style="font-size:16px;line-height:1.5;margin:0 0 12px"><strong>${escapeHtml(name)}</strong> RSVP'd ${answer}.</p>
    ${input.email ? `<p style="font-size:15px;line-height:1.5;margin:0;color:#77736C">${escapeHtml(input.email)}</p>` : ""}
  </div>
</body></html>`;

  const sent = await brevoFetch("/smtp/email", {
    method: "POST",
    body: JSON.stringify({
      sender: SENDER_FALLBACK,
      to: [{ email: RSVP_NOTIFY_EMAIL }],
      subject: `${name} RSVP'd`,
      htmlContent,
      tags: ["rsvp-notify"],
    }),
  });

  if (sent.ok) return { sent: true as const };
  return { sent: false as const, error: mailError(sent.text, "Brevo RSVP notify email failed") };
}

export async function syncRsvpToBrevo(input: RsvpBrevoInput) {
  try {
  if (!apiKey()) {
    return { synced: false, sent: false, notified: false, error: "BREVO_API_KEY is not configured" };
  }

  const email = String(input.email ?? "").trim().toLowerCase();
  const { firstName, lastName } = splitName(input.fullName, input.firstName, input.lastName);
  const displayName = [firstName, lastName].filter(Boolean).join(" ") || input.fullName?.trim() || "Guest";

  const notify = await sendRsvpNotify({
    displayName,
    attending: input.attending,
    email,
  });

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      synced: false,
      sent: false,
      notified: notify.sent,
      error: notify.error || "A valid email is required.",
    };
  }

  const contact = await upsertRsvpContact({ ...input, email, firstName, lastName });
  if (!contact.synced) {
    return {
      synced: false,
      sent: false,
      notified: notify.sent,
      error: [contact.error, notify.error].filter(Boolean).join(" "),
    };
  }

  const mail = await sendRsvpConfirmation({ ...input, email, firstName, lastName });
  const error = [mail.error, notify.error].filter(Boolean).join(" ") || undefined;
  return {
    synced: true,
    sent: mail.sent,
    notified: notify.sent,
    error,
  };
  } catch (error) {
    return {
      synced: false,
      sent: false,
      notified: false,
      error: error instanceof Error ? error.message : "RSVP email could not be sent.",
    };
  }
}
