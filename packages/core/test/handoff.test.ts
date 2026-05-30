import { describe, it, expect } from "vitest";
import type { IncidentView } from "../src/domain.js";
import { renderHandoff, toCapCpXml, toEdxlSitRepXml, toDstrsJson } from "../src/handoff/index.js";

const incident: IncidentView = {
  incidentId: "inc-123",
  sessionId: "sess-1",
  createdAt: "2026-05-30T12:00:00.000Z",
  incidentType: "flood",
  severity: "critical",
  locationText: "Riverside Road",
  locationConfidence: 0.6,
  peopleAffected: 12,
  injuriesReported: true,
  infrastructureImpact: "Downed power line in water",
  immediateNeeds: ["evacuation", "medical assistance"],
  hazards: ["rising water", "electrical hazard"],
  missingInformation: ["precise location"],
  confidenceScore: 0.7,
  civilianGuidanceGiven: "Move to higher ground if safe & preserve battery.",
  operatorSummary: "Flood near Riverside Road; 12 people trapped; injuries reported.",
  rawTranscriptRef: "message:m-1",
  status: "new",
};

describe("handoff exporters", () => {
  it("DSTRS JSON is always Exercise and maps fields", () => {
    const j = toDstrsJson(incident);
    expect(j.classification).toBe("Exercise");
    expect(j.impact.peopleAffected).toBe(12);
    expect(j.recommendedRouting).toContain("evacuation-coordination");
  });

  it("CAP-CP XML is valid CAP 1.2, Exercise, derived severity", () => {
    const xml = toCapCpXml(incident);
    expect(xml).toContain('xmlns="urn:oasis:names:tc:emergency:cap:1.2"');
    expect(xml).toContain("<status>Exercise</status>");
    expect(xml).toContain("<category>Met</category>");
    expect(xml).toContain("<urgency>Immediate</urgency>");
    expect(xml).toContain("<severity>Extreme</severity>");
    expect(xml).toContain("<language>en-CA</language>");
    // operator free-text must be escaped, never break the XML
    expect(xml).toContain("Riverside Road");
  });

  it("escapes XML special characters in free text", () => {
    const xml = toCapCpXml({ ...incident, locationText: "Main & 5th <hospital>" });
    expect(xml).toContain("Main &amp; 5th &lt;hospital&gt;");
    expect(xml).not.toContain("<hospital>");
  });

  it("EDXL-SitRep is an EDXL-DE payload, Exercise status", () => {
    const xml = toEdxlSitRepXml(incident);
    expect(xml).toContain("EDXLDistribution");
    expect(xml).toContain("<sitrep:SitRepStatus>Exercise</sitrep:SitRepStatus>");
    expect(xml).toContain("<sitrep:IncidentName>Flooding</sitrep:IncidentName>");
  });

  it("renderHandoff dispatches by format", () => {
    expect(renderHandoff("dstrs-json", incident).contentType).toBe("application/json");
    expect(renderHandoff("cap-cp-xml", incident).contentType).toBe("application/xml");
    expect(renderHandoff("edxl-sitrep", incident).payload).toContain("SituationReport");
  });
});
