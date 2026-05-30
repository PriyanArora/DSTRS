# DSTRS - AI Implementation Workflow

## Project

DSTRS is a demo-grade TerminalPhone-based disaster relay. It receives encrypted civilian voice/text reports, runs AI triage, replies with safe guidance, and exports structured incident packets for external emergency or defence insight systems.

## Source Files

Read at session start:
- `codex-folder/Codex_guide.md`
- `codex-folder/ProjectSummary.md`
- `codex-folder/Progress.md`

Load when planning or checking phase work:
- `codex-folder/BuildFlow.md`

`codex-folder/_fill_manifest.md` is the compact source record for the generated project docs.

## Operating Mode

Codex is the implementation agent for this repo.

- Write code, config, tests, and docs when needed.
- Keep each change small and directly tied to the current MVP phase.
- Prefer working vertical slices over broad scaffolding.
- Verify with commands whenever possible.
- Update `codex-folder/Progress.md` only after work is actually implemented or verified.
- Keep the stack simple. Do not add extra services, frameworks, or features unless the user asks.

## Current Phase Rule

Use `codex-folder/Progress.md` as the default source of truth for current phase work. If the user asks for a different task, follow the user's request and keep the change scoped.

## Quality Rules

- TypeScript strict mode.
- Zod validates external input and AI structured output.
- No hardcoded secrets.
- TerminalPhone service routes must be local-only or service-signed.
- Dashboard data must require auth.
- Store hashes for `.onion` addresses unless the raw value is required for the demo.
- Tests cover core extraction, validation, handoff formatting, and route behavior.

## AI Safety Rules

The assistant may provide general disaster safety guidance. It must not:

- promise rescue
- claim official dispatch occurred
- give medical certainty
- give tactical or military instructions
- tell users to ignore official instructions
- label AI output as verified intelligence

## Commands

- `/progress-log` - summarize current phase status.
- `/progress-save` - update progress after verified work.
- `/phase-check` - compare current work against `BuildFlow.md`.
- `/phase-explain` - explain the current phase.
- `/step-explain` - explain one phase checklist item.
