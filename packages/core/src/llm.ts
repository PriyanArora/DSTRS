import { z } from "zod";
import type { AppConfig } from "@dstrs/config";
import { IncidentExtractionSchema, type IncidentExtraction } from "./domain.js";

export interface TriageInput {
  text: string;
  channel: "text" | "voice";
}

export interface LlmAdapter {
  readonly name: string;
  extract(input: TriageInput): Promise<IncidentExtraction>;
}

const SYSTEM_PROMPT = `You are DSTRS, a disaster-intake triage assistant for a demo civil-to-emergency bridge.
You receive one civilian disaster report (text or voice transcript). Return ONLY a JSON object matching the schema.

Extraction rules:
- Infer incidentType, severity, location, people affected, injuries, infrastructure impact, hazards, immediate needs, and what information is still missing.
- severity: critical (life threat now), high, moderate, low, or unknown.
- Be conservative: if unsure, lower confidenceScore and add to missingInformation.

civilianReply rules (a short, calm, safe message to the civilian):
- You MAY advise moving away from immediate danger, preserving battery, avoiding floodwater/fire/downed wires, sharing location if safe, and contacting official emergency services if available.
- You MUST NOT promise rescue, claim help/dispatch is on the way, give medical certainty, give tactical/military instructions, or tell them to ignore officials.
- Keep it under 3 sentences.

operatorSummary: one or two factual sentences for an operator dashboard.`;

/** Offline, deterministic heuristic extractor. Runs with no API key. */
export class MockLlmAdapter implements LlmAdapter {
  readonly name = "mock-llm";

  async extract(input: TriageInput): Promise<IncidentExtraction> {
    const t = input.text.toLowerCase();
    const has = (...words: string[]) => words.some((w) => t.includes(w));

    const waterRising = has("water") && has("rising", "rise", "submerg", "overflow", "current");
    let incidentType: IncidentExtraction["incidentType"] = "other";
    if (has("flood", "flooding") || waterRising) incidentType = "flood";
    else if (has("fire", "smoke", "burning", "wildfire")) incidentType = "fire";
    else if (has("earthquake", "quake", "tremor", "aftershock")) incidentType = "earthquake";
    else if (has("hurricane", "tornado", "cyclone", "storm")) incidentType = "storm";
    else if (has("collapse", "building down", "rubble", "trapped under")) incidentType = "structural_collapse";
    else if (has("chemical", "gas leak", "toxic", "spill", "hazmat")) incidentType = "hazmat";
    else if (has("blackout", "no electricity", "no power", "power outage", "lost power", "power is out")) incidentType = "power_outage";
    else if (has("no water", "water shortage", "drinking water")) incidentType = "water_shortage";
    else if (has("shooting", "gunman", "attack", "violence")) incidentType = "violence";
    else if (has("missing", "can't find", "lost person")) incidentType = "missing_person";
    else if (has("injured", "bleeding", "unconscious", "heart attack", "medical")) incidentType = "medical";

    const injuriesReported = has("injured", "hurt", "bleeding", "unconscious", "wounded", "trapped");
    let severity: IncidentExtraction["severity"] = "moderate";
    if (has("dying", "trapped", "drowning", "not breathing", "critical", "many people", "children")) severity = "critical";
    else if (injuriesReported || has("urgent", "rising fast", "spreading", "danger")) severity = "high";
    else if (has("minor", "small", "contained", "safe for now")) severity = "low";

    const peopleMatch = input.text.match(/\b(\d{1,5})\s*(people|persons|residents|families|civilians|kids|children)\b/i);
    const peopleAffected = peopleMatch ? Math.min(Number(peopleMatch[1]), 1_000_000) : null;

    const locMatch = input.text.match(/\b(?:at|near|in|on)\s+([A-Z0-9][\w'\- ]{2,40})/);
    const locationText = locMatch?.[1]?.trim() ?? "unspecified";
    const locationConfidence = locMatch ? 0.6 : 0.2;

    const hazards: string[] = [];
    if (incidentType === "flood") hazards.push("rising water", "possible electrical hazard");
    if (incidentType === "fire") hazards.push("smoke inhalation", "fire spread");
    if (incidentType === "hazmat") hazards.push("toxic exposure");
    if (incidentType === "structural_collapse") hazards.push("unstable structure");

    const immediateNeeds: string[] = [];
    if (injuriesReported) immediateNeeds.push("medical assistance");
    if (incidentType === "flood" || incidentType === "fire") immediateNeeds.push("evacuation");
    if (incidentType === "water_shortage") immediateNeeds.push("drinking water");
    if (immediateNeeds.length === 0) immediateNeeds.push("situation assessment");

    const missingInformation: string[] = [];
    if (locationConfidence < 0.5) missingInformation.push("precise location");
    if (peopleAffected === null) missingInformation.push("number of people affected");

    const civilianReply =
      severity === "critical"
        ? "I've recorded your report. If you can do so safely, move away from immediate danger and toward higher, open ground, and keep your phone battery preserved. If official emergency services are reachable, please contact them too."
        : "Thank you, your report has been recorded. Stay away from any immediate hazards, keep your phone on if it's safe, and share an updated location when you can. Contact official emergency services if they are available to you.";

    const operatorSummary = `${incidentType.replace(/_/g, " ")} reported${
      locationText !== "unspecified" ? ` near ${locationText}` : ""
    }; severity ${severity}${injuriesReported ? "; injuries reported" : ""}.`;

    const draft: IncidentExtraction = {
      incidentType,
      severity,
      locationText,
      locationConfidence,
      peopleAffected,
      injuriesReported,
      infrastructureImpact:
        incidentType === "power_outage"
          ? "Power infrastructure affected"
          : incidentType === "structural_collapse"
            ? "Structural damage reported"
            : "Not clearly reported",
      immediateNeeds,
      hazards,
      missingInformation,
      confidenceScore: locationConfidence < 0.5 ? 0.5 : 0.7,
      civilianReply,
      operatorSummary,
    };
    return IncidentExtractionSchema.parse(draft);
  }
}

/** Hosted OpenAI-compatible chat-completions adapter (JSON object response). */
export class OpenAiLlmAdapter implements LlmAdapter {
  readonly name: string;
  constructor(
    private readonly opts: { apiKey: string; model: string; baseUrl: string },
  ) {
    this.name = `openai:${opts.model}`;
  }

  async extract(input: TriageInput): Promise<IncidentExtraction> {
    const schema = zodToJsonHint();
    const res = await fetch(`${this.opts.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.opts.apiKey}`,
      },
      body: JSON.stringify({
        model: this.opts.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${SYSTEM_PROMPT}\n\nJSON shape:\n${schema}` },
          {
            role: "user",
            content: `Channel: ${input.channel}\nReport:\n${input.text}`,
          },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("LLM returned empty content");
    const json = JSON.parse(content) as unknown;
    return IncidentExtractionSchema.parse(json);
  }
}

function zodToJsonHint(): string {
  return JSON.stringify(
    {
      incidentType:
        "flood|fire|earthquake|storm|medical|structural_collapse|hazmat|power_outage|water_shortage|violence|missing_person|other",
      severity: "critical|high|moderate|low|unknown",
      locationText: "string",
      locationConfidence: "0..1",
      peopleAffected: "integer or null",
      injuriesReported: "boolean",
      infrastructureImpact: "string",
      immediateNeeds: ["string"],
      hazards: ["string"],
      missingInformation: ["string"],
      confidenceScore: "0..1",
      civilianReply: "string",
      operatorSummary: "string",
    },
    null,
    0,
  );
}

export function createLlmAdapter(cfg: AppConfig): LlmAdapter {
  if (cfg.LLM_PROVIDER === "openai" && cfg.LLM_API_KEY) {
    return new OpenAiLlmAdapter({
      apiKey: cfg.LLM_API_KEY,
      model: cfg.LLM_MODEL,
      baseUrl: cfg.LLM_BASE_URL,
    });
  }
  return new MockLlmAdapter();
}

/** Run an extraction with one retry, falling back to a safe minimal extraction. */
export async function extractWithRetry(
  adapter: LlmAdapter,
  input: TriageInput,
): Promise<{ extraction: IncidentExtraction; usedFallback: boolean }> {
  // Validate here too, so even a misbehaving adapter cannot leak invalid output.
  const attempt = async () =>
    IncidentExtractionSchema.parse(await adapter.extract(input));
  try {
    return { extraction: await attempt(), usedFallback: false };
  } catch {
    try {
      return { extraction: await attempt(), usedFallback: false };
    } catch {
      return { extraction: safeFallbackExtraction(), usedFallback: true };
    }
  }
}

export function safeFallbackExtraction(): IncidentExtraction {
  return IncidentExtractionSchema.parse({
    incidentType: "other",
    severity: "unknown",
    locationText: "unspecified",
    locationConfidence: 0,
    peopleAffected: null,
    injuriesReported: false,
    infrastructureImpact: "Not reported",
    immediateNeeds: ["situation assessment"],
    hazards: [],
    missingInformation: ["incident details could not be extracted"],
    confidenceScore: 0,
    civilianReply:
      "Your report has been received. If you are in immediate danger, move to a safer location if you can, and contact official emergency services if they are available to you.",
    operatorSummary: "Automated extraction failed; manual review required.",
  });
}

export const _internal = { SYSTEM_PROMPT, zodToJsonHint, schema: z };
