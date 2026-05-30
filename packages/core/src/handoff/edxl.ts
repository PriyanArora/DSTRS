import type { IncidentView } from "../domain.js";
import { EVENT_LABEL } from "./tables.js";
import { el, esc } from "./xml.js";

/**
 * EDXL-SitRep (OASIS Situation Reporting v1.0), wrapped in an EDXL-DE
 * Distribution Element. NIEM-compliant; the credible interchange for
 * defence / emergency-management consumers. Always SitRepStatus=Exercise.
 *
 * Spec: https://docs.oasis-open.org/emergency/edxl-sitrep/v1.0/edxl-sitrep-v1.0.html
 */
export function toEdxlSitRepXml(incident: IncidentView, sender = "DSTRS-DEMO"): string {
  const sent = new Date(incident.createdAt);
  const sentIso = Number.isNaN(sent.getTime()) ? new Date().toISOString() : sent.toISOString();
  const event = EVENT_LABEL[incident.incidentType];

  const reportContent = [
    el("ObservationText", incident.operatorSummary),
    el("PeopleAffected", incident.peopleAffected === null ? "unknown" : String(incident.peopleAffected)),
    el("InjuriesReported", String(incident.injuriesReported)),
    el("InfrastructureImpact", incident.infrastructureImpact),
    incident.hazards.length ? el("Hazards", incident.hazards.join("; ")) : "",
    incident.immediateNeeds.length ? el("ImmediateNeeds", incident.immediateNeeds.join("; ")) : "",
    incident.missingInformation.length ? el("MissingInformation", incident.missingInformation.join("; ")) : "",
    el("Confidence", incident.confidenceScore.toFixed(2)),
    el("RawTranscriptRef", incident.rawTranscriptRef),
  ]
    .filter(Boolean)
    .join("\n          ");

  return `<?xml version="1.0" encoding="UTF-8"?>
<EDXLDistribution xmlns="urn:oasis:names:tc:emergency:EDXL:DE:1.0"
                  xmlns:sitrep="urn:oasis:names:tc:emergency:EDXL:SitRep:1.0">
  ${el("distributionID", incident.incidentId)}
  ${el("senderID", sender)}
  ${el("dateTimeSent", sentIso)}
  <distributionStatus>Exercise</distributionStatus>
  <distributionType>Report</distributionType>
  <contentObject>
    <xmlContent>
      <embeddedXMLContent>
        <sitrep:SituationReport>
          <sitrep:SitRepType>Field Observation</sitrep:SitRepType>
          <sitrep:SitRepStatus>Exercise</sitrep:SitRepStatus>
          <sitrep:Originator>${esc(sender)}</sitrep:Originator>
          <sitrep:IncidentInformation>
            <sitrep:IncidentName>${esc(event)}</sitrep:IncidentName>
            <sitrep:IncidentLocation>${esc(incident.locationText || "Unspecified")}</sitrep:IncidentLocation>
          </sitrep:IncidentInformation>
          <sitrep:ReportContent>
            ${reportContent}
          </sitrep:ReportContent>
        </sitrep:SituationReport>
      </embeddedXMLContent>
    </xmlContent>
  </contentObject>
</EDXLDistribution>`;
}
