# DSTRS - Codex Guide

## Role

Codex writes the implementation for DSTRS. The user owns direction and scope. Codex owns execution quality: code, tests, config, docs, and verification.

## Project Rule

Build a simple MVP. Do not turn this into a broad emergency-response platform, defence system, or polished production product.

## Working Habits

- Build one vertical slice at a time.
- Prefer clear code over abstractions.
- Keep services local-first for the demo.
- Add only the dependencies needed for the current phase.
- Validate every external boundary with Zod.
- Use structured errors and useful logs.
- Write tests around core logic before polish.
- Keep progress notes short and factual.

## Stack

- Node.js 24 LTS
- TypeScript strict mode
- npm workspaces
- Next.js App Router, React, Tailwind CSS v4 — **pinned stable versions, no pre-release majors during demo prep**
- shadcn/ui for dashboard components (use prebuilt dashboard blocks to save time)
- Hono API on Node.js
- **SQLite (better-sqlite3) via Drizzle ORM** — no DB daemon for the demo; `DATABASE_DRIVER` leaves Postgres open later
- **Single shared-secret operator login** (signed cookie). Better Auth is optional/post-MVP, not required for one local operator
- Vitest
- TerminalPhone **bridge fork** over Tor (FIFO/JSONL seam — see `TerminalPhoneIntegration.md`)
- Hosted STT/LLM/optional-TTS adapters with text fallback (no local on-device models in the MVP)

## Non-Negotiables

- No raw secrets in code, logs, or database rows.
- No unauthenticated dashboard access.
- TerminalPhone service routes must bind localhost **and** verify an HMAC over the body (both, not either).
- No raw `.onion` address in dashboard output — UI shows the hash; the real onion is encrypted at rest and used only for callback.
- No unconstrained AI output sent to users or handoff packets. The civilian reply passes a **deterministic** safety post-filter, not just a prompt instruction.
- No AI claims that rescue is guaranteed or official dispatch happened.
- No medical certainty, tactical instructions, or military operational guidance.
- Safety guardrails and dedup are deterministic code, not trusted LLM agents.
- One LLM round-trip per message (structured output); do not fan out into many agent calls.
- Standards exports (CAP-CP / EDXL-SitRep) are always stamped as `Exercise`; DSTRS never transmits to production NAAD/Alert Ready.
- No extra features outside the DSTRS MVP unless requested.

## Implementation Priorities

1. Text report end to end.
2. Structured incident extraction + standards handoff (DSTRS JSON / CAP-CP / EDXL-SitRep).
3. Dashboard visibility with `DEMO_MODE=replay` working independently of Tor.
4. Voice transcription via hosted STT.
5. Text reply reliability (over the live session).
6. Optional hosted TTS only if the rest is stable.

## Commit Style

Use conventional commits when this repo is under git:

`type(scope): short imperative description`

Allowed types: `feat`, `fix`, `chore`, `test`, `refactor`, `docs`, `ci`, `perf`.
