import { z } from "zod";

/** Controlled vocabularies. Kept small and mapped deterministically to CAP/EDXL. */
export const IncidentType = z.enum([
  "flood",
  "fire",
  "earthquake",
  "storm",
  "medical",
  "structural_collapse",
  "hazmat",
  "power_outage",
  "water_shortage",
  "violence",
  "missing_person",
  "other",
]);
export type IncidentType = z.infer<typeof IncidentType>;

export const Severity = z.enum(["critical", "high", "moderate", "low", "unknown"]);
export type Severity = z.infer<typeof Severity>;

export const IncidentStatus = z.enum([
  "new",
  "reviewing",
  "actioned",
  "duplicate",
  "closed",
]);
export type IncidentStatus = z.infer<typeof IncidentStatus>;

export const MessageDirection = z.enum(["inbound", "outbound"]);
export const MessageType = z.enum(["text", "voice"]);
export const ProcessingStatus = z.enum([
  "received",
  "transcribing",
  "processing",
  "processed",
  "failed",
]);

/**
 * Strict structured output contract for the single triage LLM call.
 * The model must return exactly this shape; anything else is rejected.
 */
export const IncidentExtractionSchema = z.object({
  incidentType: IncidentType,
  severity: Severity,
  locationText: z.string().max(300),
  locationConfidence: z.number().min(0).max(1),
  peopleAffected: z.number().int().min(0).max(1_000_000).nullable(),
  injuriesReported: z.boolean(),
  infrastructureImpact: z.string().max(500),
  immediateNeeds: z.array(z.string().max(140)).max(12),
  hazards: z.array(z.string().max(140)).max(12),
  missingInformation: z.array(z.string().max(140)).max(12),
  confidenceScore: z.number().min(0).max(1),
  civilianReply: z.string().min(1).max(600),
  operatorSummary: z.string().min(1).max(600),
});
export type IncidentExtraction = z.infer<typeof IncidentExtractionSchema>;

/** Normalized incident view consumed by the handoff exporters. */
export const IncidentViewSchema = z.object({
  incidentId: z.string(),
  sessionId: z.string(),
  createdAt: z.string(),
  incidentType: IncidentType,
  severity: Severity,
  locationText: z.string(),
  locationConfidence: z.number().min(0).max(1),
  peopleAffected: z.number().int().nullable(),
  injuriesReported: z.boolean(),
  infrastructureImpact: z.string(),
  immediateNeeds: z.array(z.string()),
  hazards: z.array(z.string()),
  missingInformation: z.array(z.string()),
  confidenceScore: z.number().min(0).max(1),
  civilianGuidanceGiven: z.string(),
  operatorSummary: z.string(),
  rawTranscriptRef: z.string(),
  status: IncidentStatus,
});
export type IncidentView = z.infer<typeof IncidentViewSchema>;

export const SafetyDecision = z.enum(["pass", "rewritten", "blocked"]);
export type SafetyDecision = z.infer<typeof SafetyDecision>;
