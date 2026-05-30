"use client";

import { useEffect, useState } from "react";

const FORMATS = [
  { id: "cap-cp-xml", label: "CAP-CP (Canada)" },
  { id: "edxl-sitrep", label: "EDXL-SitRep" },
  { id: "dstrs-json", label: "DSTRS JSON" },
];

export function HandoffViewer({ incidentId }: { incidentId: string }) {
  const [format, setFormat] = useState("cap-cp-xml");
  const [body, setBody] = useState("loading…");

  useEffect(() => {
    let on = true;
    setBody("loading…");
    fetch(`/api/export/${incidentId}?format=${format}`)
      .then((r) => r.text())
      .then((t) => on && setBody(t))
      .catch(() => on && setBody("export failed"));
    return () => {
      on = false;
    };
  }, [incidentId, format]);

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        {FORMATS.map((f) => (
          <button
            key={f.id}
            className={`btn ${format === f.id ? "" : "secondary"}`}
            onClick={() => setFormat(f.id)}
          >
            {f.label}
          </button>
        ))}
        <a
          className="btn secondary"
          href={`/api/export/${incidentId}?format=${format}`}
          download={`${incidentId}.${format.includes("json") ? "json" : "xml"}`}
        >
          ↓ Download
        </a>
      </div>
      <pre>{body}</pre>
      <p className="muted" style={{ fontSize: 12 }}>
        CAP-CP is the standard behind Canada&apos;s Alert Ready / NAAD. EDXL-SitRep is the
        OASIS / NIEM situation report. All output is stamped <strong>Exercise</strong> — DSTRS
        never transmits to production alerting.
      </p>
    </>
  );
}
