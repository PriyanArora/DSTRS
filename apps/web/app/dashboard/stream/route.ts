import { cookies } from "next/headers";
import { verify, SESSION_COOKIE } from "@/lib/auth";
import { apiBase, operatorToken } from "@/lib/dstrs";

export const dynamic = "force-dynamic";

/** Proxy the DSTRS SSE stream to the browser (browser never talks to the API directly). */
export async function GET() {
  const jar = await cookies();
  if (!verify(jar.get(SESSION_COOKIE)?.value)) {
    return new Response("unauthorized", { status: 401 });
  }
  const upstream = await fetch(`${apiBase()}/api/events/live`, {
    headers: { authorization: `Bearer ${operatorToken()}`, accept: "text/event-stream" },
  });
  if (!upstream.ok || !upstream.body) {
    return new Response("upstream unavailable", { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
