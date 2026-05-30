import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verify, SESSION_COOKIE } from "@/lib/auth";
import { exportHandoff } from "@/lib/dstrs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const jar = await cookies();
  if (!verify(jar.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const format = new URL(req.url).searchParams.get("format") ?? "dstrs-json";
  const payload = await exportHandoff(id, format);
  const type = format === "dstrs-json" ? "application/json" : "application/xml";
  return new NextResponse(payload, { headers: { "content-type": type } });
}
