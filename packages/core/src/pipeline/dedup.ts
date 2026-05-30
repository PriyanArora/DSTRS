import type { IncidentType } from "../domain.js";

/** Deterministic near-duplicate detection. Not an LLM agent. */

export interface DedupCandidate {
  incidentId: string;
  incidentType: IncidentType;
  locationText: string;
  createdAt: string; // ISO
  text: string;
}

export interface DedupInput {
  incidentType: IncidentType;
  locationText: string;
  createdAt: string;
  text: string;
}

const TIME_WINDOW_MS = 30 * 60 * 1000; // 30 minutes

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export interface DedupResult {
  duplicateOf: string | null;
  score: number;
}

/** Returns the best-matching existing incident if it crosses the threshold. */
export function findDuplicate(input: DedupInput, candidates: DedupCandidate[]): DedupResult {
  const inTokens = tokens(input.text);
  const inLoc = tokens(input.locationText);
  const inTime = Date.parse(input.createdAt);

  let best: DedupResult = { duplicateOf: null, score: 0 };
  for (const c of candidates) {
    if (c.incidentType !== input.incidentType) continue;
    const dt = Math.abs(Date.parse(c.createdAt) - inTime);
    if (Number.isFinite(dt) && dt > TIME_WINDOW_MS) continue;

    const textSim = jaccard(inTokens, tokens(c.text));
    const locSim = jaccard(inLoc, tokens(c.locationText));
    // Same type + same time window already filtered above; weight location
    // heavily since paraphrased reports of one event share a place, not wording.
    const score = 0.4 * textSim + 0.6 * locSim;
    if (score > best.score) best = { duplicateOf: c.incidentId, score };
  }
  return best.score >= 0.42 ? best : { duplicateOf: null, score: best.score };
}
