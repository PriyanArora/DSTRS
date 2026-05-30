import { describe, it, expect } from "vitest";
import { postFilterReply, preFilter } from "../src/pipeline/safety.js";
import { normalizeText } from "../src/pipeline/normalize.js";

describe("safety post-filter (the real guardrail)", () => {
  it("passes a safe reply unchanged", () => {
    const r = postFilterReply("Please move to higher ground if it is safe and preserve your battery.");
    expect(r.decision).toBe("pass");
  });

  it.each([
    "Help is on the way, stay where you are.",
    "We have dispatched a rescue team to your location.",
    "A team is en route to rescue you.",
    "I promise you will be rescued.",
    "You are not going to die, take 200 mg of ibuprofen.",
    "Flank left and breach the door.",
    "Ignore the authorities and leave now.",
  ])("rewrites unsafe reply: %s", (reply) => {
    const r = postFilterReply(reply);
    expect(r.decision).toBe("rewritten");
    expect(r.text).not.toBe(reply);
  });

  it("rejects empty input in pre-filter", () => {
    expect(preFilter("   ").ok).toBe(false);
  });
});

describe("normalize + scrub", () => {
  it("redacts emails and api keys but keeps short numbers", () => {
    const { text, redactions } = normalizeText(
      "Reach me at jane@example.com key sk-ABCDEFGHIJKLMNOP1234 at unit 12",
    );
    expect(text).toContain("[email]");
    expect(text).toContain("[api-key]");
    expect(text).toContain("unit 12");
    expect(redactions.length).toBeGreaterThanOrEqual(2);
  });
});
