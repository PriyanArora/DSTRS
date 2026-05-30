import { describe, it, expect } from "vitest";
import {
  hashOnion,
  encryptOnion,
  decryptOnion,
  signBody,
  verifySignature,
  signSession,
  verifySession,
} from "../src/security.js";

const ONION = "civ7k3xq2demoflood0000000000000000000000000000000000000.onion";

describe("security", () => {
  it("hashes onion deterministically and irreversibly", () => {
    expect(hashOnion(ONION)).toBe(hashOnion(ONION));
    expect(hashOnion(ONION)).not.toContain(".onion");
  });

  it("encrypts and decrypts the onion (callback path) round-trip", () => {
    const key = "test-onion-key-0123456789";
    const enc = encryptOnion(key, ONION);
    expect(enc).not.toContain(ONION);
    expect(decryptOnion(key, enc)).toBe(ONION);
  });

  it("verifies a valid HMAC and rejects a tampered body", () => {
    const secret = "svc-secret";
    const body = '{"hello":"world"}';
    const sig = signBody(secret, body);
    expect(verifySignature(secret, body, sig)).toBe(true);
    expect(verifySignature(secret, body + "x", sig)).toBe(false);
    expect(verifySignature("wrong", body, sig)).toBe(false);
  });

  it("signs and verifies operator session tokens", () => {
    const secret = "op-secret";
    const token = signSession(secret, "operator:1");
    expect(verifySession(secret, token)).toBe("operator:1");
    expect(verifySession(secret, token + "x")).toBeNull();
    expect(verifySession("other", token)).toBeNull();
  });
});
