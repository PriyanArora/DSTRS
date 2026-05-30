import type { IncidentView } from "../domain.js";
import { CAP_CATEGORY, CAP_SEVERITY, EVENT_LABEL } from "./tables.js";
import { esc, el } from "./xml.js";

/**
 * CAP-CP (Canadian Profile of the Common Alerting Protocol) export.
 * A valid CAP-CP message is also a valid CAP 1.2 message. Demo output is
 * ALWAYS status=Exercise and scope=Private; DSTRS never transmits to NAAD.
 *
 * Spec context: https://www.publicsafety.gc.ca/cnt/mrgnc-mngmnt/mrgnc-prprdnss/npas/clf-en.aspx
 */
export function toCapCpXml(incident: IncidentView, sender = "dstrs-demo@local"): string {
  const cap = CAP_SEVERITY[incident.severity];
  const category = CAP_CATEGORY[incident.incidentType];
  const event = EVENT_LABEL[incident.incidentType];
  const sent = toCapTime(incident.createdAt);

  const parameters = [
    capParam("layer:DSTRS:1.0:confidence", incident.confidenceScore.toFixed(2)),
    capParam("layer:DSTRS:1.0:peopleAffected", incident.peopleAffected === null ? "unknown" : String(incident.peopleAffected)),
    capParam("layer:DSTRS:1.0:injuriesReported", String(incident.injuriesReported)),
  ].join("\n      ");

  const instruction = incident.civilianGuidanceGiven;
  const description = [
    incident.operatorSummary,
    incident.infrastructureImpact ? `Infrastructure: ${incident.infrastructureImpact}` : "",
    incident.hazards.length ? `Hazards: ${incident.hazards.join(", ")}` : "",
    incident.immediateNeeds.length ? `Immediate needs: ${incident.immediateNeeds.join(", ")}` : "",
    incident.missingInformation.length ? `Missing: ${incident.missingInformation.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  ${el("identifier", incident.incidentId)}
  ${el("sender", sender)}
  ${el("sent", sent)}
  <status>Exercise</status>
  <msgType>Alert</msgType>
  <source>DSTRS</source>
  <scope>Private</scope>
  <code>profile:CAP-CP:1.0</code>
  <info>
    <language>en-CA</language>
    ${el("category", category)}
    ${el("event", event)}
    ${el("urgency", cap.urgency)}
    ${el("severity", cap.severity)}
    ${el("certainty", cap.certainty)}
    ${parameters}
    ${el("senderName", "DSTRS Disaster Relay (Demo)")}
    ${el("headline", `${event} report (${incident.severity})`)}
    ${el("description", description)}
    ${el("instruction", instruction)}
    <area>
      ${el("areaDesc", incident.locationText || "Unspecified")}
    </area>
  </info>
</alert>`;
}

function capParam(name: string, value: string): string {
  return `<parameter>\n        <valueName>${esc(name)}</valueName>\n        <value>${esc(value)}</value>\n      </parameter>`;
}

/** CAP requires dateTime with timezone offset, e.g. 2026-05-30T12:00:00-00:00. */
function toCapTime(iso: string): string {
  const d = new Date(iso);
  const t = Number.isNaN(d.getTime()) ? new Date() : d;
  return t.toISOString().replace(/\.\d{3}Z$/, "-00:00");
}
