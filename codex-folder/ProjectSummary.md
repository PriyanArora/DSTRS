# DSTRS - Project Summary

## One-Line Description

DSTRS is a TerminalPhone-based AI disaster relay that turns civilian voice/text reports sent over Tor into safe replies and standards-based incident handoff packets (CAP-CP / EDXL-SitRep) for emergency and defence systems.

## Scope

DSTRS is a demo-grade civil-to-emergency intake bridge. It is not a 911 replacement, public hotline, production military system, or autonomous command system.

## What TerminalPhone Actually Is (read before anything else)

TerminalPhone is a **single self-contained Bash script** — a press-to-talk walkie-talkie over **Tor hidden services**. This shapes the whole design:

- It is **interactive and menu-driven** (`listen`, `call ADDRESS`, `relay`). It has **no API, webhook, JSON event stream, or log seam** to watch.
- Wire protocol is line-based over a Tor TCP socket: `ID:<onion>`, `CIPHER:<name>`, `AUDIO:<base64>`, `MSG:<base64>`, `HANGUP`.
- Voice is **store-and-forward PTT**, not streaming: PCM 8kHz/16-bit mono → Opus 16kbps → AES-256-CBC (PBKDF2) → base64 → Tor. Audio is **memory-only; nothing is written to disk**.
- The `.onion` address **is** the endpoint identity and the return path. You cannot reply to a hash.

**Consequences (these resolve the original plan's loopholes):**

1. There is no event to watch, so DSTRS uses a **bridge fork** of TerminalPhone that tees decrypted inbound messages to `inbound.jsonl`/FIFO and sends outbound replies from `outbound.fifo`. See `TerminalPhoneIntegration.md`. This stays wire-compatible (same protocol, ciphers, onion identity).
2. Because voice is store-and-forward, the AI path uses **discrete STT/LLM/TTS calls**, not a realtime voice agent. The default/recommended path is **free and local**: mock LLM (deterministic), NVIDIA Canary-Qwen 2.5B STT and Kokoro TTS via small Python sidecars. Hosted (OpenAI) adapters remain optional.
3. Because the onion is the return path, DSTRS stores the onion **encrypted at rest** for callback and shows only the **hash** in the UI.

## Core Demo

1. A civilian sends text or push-to-talk voice through TerminalPhone over Tor.
2. The DSTRS bridge fork on the laptop decrypts it and writes a structured inbound event.
3. The backend stores the session and message.
4. Voice is transcribed via local STT (Canary-Qwen sidecar) when configured.
5. A single structured-output LLM call extracts incident fields and drafts a safe reply; deterministic rails enforce safety.
6. The reply is sent back to the civilian over the same live TerminalPhone session.
7. The dashboard shows the incident, transcript, severity, and handoff packet live.
8. The operator exports a strict packet as DSTRS JSON **and** CAP-CP XML / EDXL-SitRep for external emergency or defence insight systems.

## MVP Priorities (in order)

1. End-to-end text path (inbound → incident → safe reply → dashboard).
2. Structured incident packet + standards export (CAP-CP / EDXL-SitRep).
3. Operator dashboard with live updates.
4. Voice-to-text path via local STT (Canary-Qwen); hosted optional.
5. Text reply reliability back to the civilian.
6. Optional TTS voice reply only if the rest is stable.

The text path must be rock-solid before voice. A `DEMO_MODE=replay` fixture path (below) must work independently of Tor so the AI/dashboard story always lands.

## In Scope

- TerminalPhone-compatible encrypted voice/text intake over Tor (via bridge fork).
- Local laptop listener + worker.
- AI disaster triage as **one** structured LLM call + deterministic rails.
- Local/free STT for voice reports (Canary-Qwen sidecar); hosted optional.
- Text (and optional local Kokoro TTS) reply to the civilian.
- Structured incident extraction.
- CAP-CP / EDXL-SitRep + DSTRS-JSON handoff export.
- Dashboard for reports and handoff packets.
- Demo/replay mode that bypasses Tor.

## Out of Scope

- Real 911 dispatch or live submission to NAAD/Alert Ready (we produce valid CAP-CP, we do not transmit it to production alerting).
- Production defence infrastructure.
- Public onboarding / multi-tenant.
- Legal, medical, or tactical guarantees.
- Classified-data handling.
- Large-scale multi-caller infrastructure.
- Building the external defence insight system itself.

## Stack (simplified for a single-laptop demo)

- Node.js 24 LTS, TypeScript strict mode, npm workspaces.
- Next.js (latest stable), React (stable), Tailwind CSS v4, shadcn/ui — **pin exact versions**, do not track pre-release majors during demo prep.
- Hono API, Zod at every boundary.
- **SQLite (better-sqlite3) via Drizzle ORM** — no DB daemon for the demo. (A `DATABASE_DRIVER` switch leaves Postgres possible later.)
- **Single shared-secret operator login** (signed cookie). Better Auth is optional/post-MVP, not required for one local operator.
- Server-Sent Events for live dashboard.
- Bridge fork of TerminalPhone over Tor hidden service (FIFO/JSONL seam).
- Local/free STT adapter: NVIDIA Canary-Qwen 2.5B via Python sidecar (`STT_PROVIDER=local`); hosted (`openai`) optional. Default `mock` returns a sidecar transcript, not real recognition.
- LLM: deterministic mock (free) by default; hosted structured-output adapter optional.
- Local/free TTS adapter: Kokoro via Python sidecar (`TTS_PROVIDER=local`); hosted optional; text-only fallback.

Budget: **$0** for the recommended path — local Canary/Kokoro + mock LLM are free. Hosted tokens are optional and not required.

## Local Processes

- DSTRS API (Hono) + SQLite file.
- Next.js dashboard.
- Worker (STT → LLM → reply → handoff).
- TerminalPhone bridge fork (listener) + Tor.
- That's it. In `DEMO_MODE=replay`, only API + dashboard + worker are needed.

## Main Flow

```text
Civilian TerminalPhone client
  -> encrypted text/voice over Tor
  -> laptop TerminalPhone bridge fork (decrypt + tee to inbound seam)
  -> worker reads inbound event
  -> [voice] local STT (Canary-Qwen sidecar) -> transcript
  -> single structured LLM call (extract + draft reply)
  -> deterministic safety rails (pre + post)
  -> store incident + AI response
  -> reply sent via outbound FIFO over the live session
  -> dashboard (SSE) + handoff packet (DSTRS JSON / CAP-CP / EDXL-SitRep)
```

## AI Pipeline (collapsed: one LLM call, deterministic everything else)

1. **Normalize + scrub (deterministic):** trim transcript/text, strip control chars, redact obvious secrets/PII patterns. No LLM.
2. **Safety pre-filter (deterministic):** length/abuse checks; tag out-of-scope input. No LLM.
3. **Triage + reply (ONE LLM call, structured output, Zod-validated):** returns incident fields (type, severity, location, people, injuries, infrastructure impact, immediate needs, hazards, missing info, confidence) **and** one short civilian reply, in a single JSON object. Invalid output is rejected and retried once, then falls back to a safe templated reply.
4. **Safety post-filter (deterministic):** reject/rewrite replies containing banned claims (rescue guaranteed, "dispatched", medical certainty, tactical guidance). This — not an LLM — is the real guardrail.
5. **Deduplication (deterministic):** similarity over type + location + time window + text. Not an agent.
6. **Handoff formatting (deterministic):** map the validated incident to DSTRS JSON, CAP-CP XML, and EDXL-SitRep.
7. **Operator briefing:** reuse the `operatorSummary` field from step 3's JSON; no extra call.

Net: **one** model round-trip per message. Fast, cheap, demo-stable.

## Data Models

### EndpointIdentity

`id`, `onionAddressHash` (shown in UI), `onionAddressEnc` (encrypted at rest, used for callback), `displayName`, `endpointType`, `trustLevel`, `createdAt`, `lastSeenAt`

### DisasterSession

`id`, `civilianEndpointId`, `militaryEndpointId`, `startedAt`, `endedAt`, `status`, `channelType`, `encryptionMode`, `liveReplyChannel` (FIFO/session handle while connected), `demoScenarioId`

### DisasterMessage

`id`, `sessionId`, `direction`, `messageType`, `rawText`, `transcriptText`, `audioRef`, `receivedAt`, `processedAt`, `processingStatus`

### IncidentReport

`id`, `sessionId`, `messageId`, `incidentType`, `severity`, `locationText`, `locationConfidence`, `peopleAffected`, `injuriesReported`, `infrastructureImpact`, `immediateNeeds`, `hazards`, `missingInformation`, `confidenceScore`, `dedupOfIncidentId`, `status`, `createdAt`, `updatedAt`

### AIResponse

`id`, `sessionId`, `messageId`, `responseText`, `responseType`, `modelName`, `safetyDecision` (pass/blocked/rewritten + reason), `createdAt`

### InsightHandoffPacket

`id`, `incidentReportId`, `handoffFormat` (`dstrs-json` | `cap-cp-xml` | `edxl-sitrep`), `destination`, `payload`, `status`, `createdAt`, `sentAt`

### AgentRun

`id`, `sessionId`, `messageId`, `stage`, `modelName`, `inputHash`, `outputJson`, `validationStatus`, `errorReason`, `startedAt`, `completedAt`

### SystemHealth

`id`, `serviceName`, `status`, `lastHeartbeatAt`, `errorMessage`, `latencyMs`

## Public Routes

- `GET /api/health`
- `GET /api/demo/status`

## TerminalPhone Service Routes (local-only **and** HMAC-signed)

- `POST /api/terminal/events`
- `POST /api/terminal/messages/inbound`
- `POST /api/terminal/messages/outbound`
- `POST /api/terminal/sessions/start`
- `POST /api/terminal/sessions/end`

These bind to localhost **and** require an HMAC-SHA256 signature over the body using `TERMINAL_SERVICE_SECRET` (mirrors TerminalPhone's own HMAC ethos).

## Demo / Replay Route

- `POST /api/demo/replay` — injects a fixture inbound message straight into the worker, bypassing Tor/TerminalPhone. Enabled only when `DEMO_MODE=replay`.

## Dashboard Routes

- `GET /dashboard`, `/sessions`, `/sessions/:sessionId`, `/incidents`, `/incidents/:incidentId`, `/handoffs`, `/system-health`

## Protected API Routes

- `GET /api/incidents`, `GET /api/incidents/:incidentId`, `PATCH /api/incidents/:incidentId/status`
- `GET /api/sessions`, `GET /api/sessions/:sessionId`
- `GET /api/handoffs`, `POST /api/handoffs/:incidentId/export?format=dstrs-json|cap-cp-xml|edxl-sitrep`
- `GET /api/system-health`, `GET /api/events/live`

## Handoff Packet Shapes

DSTRS exports three views of the same validated incident (see `HandoffStandards.md`):

- **DSTRS JSON** — `schemaVersion`, `incidentId`, `source`, `classification`, `location`, `impact`, `civilianGuidanceGiven`, `operatorSummary`, `recommendedRouting`, `rawTranscriptRef`, `confidence`, `status`.
- **CAP-CP XML** — Canadian Profile of the Common Alerting Protocol; valid CAP 1.2 with the Canadian managed lists, bilingual `language`. The real on-ramp to Alert Ready / NAAD.
- **EDXL-SitRep** — OASIS situation report (NIEM-compliant), as an EDXL-DE payload, for defence/emergency-management consumers.

Mapping is deterministic; severity/urgency/certainty come from the validated incident, never free model text.

## Safety Rules

The AI can tell civilians to move away from immediate danger, preserve battery, avoid floodwater/fire/downed wires, share a location if safe, contact official emergency services if available, and give concise updates.

The AI cannot promise rescue, claim dispatch, give medical certainty, give tactical instructions, tell users to ignore officials, or call extracted reports verified intelligence. **These prohibitions are enforced by the deterministic post-filter, not just the prompt.**

## Demo Success

- Text report works end to end, three runs in a row.
- `DEMO_MODE=replay` reproduces the full AI/dashboard/handoff story without Tor.
- Voice report transcribes via local STT (Canary-Qwen) when configured, or text fallback is shown.
- Reply reaches the civilian over the live session.
- AI replies pass the deterministic safety filter.
- Incident fields are extracted and shown live (SSE).
- Handoff exports as valid DSTRS JSON, CAP-CP XML, and EDXL-SitRep.
- The demo is clearly framed as a prototype intake layer, not a dispatch system.
