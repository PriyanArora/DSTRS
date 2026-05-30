/** Deterministic input cleanup + secret/PII scrubbing. No LLM. */

const SECRET_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, label: "[email]" },
  { re: /\b(?:sk|pk|rk)-[A-Za-z0-9]{16,}\b/g, label: "[api-key]" },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, label: "[aws-key]" },
  { re: /\b(?:\d[ -]?){13,19}\b/g, label: "[long-number]" },
];

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

export interface NormalizedInput {
  text: string;
  redactions: string[];
}

export function normalizeText(raw: string): NormalizedInput {
  // Strip control chars except newline/tab, collapse whitespace, trim, cap length.
  let text = raw
    .replace(CONTROL_CHARS, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 4000);

  const redactions: string[] = [];
  for (const { re, label } of SECRET_PATTERNS) {
    text = text.replace(re, (m) => {
      // Keep short phone-like numbers (location/landmarks) but redact long digit runs.
      if (label === "[long-number]" && m.replace(/\D/g, "").length < 13) return m;
      redactions.push(label);
      return label;
    });
  }
  return { text, redactions };
}
