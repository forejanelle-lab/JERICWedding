import { NextResponse } from "next/server";
import { loadBoard, resetBoard, saveBoard, type BoardDoc } from "@/lib/board/store";
import { getGateSession, hasAdminCookie } from "@/lib/gate/auth";

export async function GET() {
  const board = await loadBoard();
  return NextResponse.json({ board });
}

export async function POST(request: Request) {
  const session = await getGateSession();
  const admin = await hasAdminCookie();
  if (!session && !admin) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as BoardDoc | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  try {
    const board = await saveBoard(body);
    return NextResponse.json({ ok: true, board });
  } catch {
    return NextResponse.json({ error: "save-failed" }, { status: 503 });
  }
}

export async function DELETE() {
  if (!(await hasAdminCookie())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    await resetBoard();
  } catch {
    return NextResponse.json({ error: "save-failed" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
