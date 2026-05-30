import type { IncidentType, Severity } from "../domain.js";

/** Fixed, reproducible lookup tables. Output must never depend on model free-text. */

/** CAP <category> value per incident type (CAP 1.2 enumerations). */
export const CAP_CATEGORY: Record<IncidentType, string> = {
  flood: "Met",
  storm: "Met",
  fire: "Fire",
  earthquake: "Geo",
  structural_collapse: "Safety",
  hazmat: "CBRNE",
  power_outage: "Infra",
  water_shortage: "Infra",
  medical: "Health",
  violence: "Security",
  missing_person: "Rescue",
  other: "Other",
};

/** CAP severity/urgency/certainty derived from DSTRS severity. */
export const CAP_SEVERITY: Record<Severity, { severity: string; urgency: string; certainty: string }> = {
  critical: { severity: "Extreme", urgency: "Immediate", certainty: "Likely" },
  high: { severity: "Severe", urgency: "Expected", certainty: "Likely" },
  moderate: { severity: "Moderate", urgency: "Expected", certainty: "Possible" },
  low: { severity: "Minor", urgency: "Future", certainty: "Possible" },
  unknown: { severity: "Unknown", urgency: "Unknown", certainty: "Unknown" },
};

/** Human-readable event label per incident type. */
export const EVENT_LABEL: Record<IncidentType, string> = {
  flood: "Flooding",
  storm: "Severe Storm",
  fire: "Fire",
  earthquake: "Earthquake",
  structural_collapse: "Structural Collapse",
  hazmat: "Hazardous Materials Incident",
  power_outage: "Power Outage",
  water_shortage: "Water Shortage",
  medical: "Medical Emergency",
  violence: "Security Incident",
  missing_person: "Missing Person",
  other: "Unclassified Incident",
};

/** Suggested routing per incident type (internal recommendation only). */
export const RECOMMENDED_ROUTING: Record<IncidentType, string> = {
  flood: "flood-response,evacuation-coordination",
  storm: "weather-response,evacuation-coordination",
  fire: "fire-services",
  earthquake: "search-and-rescue,structural-engineering",
  structural_collapse: "search-and-rescue,structural-engineering",
  hazmat: "hazmat-team,public-health",
  power_outage: "utilities,infrastructure",
  water_shortage: "utilities,public-health",
  medical: "emergency-medical-services",
  violence: "law-enforcement",
  missing_person: "search-and-rescue,law-enforcement",
  other: "operations-review",
};
