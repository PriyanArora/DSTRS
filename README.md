# DSTRS — Disaster Relay (demo)

TerminalPhone-based AI disaster relay: turns civilian voice/text reports (sent
encrypted over Tor) into safe replies and standards-based incident handoff
packets (CAP-CP / EDXL-SitRep) for emergency / defence systems.

> Demo / **Exercise** only. Not a 911 replacement, not a real dispatch or
> alerting system. All handoff output is stamped `Exercise`.

## Layout

```
packages/config   env parsing (Zod)
packages/core     domain schemas, AI pipeline, safety rails, handoff exporters, security
packages/db       SQLite + Drizzle schema, migrations, seeds, fixtures, repo
apps/api          Hono API (TerminalPhone service routes, operator API, SSE)
apps/worker       TerminalPhone seam reader (live) + replay driver
apps/web          Next.js operator dashboard (BFF; own install)
scripts/terminalphone-bridge.sh   the TerminalPhone fork seam + local simulator
```

## Quick start (offline, no API keys, no Tor)

```bash
npm install      # installs all workspaces incl. the dashboard
npm run dev      # one command: API + worker + dashboard
```

`npm run dev` self-bootstraps: it creates `.env` and `apps/web/.env.local` from
the examples, migrates + seeds SQLite, then starts everything:

- API     → http://127.0.0.1:8787
- Worker  → TerminalPhone seam reader (replay mode by default)
- Dashboard → http://localhost:3000  (login password: `demo`)

Then in the dashboard click **+ flood-riverside / + fire-maple / + quake-harbor**
to inject demo reports (quake-harbor runs a real **audio → STT → incident** path),
or run the replay driver:

```bash
npm run demo:replay            # pushes all fixtures
npm run demo:replay fire-maple # one scenario
```

This runs with the **mock** LLM/STT (deterministic, offline). The full pipeline,
dedup, safety rails, dashboard, SSE, and CAP-CP/EDXL export all work with zero
external services.

## Startup order

`npm run dev` handles all of this. To run pieces manually:

1. `npm run db:migrate && npm run db:seed`
2. `npm run api`
3. `npm run dev:web` (or `npm run build && npm start`)
4. Optional live path: `npm run worker` + the TerminalPhone bridge (see below)

Voice STT runs **audio → STT → transcript → incident** end to end. Offline it uses
the bundled audio fixture + sidecar transcript (mock STT); with `STT_PROVIDER=openai`
+ a key it does real recognition on the decrypted audio.

## Live TerminalPhone path (no Tor needed to test)

```bash
# .env: DEMO_MODE=live
npm run api &
npm run worker &        # tails .terminalphone/inbound.jsonl
# simulate an inbound message the way the bridge fork would:
bash scripts/terminalphone-bridge.sh inject-text "<onion>" "Fire on Birch Ave, two injured."
# the AI reply is written to .terminalphone/outbound.fifo for the bridge to send
```

Wiring the *real* TerminalPhone script and Tor is documented in
`codex-folder/TerminalPhoneIntegration.md` and the header of
`scripts/terminalphone-bridge.sh`.

## Going hosted (the $5 of tokens)

Edit `.env`:

```
LLM_PROVIDER=openai     LLM_API_KEY=sk-...     LLM_MODEL=gpt-4o-mini
STT_PROVIDER=openai     STT_API_KEY=sk-...     STT_MODEL=gpt-4o-transcribe
```

No code changes — the adapters switch automatically. TerminalPhone is
store-and-forward PTT, so STT/LLM are discrete calls (a realtime voice agent is
the wrong tool here).

## Tests

```bash
npm run typecheck
npm test          # 29 tests: safety rails, pipeline, dedup, handoff XML, full API e2e
```
