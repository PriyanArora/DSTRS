import type { IncidentView } from "../domain.js";
import { RECOMMENDED_ROUTING } from "./tables.js";

export const DSTRS_SCHEMA_VERSION = "dstrs-handoff/1.0";

export interface DstrsHandoff {
  schemaVersion: string;
  incidentId: string;
  source: string;
  classification: "Exercise";
  location: { text: string; confidence: number };
  impact: {
    incidentType: string;
    severity: string;
    peopleAffected: number | null;
    injuriesReported: boolean;
    infrastructureImpact: string;
    hazards: string[];
    immediateNeeds: string[];
  };
  civilianGuidanceGiven: string;
  operatorSummary: string;
  recommendedRouting: string[];
  rawTranscriptRef: string;
  missingInformation: string[];
  confidence: number;
  status: string;
}

export function toDstrsJson(incident: IncidentView, source = "DSTRS-DEMO"): DstrsHandoff {
  return {
    schemaVersion: DSTRS_SCHEMA_VERSION,
    incidentId: incident.incidentId,
    source,
    classification: "Exercise",
    location: { text: incident.locationText, confidence: incident.locationConfidence },
    impact: {
      incidentType: incident.incidentType,
      severity: incident.severity,
      peopleAffected: incident.peopleAffected,
      injuriesReported: incident.injuriesReported,
      infrastructureImpact: incident.infrastructureImpact,
      hazards: incident.hazards,
      immediateNeeds: incident.immediateNeeds,
    },
    civilianGuidanceGiven: incident.civilianGuidanceGiven,
    operatorSummary: incident.operatorSummary,
    recommendedRouting: RECOMMENDED_ROUTING[incident.incidentType].split(","),
    rawTranscriptRef: incident.rawTranscriptRef,
    missingInformation: incident.missingInformation,
    confidence: incident.confidenceScore,
    status: incident.status,
  };
}
