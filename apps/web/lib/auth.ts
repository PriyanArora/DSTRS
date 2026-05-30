import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = process.env.WEB_SESSION_SECRET ?? "dev-web-session-secret-change-me";
export const SESSION_COOKIE = "dstrs_ops";

export function sign(payload: string): string {
  return `${payload}.${createHmac("sha256", SECRET).update(payload).digest("base64url")}`;
}

export function verify(token: string | undefined): boolean {
  if (!token) return false;
  const i = token.lastIndexOf(".");
  if (i < 0) return false;
  const payload = token.slice(0, i);
  const sig = token.slice(i + 1);
  const expected = createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (expected.length !== sig.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  } catch {
    return false;
  }
}

export function newSessionValue(): string {
  return sign(`operator:${Date.now()}`);
}

export function checkPassword(pw: string): boolean {
  const expected = process.env.OPERATOR_PASSWORD ?? "demo";
  return pw.length === expected.length && pw === expected;
}
