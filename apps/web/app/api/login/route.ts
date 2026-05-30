import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkPassword, newSessionValue, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password || !checkPassword(password)) {
    return NextResponse.json({ error: "invalid" }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, newSessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return NextResponse.json({ ok: true });
}
