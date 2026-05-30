# DSTRS Repo Explanation

This file explains the current repository state from the code that exists now. The `codex-folder` documents are useful context, but the implementation is the source of truth.

## What This Repo Is

DSTRS is a local demo system for receiving disaster reports from TerminalPhone, converting those reports into structured incident records, producing safe civilian replies, and exporting incident handoff packets. It is explicitly a demo and exercise system. It does not dispatch responders, does not send real public alerts, and does not claim reports are verified intelligence.

The repo is a TypeScript npm workspace. It has shared packages under `packages/` and runnable applications under `apps/`. The normal local run starts three processes: the API server, the worker, and the web dashboard.

## End-To-End Flow

1. A civilian report arrives either from replay mode or from the TerminalPhone bridge.
2. Replay mode calls the API directly with a fixture report. Live mode writes TerminalPhone events to `.terminalphone/inbound.jsonl`, and the worker forwards them to the API.
3. The API validates the inbound message. TerminalPhone service routes require an HMAC signature over the request body.
4. The API stores or updates the caller endpoint. The raw `.onion` address is encrypted for callback and hashed for display.
5. The API starts a disaster session if one was not supplied.
6. If the message is voice, the STT adapter turns the audio file into text. In mock mode it reads a sidecar transcript file.
7. The triage pipeline normalizes text, scrubs obvious secrets, runs a deterministic pre-filter, calls one LLM adapter for structured extraction, post-filters the reply for safety, and checks for duplicate incidents.
8. The database stores the inbound message, extracted incident, AI response, and agent run metadata.
9. In live mode, the safe reply is queued to the TerminalPhone outbound FIFO so the bridge can send it back to the caller.
10. The API broadcasts live events over Server-Sent Events.
11. The Next.js dashboard refreshes when events arrive and shows the incident board, incident detail, AI reply, source report, health, and handoff packets.
12. The operator can export the incident as DSTRS JSON, CAP-CP XML, or EDXL-SitRep XML. All exported packets are stamped `Exercise`.

## Runtime Modes

`DEMO_MODE=replay` bypasses Tor and TerminalPhone. It injects bundled fixture reports through `/api/demo/replay`, so the dashboard, AI pipeline, dedup, voice fixture, and exports work offline.

`DEMO_MODE=live` expects a patched TerminalPhone script to write inbound JSON lines and read outbound replies from a FIFO. The worker watches the inbound seam and the API queues replies to the outbound seam.

## Root Files

`AGENTS.md` defines repo-specific instructions for Codex. It explains the project, required context files, safety rules, quality rules, current phase workflow, and custom progress commands.

`README.md` is the operator/developer quick-start guide. It explains the repo layout, offline startup, dashboard URL, replay scenarios, live TerminalPhone testing, hosted AI settings, and test commands.

`.env.example` lists all environment variables used by the API, worker, database, TerminalPhone bridge, dashboard token, Tor proxy, LLM, STT, and TTS adapters. The defaults let the demo run offline with mock providers.

`.gitignore` excludes dependencies, build outputs, local env files, SQLite files, TerminalPhone runtime seams, audio runtime files, logs, coverage, and local Claude settings.

`package.json` is the root npm workspace manifest. It declares workspaces, Node version, scripts for setup, dev, build, start, typecheck, tests, database migration/seed/reset, API, worker, and replay.

`package-lock.json` locks exact npm dependency versions for reproducible installs across the root workspace and all apps/packages.

`tsconfig.base.json` is the shared strict TypeScript configuration. It enables strict checks, `noUncheckedIndexedAccess`, modern ES modules, Node types, and no emit.

`tsconfig.json` is the root typecheck project. It includes the shared packages, API, and worker, while excluding the Next.js app because the web app has its own TypeScript project.

`vitest.config.ts` configures Vitest to run Node-based tests in `packages/**` and `apps/**`, while excluding `apps/web`.

`explanation.md` is this file. It is documentation only and does not change runtime behavior.

## `scripts/`

This folder contains local helper scripts.

`scripts/setup-env.mjs` copies `.env.example` to `.env` and `apps/web/.env.local.example` to `apps/web/.env.local` if those files do not already exist. It makes `npm run dev` work out of the box.

`scripts/terminalphone-bridge.sh` defines the TerminalPhone bridge seam and local simulator. It can append inbound text/audio events to `inbound.jsonl`, read outbound replies from `outbound.fifo`, and show how to patch the real TerminalPhone script.

## `codex-folder/`

This folder contains planning and project context documents. Some details are out of date, so use them as background, not as the final implementation reference.

`codex-folder/Codex_guide.md` gives implementation rules: keep the MVP simple, use strict TypeScript and Zod, protect dashboard data, keep TerminalPhone routes local and signed, and enforce AI safety with deterministic code.

`codex-folder/ProjectSummary.md` explains the intended product, TerminalPhone constraints, demo flow, data models, routes, safety rules, and success criteria.

`codex-folder/Progress.md` records current phase status. It says the repo is in P7 demo hardening, with backend, dashboard, replay, live seam, voice fixture, and tests implemented, while real Tor/TerminalPhone demo steps remain manual.

`codex-folder/BuildFlow.md` describes the phase-by-phase build plan from TerminalPhone integration through demo hardening.

`codex-folder/TerminalPhoneIntegration.md` explains why TerminalPhone needs a bridge fork: it has no API/log seam, audio is memory-only, and the `.onion` identity is the return path.

`codex-folder/HandoffStandards.md` explains why the repo exports CAP-CP, EDXL-SitRep, and DSTRS JSON, and how incident fields map into those formats.

`codex-folder/G0_questionnaire.md` says the original setup questionnaire is retired and points readers to the current project docs.

`codex-folder/_fill_manifest.md` is a compact source record for generated docs. It captures identity, scope, stack, workspace layout, models, routes, red lines, environment variables, and phases.

## `packages/config/`

This package centralizes environment parsing.

`packages/config/package.json` declares the `@dstrs/config` workspace package and its dependency on Zod.

`packages/config/src/index.ts` defines the full environment schema with defaults. It validates database, auth, TerminalPhone, Tor, API, LLM, STT, and TTS settings, caches the parsed config, and exposes a test helper to reset the cache.

## `packages/core/`

This package contains the domain contracts, security helpers, AI adapters, safety pipeline, STT/TTS adapters, and handoff exporters. It has no database dependency.

`packages/core/package.json` declares the `@dstrs/core` workspace package and its dependencies.

`packages/core/src/index.ts` re-exports the public core modules so other packages can import from `@dstrs/core`.

`packages/core/src/domain.ts` defines controlled vocabularies and Zod schemas for incident type, severity, status, message direction/type/status, structured LLM output, normalized incident views, and safety decisions.

`packages/core/src/security.ts` hashes `.onion` addresses for display, encrypts/decrypts raw `.onion` values for callback storage, signs/verifies HMAC service bodies, signs/verifies operator sessions, and creates deterministic input hashes for agent runs.

`packages/core/src/llm.ts` defines the LLM adapter interface, a deterministic mock extractor, an OpenAI-compatible chat-completions extractor, the structured output prompt, retry logic, and a safe fallback extraction.

`packages/core/src/stt.ts` defines the speech-to-text adapter interface. The mock adapter reads a sidecar `.txt` transcript next to an audio file (placeholder, not real recognition). The `local` adapter (`STT_PROVIDER=local`) is the recommended free path: it POSTs the audio to the NVIDIA Canary-Qwen 2.5B Python sidecar (`sidecars/stt_canary.py`) for real transcription. The OpenAI adapter is an optional paid alternative.

`packages/core/src/tts.ts` defines optional text-to-speech, disabled by default. The `local` adapter (`TTS_PROVIDER=local`) synthesizes the safe reply with the free Kokoro Python sidecar (`sidecars/tts_kokoro.py`); the OpenAI adapter is an optional paid alternative. The reply is safety-filtered before synthesis.

`packages/core/src/pipeline/normalize.ts` cleans inbound text, removes control characters, collapses whitespace, caps length, and redacts obvious emails, API keys, AWS keys, and long number sequences.

`packages/core/src/pipeline/safety.ts` implements deterministic safety filters. The pre-filter rejects empty or too-long input. The post-filter rewrites unsafe civilian replies that imply rescue, dispatch, guarantees, medical certainty, tactical instructions, or ignoring officials.

`packages/core/src/pipeline/dedup.ts` detects near-duplicate incidents using type, time window, location token similarity, and text token similarity.

`packages/core/src/pipeline/index.ts` runs the full triage pipeline: normalize, pre-filter, one extraction call with retry/fallback, reply post-filter, and dedup.

`packages/core/src/handoff/index.ts` exposes handoff rendering for `dstrs-json`, `cap-cp-xml`, and `edxl-sitrep`.

`packages/core/src/handoff/dstrs.ts` maps an incident view into the internal DSTRS JSON packet.

`packages/core/src/handoff/capcp.ts` maps an incident view into CAP 1.2 / CAP-CP XML with `Exercise` status, private scope, Canadian language code, derived category, urgency, severity, and certainty.

`packages/core/src/handoff/edxl.ts` maps an incident view into EDXL-SitRep XML wrapped in an EDXL Distribution Element, also marked as `Exercise`.

`packages/core/src/handoff/tables.ts` contains fixed lookup tables for incident type to CAP category, severity to CAP severity/urgency/certainty, incident labels, and recommended routing.

`packages/core/src/handoff/xml.ts` provides dependency-free XML escaping, element creation, and indentation helpers.

`packages/core/test/pipeline.test.ts` verifies flood extraction, schema validation, fallback behavior on invalid LLM output, and duplicate detection.

`packages/core/test/safety.test.ts` verifies safe replies pass, unsafe replies are rewritten, empty input is rejected, and normalization redacts sensitive patterns.

`packages/core/test/security.test.ts` verifies onion hashing, onion encryption/decryption, HMAC body signatures, and signed operator session tokens.

`packages/core/test/handoff.test.ts` verifies DSTRS JSON, CAP-CP XML, XML escaping, EDXL-SitRep XML, and format dispatch.

## `packages/db/`

This package owns SQLite storage, Drizzle schema definitions, idempotent migrations, seed data, fixtures, and repository functions.

`packages/db/package.json` declares the `@dstrs/db` package and dependencies on config, core, better-sqlite3, Drizzle ORM, and Zod.

`packages/db/drizzle.config.ts` is optional Drizzle Kit config for generated migrations later. The current runtime uses hand-written idempotent DDL instead.

`packages/db/src/index.ts` re-exports schema, client, repository, fixtures, and migration helpers.

`packages/db/src/client.ts` opens the SQLite database using `DATABASE_URL`, enables WAL mode and foreign keys, and creates the Drizzle database client. It rejects non-SQLite drivers for the current demo.

`packages/db/src/schema.ts` defines Drizzle tables for endpoint identities, sessions, messages, incidents, AI responses, handoff packets, agent runs, and system health rows.

`packages/db/src/migrate.ts` creates the SQLite tables and indexes if they do not exist. It also supports `--reset` by dropping all known tables first.

`packages/db/src/repo.ts` contains database operations used by the API: endpoint creation, session start/end, inbound message insertion, incident insertion, AI response insertion, agent run recording, incident/session/health/handoff queries, status updates, handoff saving, and incident row to handoff view mapping.

`packages/db/src/fixtures.ts` defines replay scenarios: flood, fire, quake voice, and flood duplicate. It also resolves bundled audio fixture paths.

`packages/db/src/seed.ts` migrates the database, upserts baseline health rows, and seeds one initial flood incident if no incidents exist.

`packages/db/fixtures/audio/quake-harbor.txt` is the mock transcript for the voice replay scenario.

`packages/db/fixtures/audio/quake-harbor.opus` is the bundled audio fixture used by the voice replay path. In mock STT, the sidecar text file supplies the transcript.

## `apps/api/`

This is the local Hono API server. It owns ingestion, processing, protected operator routes, replay injection, handoff export, and SSE events.

`apps/api/package.json` declares the `@dstrs/api` package and dependencies on Hono, the shared packages, and Zod.

`apps/api/src/index.ts` creates the Hono app, migrates the database at startup, exposes public health/demo routes, operator login, signed TerminalPhone service routes, replay injection, protected incident/session/handoff/health routes, and SSE live events. When run directly, it binds to `127.0.0.1` on `API_PORT`.

`apps/api/src/process.ts` is the single ingestion implementation used by both live TerminalPhone and replay. It ensures the endpoint/session, runs STT if needed, stores the message, runs triage, records the agent run, stores the incident and AI response, marks the message processed, queues a live reply when applicable, and broadcasts events.

`apps/api/src/middleware.ts` contains API auth middleware. TerminalPhone service routes require `x-dstrs-signature`; protected operator routes accept either a signed API session cookie or a bearer operator token.

`apps/api/src/sse.ts` keeps an in-memory set of SSE clients and broadcasts events to them.

`apps/api/test/api.test.ts` runs API end-to-end tests in replay mode with a temporary SQLite database. It checks health, replay, voice STT fixture path, auth, protected routes, CAP-CP export, and HMAC enforcement.

## `apps/worker/`

This is the live TerminalPhone seam reader and replay CLI package. In replay mode the worker mostly heartbeats. In live mode it watches the inbound JSONL file and forwards new entries to the API.

`apps/worker/package.json` declares the `@dstrs/worker` workspace package.

`apps/worker/src/index.ts` watches `TERMINAL_INBOUND_PATH` in live mode, parses new JSON lines, validates them with Zod, forwards text or audio reports to the API, and sends health heartbeats. In replay mode it disables live seam reading and only heartbeats.

`apps/worker/src/client.ts` signs requests to the API with the TerminalPhone service HMAC secret. It posts inbound messages and service heartbeats.

`apps/worker/src/replay.ts` is a CLI replay driver. It calls `/api/demo/replay` for all scenarios or one selected scenario and prints the resulting incident ID and reply preview.

## `apps/web/`

This is the Next.js operator dashboard. It acts as a browser-facing BFF: browser requests go to Next.js route handlers, and those handlers call the API using the operator bearer token.

`apps/web/package.json` declares the standalone Next.js app with React and React DOM dependencies.

`apps/web/.env.local.example` lists dashboard-side env values: API URL, operator token, operator password, and web session signing secret.

`apps/web/next.config.mjs` enables React strict mode.

`apps/web/tsconfig.json` is the web app TypeScript config. It includes DOM types, React JSX, Next.js plugin support, incremental typechecking, and the `@/*` path alias.

`apps/web/tsconfig.tsbuildinfo` is generated TypeScript incremental build metadata. It is not application logic.

`apps/web/next-env.d.ts` is generated by Next.js to provide Next-specific TypeScript references.

`apps/web/middleware.ts` redirects unauthenticated users away from `/`, `/dashboard`, and `/incidents` to `/login` if the dashboard cookie is missing.

`apps/web/lib/auth.ts` signs and verifies the dashboard session cookie using HMAC, creates new session values, and checks the operator password.

`apps/web/lib/dstrs.ts` is the dashboard server-side API client. It calls the Hono API with the operator bearer token, fetches incidents/health/demo status, updates incident status, exports handoffs, and triggers replay.

`apps/web/app/layout.tsx` defines global metadata and the root HTML/body layout.

`apps/web/app/globals.css` defines the dashboard visual system: dark colors, cards, tables, badges, buttons, login form, status dots, chips, and flash animation.

`apps/web/app/page.tsx` redirects `/` to `/dashboard`.

`apps/web/app/ui.tsx` contains shared UI helpers: top bar, severity badge, and severity sorting rank.

`apps/web/app/login/page.tsx` is the client-side login page. It posts the password to `/api/login`, shows an error on failure, and redirects to `/dashboard` on success.

`apps/web/app/dashboard/page.tsx` is the main dashboard server component. It fetches incidents, health, and demo status, computes summary counts, shows system health, and renders the live incident board.

`apps/web/app/dashboard/LiveBoard.tsx` is the client-side live incident table. It connects to the dashboard SSE proxy, refreshes when messages/incidents arrive, flashes new incidents, sorts by severity/time, and provides demo injection buttons.

`apps/web/app/dashboard/stream/route.ts` proxies the API SSE stream to the browser after verifying the web session cookie. The browser never talks directly to the Hono API.

`apps/web/app/incidents/[id]/page.tsx` is the incident detail page. It shows extracted fields, AI reply, operator briefing, source report, duplicate status, confidence, and the handoff viewer.

`apps/web/app/incidents/[id]/HandoffViewer.tsx` is a client component for switching between CAP-CP XML, EDXL-SitRep XML, and DSTRS JSON exports. It fetches the selected export through the web BFF and provides a download link.

`apps/web/app/api/login/route.ts` verifies the operator password and sets the signed dashboard session cookie.

`apps/web/app/api/logout/route.ts` deletes the dashboard session cookie and redirects to `/login`.

`apps/web/app/api/replay/route.ts` verifies the dashboard session cookie and proxies replay injection to the API.

`apps/web/app/api/export/[id]/route.ts` verifies the dashboard session cookie and proxies handoff export to the API with the correct content type.

## Current State Compared With The Planning Docs

The current code is more concrete than the original planning docs. Tailwind and shadcn are mentioned in older docs, but the current dashboard uses plain CSS and no shadcn components. The docs mention Next 16 in `_fill_manifest.md`, but the actual `apps/web/package.json` pins Next 15.1.3 and React 19.0.0. The progress file says tests pass and implementation is complete except manual Tor/live rehearsal; the source code supports that claim at a structural level.

## Security And Safety Boundaries

The dashboard is protected by a signed cookie on the web side and by a bearer token or API cookie on the API side. TerminalPhone service routes require a valid HMAC signature, and the API server binds to localhost when run directly. Raw `.onion` addresses are encrypted for callback storage and reduced to a hash for display.

The AI reply is not trusted directly. The model output must match a Zod schema, and the civilian reply is passed through deterministic safety rules before storage or live reply. Unsafe phrases are rewritten to a safe fallback.

## Data Stored By The Demo

The main SQLite tables are endpoint identities, disaster sessions, disaster messages, incident reports, AI responses, handoff packets, agent runs, and system health. Incident rows store extracted fields, source text, dedup status, operator summary, and JSON arrays for hazards, needs, and missing information.

## Generated Or Ignored Runtime Files

`node_modules/`, `.next/`, local `.env` files, SQLite database files, logs, coverage output, and `.terminalphone/` runtime seam files are intentionally ignored. They are created by install, build, test, dev server, database, or live bridge runs and are not source files.

## Technology Glossary

An API is an application programming interface. In this repo, "API" usually means the local HTTP server in `apps/api` that receives reports, stores data, and serves dashboard/export data.

BFF means backend-for-frontend. In this repo, the Next.js dashboard acts as a BFF because browser requests go to Next.js route handlers, and those route handlers call the Hono API with a server-side token.

Node.js is the JavaScript runtime used to run the API, worker, scripts, tests, and Next.js server code. This repo expects Node 24 or newer at the root.

TypeScript is JavaScript with static types. This repo uses strict TypeScript so many mistakes are caught before runtime.

npm workspaces let one repository contain multiple apps and packages that can depend on each other by workspace name, such as `@dstrs/core` and `@dstrs/db`.

ES modules are JavaScript's modern import/export module system. This repo uses `"type": "module"` and `import` syntax throughout the Node-side code.

Next.js is the web framework used by `apps/web`. It provides routing, server components, route handlers, middleware, and the development/production server for the dashboard.

React is the UI library used by Next.js to render dashboard components and client-side interactivity.

React Server Components are React components rendered on the server instead of in the browser. The dashboard page and incident detail page use them to fetch data before rendering HTML.

Route handlers are Next.js server endpoints under `app/api/**/route.ts`. They let the dashboard implement login, logout, replay, export, and SSE proxy routes.

Middleware is code that runs before a route handler or page. This repo uses Hono middleware for API auth and Next.js middleware for dashboard redirects.

React Strict Mode is a development setting that helps surface unsafe React patterns. The web app enables it in `next.config.mjs`.

JSX is the XML-like syntax used by React components. The dashboard `.tsx` files use JSX to describe UI.

The DOM is the browser's document object model. The web TypeScript config includes DOM types because client components run in a browser.

Hono is the lightweight HTTP framework used by `apps/api` to define API routes and middleware.

Zod is the runtime validation library used to validate environment variables, inbound API bodies, AI structured output, and worker seam events.

SQLite is the embedded database used for the demo. It stores data in a local file and does not need a separate database server.

better-sqlite3 is the Node.js SQLite driver used by the database package. It gives synchronous local access to the SQLite file.

Drizzle ORM is the database mapping library used to define table schemas and build typed SQLite queries.

Drizzle Kit is Drizzle's migration/code generation tool. This repo includes config for it, but the current runtime uses hand-written idempotent SQL migrations.

WAL means write-ahead logging. SQLite WAL mode improves local database reliability and concurrency by writing changes to a separate log before merging them into the main database.

Foreign keys are database constraints that connect rows in one table to rows in another table. The SQLite client enables them, although this schema mostly manages relationships at the application level.

Vitest is the test runner used for unit and API tests.

Server-Sent Events, or SSE, is a browser-compatible stream where the server can push events over one HTTP response. The dashboard uses it to refresh when messages and incidents arrive.

TerminalPhone is an external Bash-based press-to-talk/text tool over Tor hidden services. DSTRS does not replace its protocol; it adds a bridge seam so decrypted events can enter the app and safe replies can be sent back.

Tor hidden services provide `.onion` endpoints reachable through Tor. In this project, the `.onion` address is both caller identity and callback path.

JSONL means newline-delimited JSON. The TerminalPhone bridge writes one JSON object per line to the inbound seam so the worker can process events incrementally.

JSON is a text format for structured data. This repo uses it for API bodies, replay fixtures, AI output, database JSON columns, and DSTRS handoff packets.

XML is a tagged text format for structured documents. This repo uses XML for CAP-CP and EDXL-SitRep handoff exports.

FIFO means first-in-first-out named pipe. The outbound TerminalPhone seam uses a FIFO so DSTRS can queue replies for the bridge to read.

HMAC-SHA256 is a keyed hash used to prove a request body was signed by something that knows the shared secret. The worker and TerminalPhone service routes use it.

A bearer token is a secret value sent in an HTTP `Authorization` header. The dashboard server uses the operator bearer token to call protected API routes.

A signed cookie is a browser cookie with a cryptographic signature attached. The dashboard and API use signed cookies so users cannot forge operator sessions.

AES-256-GCM is the authenticated encryption mode used in this repo to encrypt stored `.onion` addresses. The TerminalPhone docs also mention AES-256-CBC with PBKDF2 for TerminalPhone's own wire encryption.

PBKDF2 and scrypt are key derivation functions. TerminalPhone uses PBKDF2 in its protocol context, while this repo uses scrypt to derive the local encryption key for `.onion` storage.

Opus is an audio codec used for compressed voice clips. The bundled `quake-harbor.opus` fixture represents a voice report.

STT means speech-to-text. It converts a voice/audio report into text before the incident extraction pipeline runs.

TTS means text-to-speech. It can convert the safe civilian reply into audio, but it is disabled by default in this demo.

LLM means large language model. In this repo it is used once per message to extract structured incident fields and draft a civilian reply, then deterministic code validates and filters the result.

OpenAI-compatible adapters are optional hosted integrations for LLM, STT, and TTS. The default mock adapters let the repo run offline without API keys.

HTTP is the request/response protocol used by the API server, dashboard route handlers, replay driver, and hosted AI adapters.

CAP-CP is the Canadian Profile of the Common Alerting Protocol. DSTRS exports CAP-compatible XML for demo handoff, always marked `Exercise` and never sent to production alerting.

CAP 1.2 is the base Common Alerting Protocol XML standard that CAP-CP profiles for Canadian alerting use. The CAP-CP exporter creates CAP 1.2-compatible XML.

EDXL-SitRep is an OASIS emergency-management situation report format. DSTRS wraps it in an EDXL Distribution Element for a standards-based emergency/defence handoff shape.

An EDXL Distribution Element is the wrapper format used to carry emergency data payloads. In this repo it wraps the EDXL-SitRep situation report.

OASIS is a standards organization that publishes emergency data standards such as EDXL-SitRep.

NIEM is the National Information Exchange Model, a data exchange model used in public safety and emergency-management contexts. The planning docs mention it as part of the EDXL-SitRep credibility story.

DSTRS JSON is the internal simple handoff format for consumers that do not need CAP-CP or EDXL-SitRep XML.

Bash is the shell language used by the TerminalPhone bridge script. The bridge exists because the upstream TerminalPhone tool is also Bash-based.

CLI means command-line interface. `apps/worker/src/replay.ts` and `scripts/terminalphone-bridge.sh` expose command-line ways to drive the demo.

tsx is a development runner that executes TypeScript files directly without a manual build step.

concurrently is a development utility that runs the API, worker, and web commands at the same time from `npm run dev`.

Tailwind CSS and shadcn/ui are mentioned in older planning docs, but the current implementation does not use them. The dashboard is styled with plain CSS in `apps/web/app/globals.css`.
