import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verify, SESSION_COOKIE } from "@/lib/auth";
import { replay } from "@/lib/dstrs";

export async function POST(req: Request) {
  const jar = await cookies();
  if (!verify(jar.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { scenarioId } = (await req.json().catch(() => ({}))) as { scenarioId?: string };
  const result = await replay(scenarioId ?? "flood-riverside");
  return NextResponse.json(result);
}
