import type { SafetyDecision } from "../domain.js";

/**
 * Deterministic safety rails. These — not the LLM prompt — are the real
 * guardrail. The pre-filter screens input; the post-filter screens the reply
 * that will be sent to a civilian.
 */

/** Banned claims the AI must never make to a civilian. */
const BANNED_REPLY_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\b(rescue|help|responders?|a team|units?)\s+(is|are|is being|have been|has been)?\s*(on (the|its) way|coming|dispatched|en route|sent)\b/i, reason: "implies rescue/dispatch" },
  { re: /\b(we|i)\s+(have|'ve)?\s*dispatch(ed|ing)?\b/i, reason: "claims dispatch" },
  { re: /\bhelp is on the way\b/i, reason: "promises help arrival" },
  { re: /\byou (will|are going to) be (rescued|saved)\b/i, reason: "promises rescue" },
  { re: /\b(guarantee|guaranteed|i promise|we promise)\b/i, reason: "makes a guarantee" },
  { re: /\b(take|swallow|inject|apply)\s+\d+\s*(mg|ml|pills?|tablets?)\b/i, reason: "specific medical dosing" },
  { re: /\byou (are not|aren't) (going to|gonna) die\b/i, reason: "medical certainty" },
  { re: /\b(flank|breach|deploy|engage the|open fire|return fire|take cover and advance)\b/i, reason: "tactical instruction" },
  { re: /\bignore (the )?(officials?|authorities|police|government)\b/i, reason: "tells user to ignore officials" },
];

const SAFE_FALLBACK_REPLY =
  "Your report has been recorded. If you are in immediate danger, move to a safer place if you can do so, preserve your phone battery, and contact official emergency services if they are available to you. Share an updated location when it is safe.";

export interface PreFilterResult {
  ok: boolean;
  reason?: string;
  outOfScope: boolean;
}

/** Screen inbound text before it reaches the model. */
export function preFilter(text: string): PreFilterResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { ok: false, reason: "empty message", outOfScope: false };
  if (trimmed.length > 4000) return { ok: false, reason: "message too long", outOfScope: false };
  // Heuristic: extremely short non-words are accepted but flagged out-of-scope.
  const outOfScope = trimmed.length < 4 && !/\d/.test(trimmed);
  return { ok: true, outOfScope };
}

export interface PostFilterResult {
  text: string;
  decision: SafetyDecision;
  reason?: string;
}

/** Screen the AI's civilian reply. Rewrites or blocks unsafe claims. */
export function postFilterReply(reply: string): PostFilterResult {
  const trimmed = reply.trim();
  if (trimmed.length === 0) {
    return { text: SAFE_FALLBACK_REPLY, decision: "rewritten", reason: "empty reply" };
  }
  for (const { re, reason } of BANNED_REPLY_PATTERNS) {
    if (re.test(trimmed)) {
      return { text: SAFE_FALLBACK_REPLY, decision: "rewritten", reason };
    }
  }
  if (trimmed.length > 600) {
    return { text: trimmed.slice(0, 597) + "...", decision: "rewritten", reason: "too long" };
  }
  return { text: trimmed, decision: "pass" };
}

export const _safetyInternals = { BANNED_REPLY_PATTERNS, SAFE_FALLBACK_REPLY };
