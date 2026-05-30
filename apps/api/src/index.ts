import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { config } from "@dstrs/config";
import { renderHandoff, type HandoffFormat } from "@dstrs/core";
import {
  migrate,
  listIncidents,
  getIncident,
  updateIncidentStatus,
  listSessions,
  getSessionBundle,
  listHandoffs,
  saveHandoff,
  incidentToView,
  listHealth,
  upsertHealth,
  endSession,
  getScenario,
  audioFixturePath,
  DEMO_SCENARIOS,
} from "@dstrs/db";
import { processInbound } from "./process.js";
import { addClient } from "./sse.js";
import {
  requireServiceHmac,
  requireOperator,
  issueSession,
  type AppEnv,
} from "./middleware.js";

migrate(false);
upsertHealth({ serviceName: "api", status: "ok" });

const app = new Hono<AppEnv>();
app.use("*", cors({ origin: "*", credentials: true }));

// ---- Public ----
app.get("/api/health", (c) =>
  c.json({ status: "ok", service: "dstrs-api", time: new Date().toISOString() }),
);

app.get("/api/demo/status", (c) =>
  c.json({
    demoMode: config.DEMO_MODE,
    llmProvider: config.LLM_PROVIDER,
    sttProvider: config.STT_PROVIDER,
    ttsProvider: config.TTS_PROVIDER,
    scenarios: DEMO_SCENARIOS.map((s) => ({ id: s.id, channel: s.channel })),
  }),
);

// ---- Operator auth ----
app.post("/api/auth/login", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const password = z.string().safeParse((body as { password?: unknown }).password);
  if (!password.success || password.data !== config.OPERATOR_PASSWORD) {
    return c.json({ error: "invalid credentials" }, 401);
  }
  issueSession(c);
  return c.json({ ok: true });
});

// ---- TerminalPhone service routes (localhost + HMAC) ----
const InboundSchema = z
  .object({
    onion: z.string().min(4),
    displayName: z.string().optional(),
    channel: z.enum(["text", "voice"]),
    text: z.string().min(1).optional(),
    audioPath: z.string().optional(),
    audioRef: z.string().optional(),
    sessionId: z.string().optional(),
    demoScenarioId: z.string().optional(),
  })
  .refine((d) => Boolean(d.text) || Boolean(d.audioPath), {
    message: "either text or audioPath is required",
  });

app.post("/api/terminal/messages/inbound", requireServiceHmac, async (c) => {
  const parsed = InboundSchema.safeParse(c.get("body"));
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  const outcome = await processInbound(parsed.data);
  return c.json({
    ok: true,
    sessionId: outcome.sessionId,
    incidentId: outcome.incident.id,
    reply: outcome.reply,
    safetyDecision: outcome.safetyDecision,
    duplicateOf: outcome.duplicateOf,
  });
});

app.post("/api/terminal/messages/outbound", requireServiceHmac, (c) =>
  c.json({ ok: true }),
);

app.post("/api/terminal/sessions/start", requireServiceHmac, (c) =>
  c.json({ ok: true }),
);

app.post("/api/terminal/sessions/end", requireServiceHmac, (c) => {
  const body = c.get("body") as { sessionId?: string };
  if (body.sessionId) endSession(body.sessionId);
  return c.json({ ok: true });
});

app.post("/api/terminal/events", requireServiceHmac, (c) => {
  const body = c.get("body") as { service?: string; status?: string };
  if (body.service) upsertHealth({ serviceName: body.service, status: body.status ?? "ok" });
  return c.json({ ok: true });
});

// ---- Demo replay (bypasses Tor) ----
app.post("/api/demo/replay", async (c) => {
  if (config.DEMO_MODE !== "replay") {
    return c.json({ error: "replay disabled (DEMO_MODE != replay)" }, 403);
  }
  const body = (await c.req.json().catch(() => ({}))) as { scenarioId?: string };
  const scenario = getScenario(body.scenarioId ?? "") ?? DEMO_SCENARIOS[0]!;
  // Voice scenarios go through real STT on a bundled audio fixture; text scenarios pass text.
  const outcome = await processInbound({
    onion: scenario.onion,
    displayName: scenario.displayName,
    channel: scenario.channel,
    ...(scenario.channel === "voice" && scenario.audioFixture
      ? { audioPath: audioFixturePath(scenario.audioFixture) }
      : { text: scenario.text }),
    demoScenarioId: scenario.id,
  });
  return c.json({
    ok: true,
    scenarioId: scenario.id,
    incidentId: outcome.incident.id,
    reply: outcome.reply,
    duplicateOf: outcome.duplicateOf,
  });
});

// ---- Protected operator API ----
app.get("/api/incidents", requireOperator, (c) => c.json({ incidents: listIncidents() }));

app.get("/api/incidents/:id", requireOperator, (c) => {
  const incident = getIncident(c.req.param("id") ?? "");
  if (!incident) return c.json({ error: "not found" }, 404);
  return c.json({ incident, view: incidentToView(incident) });
});

const StatusSchema = z.object({
  status: z.enum(["new", "reviewing", "actioned", "duplicate", "closed"]),
});
app.patch("/api/incidents/:id/status", requireOperator, async (c) => {
  const parsed = StatusSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  const updated = updateIncidentStatus(c.req.param("id") ?? "", parsed.data.status);
  if (!updated) return c.json({ error: "not found" }, 404);
  return c.json({ incident: updated });
});

app.get("/api/sessions", requireOperator, (c) => c.json({ sessions: listSessions() }));

app.get("/api/sessions/:id", requireOperator, (c) => {
  const bundle = getSessionBundle(c.req.param("id") ?? "");
  if (!bundle) return c.json({ error: "not found" }, 404);
  return c.json(bundle);
});

app.get("/api/handoffs", requireOperator, (c) => c.json({ handoffs: listHandoffs() }));

app.post("/api/handoffs/:incidentId/export", requireOperator, (c) => {
  const format = (c.req.query("format") ?? "dstrs-json") as HandoffFormat;
  if (!["dstrs-json", "cap-cp-xml", "edxl-sitrep"].includes(format)) {
    return c.json({ error: "unsupported format" }, 400);
  }
  const incident = getIncident(c.req.param("incidentId") ?? "");
  if (!incident) return c.json({ error: "not found" }, 404);
  const rendered = renderHandoff(format, incidentToView(incident));
  saveHandoff({
    incidentReportId: incident.id,
    handoffFormat: format,
    payload: rendered.payload,
  });
  return c.body(rendered.payload, 200, { "content-type": rendered.contentType });
});

app.get("/api/system-health", requireOperator, (c) => c.json({ health: listHealth() }));

// ---- SSE live updates ----
app.get("/api/events/live", requireOperator, (c) =>
  streamSSE(c, async (stream) => {
    const unsub = addClient((event, data) => {
      stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {});
    });
    let open = true;
    stream.onAbort(() => {
      open = false;
      unsub();
    });
    await stream.writeSSE({ event: "ready", data: JSON.stringify({ ok: true }) });
    while (open) {
      await stream.writeSSE({ event: "ping", data: String(Date.now()) });
      await stream.sleep(15000);
    }
  }),
);

export { app };

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  serve(
    { fetch: app.fetch, port: config.API_PORT, hostname: "127.0.0.1" },
    (info) => console.log(`[api] DSTRS API on http://127.0.0.1:${info.port} (DEMO_MODE=${config.DEMO_MODE})`),
  );
}
