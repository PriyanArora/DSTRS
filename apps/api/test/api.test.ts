import { describe, it, expect, beforeAll } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createHmac } from "node:crypto";

// Configure BEFORE importing the app so config picks up the temp DB + replay mode.
process.env.DATABASE_URL = join(tmpdir(), `dstrs-test-${randomUUID()}.db`);
process.env.DEMO_MODE = "replay";
process.env.LLM_PROVIDER = "mock";
process.env.STT_PROVIDER = "mock";
process.env.OPERATOR_PASSWORD = "demo";
process.env.TERMINAL_SERVICE_SECRET = "test-service-secret";

let app: typeof import("../src/index.js").app;

beforeAll(async () => {
  ({ app } = await import("../src/index.js"));
});

function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  return set.split(";")[0] ?? "";
}

describe("DSTRS API end-to-end (replay mode)", () => {
  it("health is public", async () => {
    const res = await app.fetch(new Request("http://x/api/health"));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ok");
  });

  it("replay creates an incident and a safe reply", async () => {
    const res = await app.fetch(
      new Request("http://x/api/demo/replay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "flood-riverside" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.incidentId).toBeTruthy();
    expect(typeof data.reply).toBe("string");
  });

  it("voice replay runs audio -> STT -> transcript -> incident end-to-end", async () => {
    const res = await app.fetch(
      new Request("http://x/api/demo/replay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "quake-harbor" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.incidentId).toBeTruthy();

    // The earthquake transcript (from the audio sidecar via STT) should classify.
    const login = await app.fetch(
      new Request("http://x/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "demo" }),
      }),
    );
    const cookie = cookieFrom(login);
    const detail = await app.fetch(
      new Request(`http://x/api/incidents/${data.incidentId}`, { headers: { cookie } }),
    );
    const { incident } = await detail.json();
    expect(incident.incidentType).toBe("earthquake");
    expect(incident.sourceText.toLowerCase()).toContain("earthquake");
  });

  it("protected routes require operator auth", async () => {
    const res = await app.fetch(new Request("http://x/api/incidents"));
    expect(res.status).toBe(401);
  });

  it("rejects bad login, accepts good login, lists incidents", async () => {
    const bad = await app.fetch(
      new Request("http://x/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "nope" }),
      }),
    );
    expect(bad.status).toBe(401);

    const good = await app.fetch(
      new Request("http://x/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "demo" }),
      }),
    );
    expect(good.status).toBe(200);
    const cookie = cookieFrom(good);
    expect(cookie).toContain("dstrs_session=");

    const list = await app.fetch(
      new Request("http://x/api/incidents", { headers: { cookie } }),
    );
    expect(list.status).toBe(200);
    const data = await list.json();
    expect(Array.isArray(data.incidents)).toBe(true);
    expect(data.incidents.length).toBeGreaterThan(0);
  });

  it("exports a CAP-CP XML handoff (Exercise)", async () => {
    const login = await app.fetch(
      new Request("http://x/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "demo" }),
      }),
    );
    const cookie = cookieFrom(login);
    const list = await app.fetch(
      new Request("http://x/api/incidents", { headers: { cookie } }),
    );
    const { incidents } = await list.json();
    const id = incidents[0].id;

    const xml = await app.fetch(
      new Request(`http://x/api/handoffs/${id}/export?format=cap-cp-xml`, {
        method: "POST",
        headers: { cookie },
      }),
    );
    expect(xml.status).toBe(200);
    const body = await xml.text();
    expect(body).toContain("urn:oasis:names:tc:emergency:cap:1.2");
    expect(body).toContain("<status>Exercise</status>");
  });

  it("terminal inbound rejects missing/invalid HMAC and accepts a valid one", async () => {
    const payload = JSON.stringify({
      onion: "civtest0000000000000000000000000000000000000000000000.onion",
      channel: "text",
      text: "There is a fire spreading on Maple Street with heavy smoke.",
    });

    const unsigned = await app.fetch(
      new Request("http://x/api/terminal/messages/inbound", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      }),
    );
    expect(unsigned.status).toBe(401);

    const sig = createHmac("sha256", "test-service-secret").update(payload).digest("hex");
    const signed = await app.fetch(
      new Request("http://x/api/terminal/messages/inbound", {
        method: "POST",
        headers: { "content-type": "application/json", "x-dstrs-signature": sig },
        body: payload,
      }),
    );
    expect(signed.status).toBe(200);
    const data = await signed.json();
    expect(data.incidentId).toBeTruthy();
  });
});
