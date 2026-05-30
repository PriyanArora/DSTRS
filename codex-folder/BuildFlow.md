# DSTRS - Build Flow

Each phase produces a working slice. Keep the MVP simple and local-first. The text path must be reliable before voice. Every phase must keep `DEMO_MODE=replay` working so the demo never depends on Tor.

## P0 - TerminalPhone Integration Decision + Spike

**Goal:** Pick and prove the integration seam. TerminalPhone has **no event/log/API to watch** — it is an interactive Bash TUI with memory-only audio. So P0 is a decision, not a discovery.

- Read `TerminalPhoneIntegration.md`. Choose the seam:
  - **(Recommended) Bridge fork:** patch the bash script to tee decrypted inbound `MSG:`/`AUDIO:` to `inbound.jsonl`/FIFO and read outbound replies from `outbound.fifo`. Minimal (~30-50 lines), stays wire-compatible.
  - **(Alt) Node-native protocol client:** reimplement the line protocol + AES-256-CBC/PBKDF2 + Opus over Tor SOCKS in Node. Higher fidelity, more work.
- Stand up Tor + two endpoints; confirm A can call B.
- Send one text and one PTT voice message; confirm the chosen seam yields a decrypted, machine-readable inbound event.
- Confirm an outbound line written to the seam is encrypted and delivered back to the caller over the live session.
- Confirm the caller's `.onion` is captured for callback (stored encrypted, hashed for display).

**Proof:** A text and a voice message each produce a structured inbound event via the seam, and a reply written to the seam is received by the caller. The exact patch/command is documented.

## P1 - Monorepo Baseline

**Goal:** Create the TypeScript workspace and runnable app shells.

- Set up npm workspaces: `apps/web`, `apps/api`, `apps/worker`; `packages/core`, `packages/db`, `packages/config`.
- TypeScript strict mode; lint, format, test scripts; `.env.example`.
- Pin exact stable versions of Next/React/Tailwind (no pre-release majors).

**Proof:** `npm install`, `npm run typecheck`, `npm test` run from the repo root.

## P2 - Database and Incident Schema (SQLite)

**Goal:** Store sessions, messages, incidents, AI responses, handoff packets, agent runs, and health records — with no DB daemon.

- Drizzle schema on **SQLite (better-sqlite3)**; `DATABASE_DRIVER` leaves Postgres open later.
- Include `EndpointIdentity.onionAddressEnc` (encrypted callback) + `onionAddressHash` (display).
- Zod domain schemas. Migrations run cleanly.
- Seed one demo session + one demo incident + the replay fixtures.

**Proof:** Migration + seed succeed; seeded incident is readable via API/dashboard.

## P3 - AI Triage Pipeline (one LLM call + deterministic rails)

**Goal:** Convert a text report into a validated incident, safe reply, and handoff packet with a single model round-trip.

- Deterministic normalize + secret/PII scrub.
- Deterministic safety pre-filter.
- **One** structured-output LLM call (Zod-validated) returning incident fields + civilian reply + operator summary in one JSON object.
- Deterministic safety post-filter rejecting banned claims (rescue guaranteed / dispatched / medical certainty / tactical). Rewrite or fall back to a safe template.
- Deterministic dedup (type + location + time window + text similarity).
- Reject invalid model output; retry once, then safe template fallback.
- Unit tests for the rails and the schema validation.

**Proof:** A sample flood report returns validated incident JSON + a reply that passes the post-filter. Invalid model output is rejected and the fallback fires. A banned-claim reply is blocked deterministically.

## P4 - TerminalPhone Adapter

**Goal:** Move real TerminalPhone messages into the backend and send AI replies back over the live session.

- Start the bridge fork from the worker (wrap the listener command).
- Read inbound text events from the seam → `DisasterMessage`.
- Read inbound voice events → forward audio to the API → local STT (Canary-Qwen sidecar) → transcript (or fallback status). Hosted STT optional.
- Run the P3 pipeline on inbound messages.
- Write the reply to `outbound.fifo` so it goes back over the live session.
- Service routes bind localhost **and** verify HMAC over the body.

**Proof:** A TerminalPhone text message creates a `DisasterMessage` + `IncidentReport` and the caller receives the reply. A voice message produces a transcript or falls back safely.

## P5 - Standards Handoff Export

**Goal:** Make the "insights to Canadian defence applications" claim real. (See `HandoffStandards.md`.)

- Deterministic mapping from validated incident → DSTRS JSON.
- → **CAP-CP XML** (valid CAP 1.2, Canadian managed lists, bilingual `language`).
- → **EDXL-SitRep** (as an EDXL-DE payload).
- Validate XML against the published schemas in tests.
- `POST /api/handoffs/:incidentId/export?format=...` returns the chosen format.

**Proof:** An incident exports as schema-valid CAP-CP XML and EDXL-SitRep, plus DSTRS JSON. Severity/urgency/certainty derive from validated fields, never raw model text.

## P6 - Dashboard

**Goal:** Show operator-ready sessions, incidents, transcripts, and handoff packets, live.

- Single shared-secret operator login (signed cookie); no unauthenticated access.
- Overview (listener + health), live session view, incident board, incident detail (extracted fields + AI guidance + all three handoff formats), system health.
- SSE live updates. Use shadcn dashboard blocks to save time.

**Proof:** A new message updates the dashboard live; incident detail shows transcript, fields, guidance, and exportable handoff JSON/XML.

## P7 - Demo Hardening

**Goal:** Make the demo reliable enough to present.

- Health checks for API, worker, SQLite, Tor, listener bridge, STT, optional TTS, LLM adapter.
- **`DEMO_MODE=replay`** injects fixture reports straight into the worker, bypassing Tor — a first-class fallback, not an afterthought.
- Text fallback for voice failure (also: if the local STT/TTS sidecar is down, STT falls back to a placeholder and the text reply is still sent — never crashes).
- Local/free AI sidecars (Canary-Qwen STT + Kokoro TTS) are a separate manual install (`bash scripts/local-ai.sh setup`); see `sidecars/README.md`.
- Document startup order and failure recovery.
- Run the full text-path demo three times in a row; verify replay mode reproduces it without Tor.

**Proof:** Health page is green; full text-path demo succeeds three times; replay mode reproduces the AI/dashboard/handoff story with Tor stopped. Voice works or fallback is demonstrated.
