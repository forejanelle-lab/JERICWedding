import { NextResponse } from "next/server";
import { isCoupleAdmin } from "@/lib/hub/content";
import { getGateSession, hasAdminCookie } from "@/lib/gate/auth";
import { personIsSiteEditor } from "@/lib/editors/store";
import { applySiteContent, loadSiteContent, resetSiteContent } from "@/lib/site-content/store";
import type { SiteContent } from "@/lib/site-content/types";

export const dynamic = "force-dynamic";

async function canPublishSite() {
  if (await hasAdminCookie()) return true;
  const session = await getGateSession();
  if (!session) return false;
  if (isCoupleAdmin(session.firstName, session.email, session.lastName)) return true;
  return personIsSiteEditor({
    email: session.email,
    firstName: session.firstName,
    lastName: session.lastName,
  });
}

export async function GET() {
  const content = await loadSiteContent();
  return NextResponse.json(content);
}

export async function POST(request: Request) {
  if (!(await canPublishSite())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = (await request.json()) as Partial<SiteContent>;
  const saved = await applySiteContent(body);
  if (!saved) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  if (!(await hasAdminCookie())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  await resetSiteContent();
  return NextResponse.json({ ok: true });
}
