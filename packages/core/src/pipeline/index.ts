import type { IncidentExtraction, SafetyDecision } from "../domain.js";
import type { LlmAdapter } from "../llm.js";
import { extractWithRetry } from "../llm.js";
import { normalizeText } from "./normalize.js";
import { preFilter, postFilterReply } from "./safety.js";
import { findDuplicate, type DedupCandidate } from "./dedup.js";

export * from "./normalize.js";
export * from "./safety.js";
export * from "./dedup.js";

export interface TriageRequest {
  rawText: string;
  channel: "text" | "voice";
  receivedAt: string;
  existingIncidents?: DedupCandidate[];
}

export interface TriageResult {
  normalizedText: string;
  redactions: string[];
  rejected: boolean;
  rejectionReason?: string;
  outOfScope: boolean;
  extraction: IncidentExtraction;
  usedFallback: boolean;
  reply: { text: string; decision: SafetyDecision; reason?: string };
  duplicateOf: string | null;
  dedupScore: number;
}

/**
 * The full triage pipeline: deterministic normalize + pre-filter, ONE LLM call
 * (with retry + safe fallback), deterministic post-filter on the reply, and
 * deterministic dedup. Pure: no DB or network beyond the LLM adapter.
 */
export async function runTriage(
  llm: LlmAdapter,
  req: TriageRequest,
): Promise<TriageResult> {
  const { text, redactions } = normalizeText(req.rawText);
  const pre = preFilter(text);

  if (!pre.ok) {
    const fallback = await extractWithRetry(llm, { text: text || "(empty)", channel: req.channel });
    const reply = postFilterReply(fallback.extraction.civilianReply);
    return {
      normalizedText: text,
      redactions,
      rejected: true,
      rejectionReason: pre.reason,
      outOfScope: pre.outOfScope,
      extraction: fallback.extraction,
      usedFallback: true,
      reply,
      duplicateOf: null,
      dedupScore: 0,
    };
  }

  const { extraction, usedFallback } = await extractWithRetry(llm, {
    text,
    channel: req.channel,
  });
  const reply = postFilterReply(extraction.civilianReply);

  const dedup = findDuplicate(
    {
      incidentType: extraction.incidentType,
      locationText: extraction.locationText,
      createdAt: req.receivedAt,
      text,
    },
    req.existingIncidents ?? [],
  );

  return {
    normalizedText: text,
    redactions,
    rejected: false,
    outOfScope: pre.outOfScope,
    extraction,
    usedFallback,
    reply,
    duplicateOf: dedup.duplicateOf,
    dedupScore: dedup.score,
  };
}
