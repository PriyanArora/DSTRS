import type { Context, Next } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { config } from "@dstrs/config";
import { verifySignature, signSession, verifySession } from "@dstrs/core";

export type AppEnv = { Variables: { body: unknown } };

export const SESSION_COOKIE = "dstrs_session";

/**
 * HMAC guard for TerminalPhone service routes. The server also binds to
 * localhost (see index.ts), so this is defense-in-depth: local-only AND signed.
 */
export async function requireServiceHmac(c: Context<AppEnv>, next: Next) {
  const signature = c.req.header("x-dstrs-signature");
  if (!signature) return c.json({ error: "missing signature" }, 401);
  const raw = await c.req.text();
  if (!verifySignature(config.TERMINAL_SERVICE_SECRET, raw, signature)) {
    return c.json({ error: "invalid signature" }, 401);
  }
  try {
    c.set("body", raw ? JSON.parse(raw) : {});
  } catch {
    return c.json({ error: "invalid json" }, 400);
  }
  await next();
}

/**
 * Operator guard for protected routes. Accepts either:
 *  - a valid operator session cookie (direct browser access), or
 *  - a Bearer OPERATOR_API_TOKEN (trusted local BFF / dashboard server).
 */
export async function requireOperator(c: Context<AppEnv>, next: Next) {
  const auth = c.req.header("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    if (
      token.length === config.OPERATOR_API_TOKEN.length &&
      token === config.OPERATOR_API_TOKEN
    ) {
      return next();
    }
  }
  const cookie = getCookie(c, SESSION_COOKIE);
  if (cookie && verifySession(config.OPERATOR_LOGIN_SECRET, cookie)) {
    return next();
  }
  return c.json({ error: "unauthorized" }, 401);
}

export function issueSession(c: Context<AppEnv>): void {
  const payload = `operator:${Date.now()}`;
  setCookie(c, SESSION_COOKIE, signSession(config.OPERATOR_LOGIN_SECRET, payload), {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}
