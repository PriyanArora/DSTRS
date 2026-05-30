import type { IncidentView } from "../domain.js";
import { toDstrsJson } from "./dstrs.js";
import { toCapCpXml } from "./capcp.js";
import { toEdxlSitRepXml } from "./edxl.js";

export * from "./dstrs.js";
export * from "./capcp.js";
export * from "./edxl.js";
export * from "./tables.js";

export type HandoffFormat = "dstrs-json" | "cap-cp-xml" | "edxl-sitrep";

export interface RenderedHandoff {
  format: HandoffFormat;
  contentType: string;
  payload: string;
}

export function renderHandoff(format: HandoffFormat, incident: IncidentView): RenderedHandoff {
  switch (format) {
    case "dstrs-json":
      return {
        format,
        contentType: "application/json",
        payload: JSON.stringify(toDstrsJson(incident), null, 2),
      };
    case "cap-cp-xml":
      return { format, contentType: "application/xml", payload: toCapCpXml(incident) };
    case "edxl-sitrep":
      return { format, contentType: "application/xml", payload: toEdxlSitRepXml(incident) };
  }
}
