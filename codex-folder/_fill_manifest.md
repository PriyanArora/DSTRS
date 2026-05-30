# DSTRS - Fill Manifest

## Identity

Name: DSTRS

Tagline: TerminalPhone-based AI disaster relay for encrypted civilian-to-emergency reporting.

Type: Demo-grade MVP.

Category: Full-stack web app with local services.

Core constraint: The end-to-end text path must work reliably before voice or dashboard polish.

## Scope

Build a local intake bridge. Do not build a production emergency platform, public hotline, real dispatch system, or defence insight system.

## Stack

Frontend: Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui.

Backend: Hono on Node.js, TypeScript strict mode, Zod.

Database: SQLite (better-sqlite3) with Drizzle ORM; `DATABASE_DRIVER` leaves Postgres possible later.

Auth: single shared-secret operator login (signed cookie). Better Auth optional/post-MVP.

Realtime: Server-Sent Events.

Testing: Vitest.

Communication: TerminalPhone **bridge fork** over Tor hidden service (FIFO/JSONL seam; see `TerminalPhoneIntegration.md`).

AI and speech: one structured-output LLM call + deterministic rails; hosted STT adapter; optional hosted TTS with text fallback. No local on-device models in the MVP.

## Workspace

apps/web: dashboard.

apps/api: HTTP API.

apps/worker: listener processing and AI pipeline jobs.

packages/core: domain schemas, AI pipeline, handoff formatting.

packages/db: Drizzle schema, migrations, seeds.

packages/config: env parsing and shared config.

## Models

EndpointIdentity: TerminalPhone endpoint identity. `onionAddressHash` for display; `onionAddressEnc` (encrypted at rest) for callback. Never show the raw onion.

DisasterSession: communication session.

DisasterMessage: inbound or outbound text/voice message.

IncidentReport: extracted disaster report.

AIResponse: generated response sent to the civilian.

InsightHandoffPacket: strict JSON packet for external systems.

AgentRun: one AI pipeline execution.

SystemHealth: demo readiness status.

## Routes

Public:
- `GET /api/health`
- `GET /api/demo/status`

TerminalPhone service:
- `POST /api/terminal/events`
- `POST /api/terminal/messages/inbound`
- `POST /api/terminal/messages/outbound`
- `POST /api/terminal/sessions/start`
- `POST /api/terminal/sessions/end`

Dashboard:
- `GET /dashboard`
- `GET /sessions`
- `GET /sessions/:sessionId`
- `GET /incidents`
- `GET /incidents/:incidentId`
- `GET /handoffs`
- `GET /system-health`

Protected API:
- `GET /api/incidents`
- `GET /api/incidents/:incidentId`
- `PATCH /api/incidents/:incidentId/status`
- `GET /api/sessions`
- `GET /api/sessions/:sessionId`
- `GET /api/handoffs`
- `POST /api/handoffs/:incidentId/export?format=dstrs-json|cap-cp-xml|edxl-sitrep`
- `GET /api/system-health`
- `GET /api/events/live`

Demo (only when `DEMO_MODE=replay`):
- `POST /api/demo/replay` — inject a fixture inbound message straight into the worker, bypassing Tor.

## Red Lines

No raw secrets in code, logs, or database rows.

No unauthenticated dashboard.

TerminalPhone service routes bind localhost AND verify an HMAC over the body (both).

No raw `.onion` in UI — hash for display, encrypted onion for callback only.

No unconstrained AI output to users or handoff packets; civilian reply passes a deterministic safety post-filter.

Standards exports always stamped `Exercise`; never transmit to production NAAD/Alert Ready.

No AI promise of rescue, dispatch, safety, medical certainty, or tactical guidance.

No extra features outside the MVP unless requested.

## Environment Variables

DATABASE_DRIVER: `sqlite` (default) or `postgres`.

DATABASE_URL: SQLite file path or Postgres connection string.

OPERATOR_LOGIN_SECRET: shared-secret operator login + signed-cookie key.

ONION_ENC_KEY: key for encrypting `onionAddressEnc` at rest.

TERMINAL_SERVICE_SECRET: HMAC key for localhost service routes.

TERMINAL_LISTENER_COMMAND: bridge-fork listener command.

TERMINAL_INBOUND_PATH: inbound seam (inbound.jsonl / FIFO).

TERMINAL_OUTBOUND_FIFO: outbound reply FIFO.

TOR_SOCKS_HOST / TOR_SOCKS_PORT: Tor SOCKS host/port.

DEMO_MODE: `live` or `replay` (replay bypasses Tor).

STT_PROVIDER / STT_API_KEY: hosted STT (e.g. deepgram, openai).

TTS_PROVIDER / TTS_API_KEY: hosted TTS or `disabled`.

LLM_PROVIDER / LLM_API_KEY: hosted LLM with structured outputs.

## Phases

P0: TerminalPhone Integration Decision + Spike. Choose the seam (bridge fork recommended; see `TerminalPhoneIntegration.md`), prove inbound events and outbound replies.

P1: Monorepo Baseline. Create npm workspaces, app shells, packages, scripts, env example.

P2: Database and Incident Schema (SQLite). Drizzle schema, migrations, Zod, seeds + replay fixtures.

P3: AI Triage Pipeline. One structured LLM call + deterministic safety/dedup rails → validated incident, safe reply.

P4: TerminalPhone Adapter. Feed real messages via the seam; STT for voice; reply over the live session.

P5: Standards Handoff Export. Deterministic CAP-CP XML + EDXL-SitRep + DSTRS JSON (see `HandoffStandards.md`).

P6: Dashboard. Protected live operator views for sessions, incidents, health, and handoff packets.

P7: Demo Hardening. Health checks, `DEMO_MODE=replay`, fallback paths, fixtures, startup docs, repeated verification.
