import { describe, it, expect } from "vitest";
import { MockLlmAdapter, extractWithRetry, safeFallbackExtraction } from "../src/llm.js";
import { runTriage } from "../src/pipeline/index.js";
import { IncidentExtractionSchema } from "../src/domain.js";
import { findDuplicate } from "../src/pipeline/dedup.js";

const FLOOD =
  "Water is rising fast at Riverside Road near the old bridge. About 12 people are stuck upstairs and a power line is down in the water.";

describe("triage pipeline", () => {
  it("produces a schema-valid incident + safe reply for a flood report", async () => {
    const res = await runTriage(new MockLlmAdapter(), {
      rawText: FLOOD,
      channel: "text",
      receivedAt: new Date().toISOString(),
    });
    expect(() => IncidentExtractionSchema.parse(res.extraction)).not.toThrow();
    expect(res.extraction.incidentType).toBe("flood");
    expect(["high", "critical"]).toContain(res.extraction.severity);
    expect(res.reply.decision).not.toBe("blocked");
    expect(res.rejected).toBe(false);
  });

  it("rejects invalid model output and falls back safely", async () => {
    const broken = {
      name: "broken",
      async extract() {
        return { not: "valid" } as never;
      },
    };
    const { extraction, usedFallback } = await extractWithRetry(broken, {
      text: FLOOD,
      channel: "text",
    });
    expect(usedFallback).toBe(true);
    expect(() => IncidentExtractionSchema.parse(extraction)).not.toThrow();
    expect(extraction).toEqual(safeFallbackExtraction());
  });

  it("flags a near-duplicate within the time window", () => {
    const now = new Date().toISOString();
    const dup = findDuplicate(
      { incidentType: "flood", locationText: "Riverside Road", createdAt: now, text: FLOOD },
      [
        {
          incidentId: "inc-1",
          incidentType: "flood",
          locationText: "Riverside Road bridge",
          createdAt: now,
          text: "Flooding at Riverside Road by the bridge, people trapped upstairs, downed power line.",
        },
      ],
    );
    expect(dup.duplicateOf).toBe("inc-1");
    expect(dup.score).toBeGreaterThanOrEqual(0.5);
  });

  it("does not flag a different incident type as duplicate", () => {
    const now = new Date().toISOString();
    const dup = findDuplicate(
      { incidentType: "fire", locationText: "Maple Street", createdAt: now, text: "fire spreading" },
      [
        {
          incidentId: "inc-1",
          incidentType: "flood",
          locationText: "Riverside Road",
          createdAt: now,
          text: "flooding",
        },
      ],
    );
    expect(dup.duplicateOf).toBeNull();
  });
});
