# DSTRS - Handoff Standards (the "defence insight" on-ramp)

The original plan invented a JSON shape that integrates with nothing. To make "insights can be given as data to existing Canadian defence applications" **real and demo-credible**, DSTRS exports the same validated incident in three views. Mapping is deterministic — severity/urgency/certainty come from validated incident fields, never raw model text.

## 1. CAP-CP (Canadian Profile of the Common Alerting Protocol) — primary

- CAP-CP is the rule set + managed value lists for using CAP in Canada. A valid CAP-CP message **is** a valid CAP 1.2 message.
- It is the standard behind Canada's **National Public Alerting System** (Alert Ready), aggregated/disseminated by Pelmorex's **NAAD** system.
- Refs:
  - Canadian Profile of CAP (CAP-CP): https://www.publicsafety.gc.ca/cnt/mrgnc-mngmnt/mrgnc-prprdnss/npas/clf-en.aspx
  - National Public Alerting System: https://www.publicsafety.gc.ca/cnt/mrgnc-mngmnt/mrgnc-prprdnss/ntnl-pblc-lrtng-sstm-en.aspx
  - CAP-CP overview: https://npas.ca/cap-cp/

**Mapping (incident → CAP 1.2 / CAP-CP):**
- `alert/identifier` = `incidentId`; `sender` = DSTRS source id; `sent` = timestamp; `status` = `Exercise` (this is a demo — never `Actual`); `msgType` = `Alert`; `scope` = `Private`.
- `info/language` = `en-CA` (+ `fr-CA` when available — CAP-CP requires the language value).
- `info/category` from incident type (e.g. `Met`, `Fire`, `Safety`, `Rescue`, `Infra`, `Health`).
- `info/event` = short incident label; `urgency` / `severity` / `certainty` derived from the validated `severity` + `confidenceScore` (mapped through fixed tables, not free text).
- `info/area/areaDesc` = `locationText`; include geocode/circle when `locationConfidence` is high enough.
- `info/description` = operator summary; `info/instruction` = `civilianGuidanceGiven`.

> Demo guardrail: always emit `status=Exercise`. DSTRS produces valid CAP-CP; it does **not** transmit to production NAAD/Alert Ready.

## 2. EDXL-SitRep (OASIS Situation Reporting) — defence/EM consumers

- OASIS standard for situation reports, **NIEM-compliant**, carried as a payload of the EDXL Distribution Element (EDXL-DE). Used in US DoD/DHS emergency management; the credible "defence application" interchange.
- Refs:
  - Spec: https://docs.oasis-open.org/emergency/edxl-sitrep/v1.0/edxl-sitrep-v1.0.html
  - Standard page: https://www.oasis-open.org/standard/edxl-sitrep/
  - Reference serializers (Java, for field mapping): https://github.com/1stResponder/em-serializers

**Mapping (incident → EDXL-SitRep, wrapped in EDXL-DE):**
- `SitRepType` = `Field Observation`; `SitRepStatus` = `Exercise`.
- `Originator` = DSTRS; `IncidentInformation` = type + `locationText`.
- `ReportContent`: people affected, injuries, infrastructure impact, hazards, immediate needs, missing info.
- Attach `rawTranscriptRef` and `confidenceScore` as report metadata.

## 3. DSTRS JSON — internal/simple consumers

`schemaVersion`, `incidentId`, `source`, `classification`, `location`, `impact`, `civilianGuidanceGiven`, `operatorSummary`, `recommendedRouting`, `rawTranscriptRef`, `confidence`, `status`. This is the convenience view; CAP-CP and EDXL-SitRep are the interoperable ones.

## Implementation notes

- Build deterministic mappers in `packages/core`; unit-test the XML against the published CAP 1.2 / EDXL-SitRep schemas.
- Keep fixed lookup tables for type→category and severity→(urgency, severity, certainty) so output is reproducible and defensible.
- Never inject model free-text into XML control fields; only into description/instruction, escaped.
- Always stamp demo output as `Exercise`.
