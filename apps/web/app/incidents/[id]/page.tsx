import Link from "next/link";
import { notFound } from "next/navigation";
import { getIncident } from "@/lib/dstrs";
import { Topbar, SeverityBadge } from "../../ui";
import { HandoffViewer } from "./HandoffViewer";

export const dynamic = "force-dynamic";

interface View {
  civilianGuidanceGiven: string;
  operatorSummary: string;
}

export default async function IncidentDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getIncident(id);
  if (!data) notFound();
  const i = data.incident;
  const view = data.view as View;

  return (
    <>
      <Topbar />
      <div className="wrap grid" style={{ gap: 18 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="row">
            <Link href="/dashboard" className="btn secondary">← Board</Link>
            <h2 style={{ margin: 0 }}>{i.incidentType.replace(/_/g, " ")}</h2>
            <SeverityBadge severity={i.severity} />
            {i.dedupOfIncidentId && <span className="pill dup">duplicate</span>}
          </div>
          <span className="muted">{new Date(i.createdAt).toLocaleString()}</span>
        </div>

        <div className="grid cols-2">
          <div className="card">
            <h2>Extracted incident</h2>
            <div className="kv">
              <span className="k">Location</span>
              <span>{i.locationText || "unspecified"} <span className="muted">(conf {Math.round(i.locationConfidence * 100)}%)</span></span>
              <span className="k">People affected</span>
              <span>{i.peopleAffected ?? "unknown"}</span>
              <span className="k">Injuries</span>
              <span>{i.injuriesReported ? "yes" : "not reported"}</span>
              <span className="k">Infrastructure</span>
              <span>{i.infrastructureImpact || "—"}</span>
              <span className="k">Hazards</span>
              <span className="chips">{i.hazards.length ? i.hazards.map((h, k) => <span key={k} className="chip">{h}</span>) : "—"}</span>
              <span className="k">Immediate needs</span>
              <span className="chips">{i.immediateNeeds.map((n, k) => <span key={k} className="chip">{n}</span>)}</span>
              <span className="k">Missing info</span>
              <span className="chips">{i.missingInformation.length ? i.missingInformation.map((m, k) => <span key={k} className="chip">{m}</span>) : "—"}</span>
              <span className="k">Confidence</span>
              <span>{Math.round(i.confidenceScore * 100)}%</span>
              <span className="k">Status</span>
              <span>{i.status}</span>
            </div>
          </div>

          <div className="grid" style={{ gap: 18 }}>
            <div className="card">
              <h2>AI reply to civilian (safety-filtered)</h2>
              <p style={{ marginTop: 0 }}>{view.civilianGuidanceGiven || <span className="muted">—</span>}</p>
            </div>
            <div className="card">
              <h2>Operator briefing</h2>
              <p style={{ marginTop: 0 }}>{i.operatorSummary || view.operatorSummary || <span className="muted">—</span>}</p>
            </div>
            <div className="card">
              <h2>Source report</h2>
              <p style={{ marginTop: 0 }} className="muted">{i.sourceText || "—"}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <h2>Standards handoff packet (Exercise)</h2>
          <HandoffViewer incidentId={i.id} />
        </div>
      </div>
    </>
  );
}
