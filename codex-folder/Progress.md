# DSTRS - Progress

**Current Phase:** P7 - Demo Hardening (implementation complete; live Tor wiring is manual)
**Status:** Backend + dashboard built, typecheck clean, 29/29 tests pass, full stack smoke-verified
**Last Updated:** 2026-05-30
**Goal:** Build a simple local MVP for encrypted disaster report intake, one-call AI triage, dashboard review, and standards-based handoff export (DSTRS JSON / CAP-CP / EDXL-SitRep).

## Status legend

- [x] done in code + verified
- [~] done in code, but needs a MANUAL step to exercise for real (see "Manual tasks")
- [ ] not done

## P0 - TerminalPhone Integration Decision + Spike

- [x] Seam chosen (bridge fork) and documented (`TerminalPhoneIntegration.md`, `scripts/terminalphone-bridge.sh`).
- [x] Seam contract proven locally: `inject-text` -> worker -> API -> outbound FIFO reply (no Tor).
- [~] Tor + two real endpoints; A reaches B. **MANUAL** (needs Tor + the real terminalphone.sh on a machine).
- [~] Inbound voice yields a decrypted audio file + event. **MANUAL** (needs the patched bash script writing the opus file).
- [x] Caller `.onion` captured: stored encrypted (`onionAddressEnc`), hashed for display (`onionAddressHash`).

## P1 - Monorepo Baseline

- [x] npm workspaces configured (`packages/*`, `apps/api`, `apps/worker`; `apps/web` standalone).
- [x] `apps/web`, `apps/api`, `apps/worker` exist.
- [x] `packages/core`, `packages/db`, `packages/config` exist.
- [x] TypeScript strict mode enabled (`tsconfig.base.json`, `noUncheckedIndexedAccess`).
- [x] Next/React pinned to stable (15.1.3 / 19.0.0); Tailwind not used (plain CSS to avoid churn).
- [x] Root scripts run typecheck and tests (`npm run typecheck`, `npm test`).
- [x] `.env.example` lists required keys.

## P2 - Database and Incident Schema (SQLite)

- [x] SQLite via better-sqlite3 + Drizzle; `DATABASE_DRIVER` switch present.
- [x] Schema covers all MVP models incl. `onionAddressEnc` + `onionAddressHash` + `operatorSummary` + `sourceText`.
- [x] Migrations run cleanly (idempotent DDL; `drizzle.config.ts` provided for later codegen).
- [x] Zod schemas validate domain objects (`packages/core/domain.ts`).
- [x] Demo session + incident seed exists (`db:seed`).
- [x] Replay fixtures exist (`fixtures.ts`: flood, fire, quake, flood-dup).
- [x] Seeded records readable via API/dashboard.

## P3 - AI Triage Pipeline (one LLM call + deterministic rails)

- [x] Deterministic normalize + secret/PII scrub (`pipeline/normalize.ts`).
- [x] Deterministic safety pre-filter.
- [x] One structured-output LLM call returns incident + reply + summary, Zod-validated (mock + OpenAI adapter).
- [x] Deterministic safety post-filter blocks banned claims (rescue/dispatch/medical/tactical/ignore-officials).
- [x] Deterministic dedup over type/location/time/text (catches the flood duplicate).
- [x] Invalid model output rejected; retry-once then safe template fallback (validated in `extractWithRetry`).
- [x] Rail + schema tests pass.

## P4 - TerminalPhone Adapter

- [x] Worker seam reader (live) tails inbound.jsonl; replay driver bypasses Tor.
- [x] Inbound text creates a `DisasterMessage` + `IncidentReport` (verified live + replay).
- [~] Inbound voice -> hosted STT transcript. Code path done; **MANUAL**: needs real audio + STT key (mock reads a sidecar `.txt`).
- [x] Message processing runs the AI pipeline.
- [x] Reply written to `outbound.fifo` over the live session (verified).
- [x] Service routes localhost-bound AND HMAC-verified (test asserts 401 unsigned / 200 signed).

## P5 - Standards Handoff Export

- [x] Deterministic incident -> DSTRS JSON.
- [x] Incident -> CAP-CP XML (valid CAP 1.2, en-CA, derived severity/urgency/certainty, `Exercise`).
- [x] Incident -> EDXL-SitRep (EDXL-DE payload, `Exercise`).
- [x] XML asserted in tests; special chars escaped.
- [x] Export route serves all three formats (verified via API and dashboard BFF).

## P6 - Dashboard

- [x] Operator login (Next BFF cookie + bearer-to-API); no unauthenticated access (307 -> /login).
- [x] Overview shows active/critical counts + system health.
- [x] Incident board with severity sort, dedup flags, demo-inject buttons.
- [x] Incident detail shows extracted fields, AI reply, operator briefing, source, all handoff formats.
- [x] SSE live updates (browser -> Next stream proxy -> API SSE); board flashes + refreshes on new incident.
- [x] System health view (on overview).

## P7 - Demo Hardening

- [x] Health checks seeded for api/worker/database/tor/listener/stt/tts/llm; worker heartbeats.
- [x] `DEMO_MODE=replay` reproduces the full story without Tor (verified).
- [x] Text fallback works if voice fails (mock STT placeholder; safe fallback extraction).
- [x] Startup order documented (`README.md`).
- [~] Full text-path demo three times in a row. Smoke-verified once end-to-end; **MANUAL**: run it 3x before presenting.
- [~] Voice path works or fallback demonstrated. **MANUAL** (needs STT key or live audio).

---

## MANUAL TASKS (you must do these by hand)

These cannot be done from this repo alone — they need external services, hardware,
secrets, or a human on a machine. Do them in this order before a live demo.

### 1. Secrets / API keys (.env)
- [ ] `cp .env.example .env` and replace ALL `*-change-me` values with real secrets:
      `OPERATOR_LOGIN_SECRET`, `OPERATOR_PASSWORD`, `OPERATOR_API_TOKEN`,
      `ONION_ENC_KEY`, `TERMINAL_SERVICE_SECRET`.
- [ ] In `apps/web/.env.local`, set `DSTRS_OPERATOR_TOKEN` to the SAME value as
      the API's `OPERATOR_API_TOKEN`, and `OPERATOR_PASSWORD` to match, and set
      `WEB_SESSION_SECRET`.
- [ ] (Hosted AI, ~$5) Put real keys in `.env`:
      `LLM_PROVIDER=openai` + `LLM_API_KEY`; `STT_PROVIDER=openai` + `STT_API_KEY`.
      Optionally `TTS_PROVIDER=openai` + `TTS_API_KEY`. No code change needed.

### 2. TerminalPhone + Tor (for the real encrypted channel)
- [ ] Install TerminalPhone (`bash terminalphone.sh install`) on the relay laptop
      and a second device/endpoint. Install/run Tor so the hidden service is up.
- [ ] Patch the real `terminalphone.sh` to emit the DSTRS seam: after inbound
      decrypt call `tp_emit_text` / `tp_emit_audio`, and run `tp_outbound_loop`
      to send DSTRS replies. (Source `scripts/terminalphone-bridge.sh`; see its
      header + `codex-folder/TerminalPhoneIntegration.md`.)
- [ ] Set `DEMO_MODE=live`, point `TERMINAL_INBOUND_PATH` / `TERMINAL_OUTBOUND_FIFO`
      at the patched script's files, and confirm `TERMINAL_LISTENER_COMMAND`.
- [ ] Place a real call endpoint-to-endpoint, send one text + one PTT voice, and
      confirm an incident appears live on the dashboard and the caller gets the reply.

### 3. Voice transcription end-to-end
- [ ] With `STT_PROVIDER=openai` + key, send a real voice message and confirm the
      transcript lands (the bridge must write the decrypted opus to `TERMINAL_AUDIO_DIR`).
- [ ] Fallback check: with no STT key, confirm the system degrades safely (placeholder
      transcript + safe reply) instead of crashing.

### 4. Rehearsal
- [ ] Run the full text-path demo 3 times in a row (replay + live) and confirm green.
- [ ] Decide demo framing: lead with replay (always works), then show one live call.

### 5. Optional / nice-to-have (not required for MVP)
- [ ] Validate exported CAP-CP / EDXL-SitRep against the official XSDs if a real
      downstream consumer is in the loop.
- [ ] `git init` + first commit (repo is currently not under version control).
