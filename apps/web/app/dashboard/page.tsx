import { getIncidents, getHealth, getDemoStatus } from "@/lib/dstrs";
import { Topbar } from "../ui";
import { LiveBoard } from "./LiveBoard";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [incidents, health, demo] = await Promise.all([
    getIncidents(),
    getHealth(),
    getDemoStatus(),
  ]);

  const active = incidents.filter((i) => i.status !== "closed" && i.status !== "duplicate");
  const critical = incidents.filter((i) => i.severity === "critical").length;
  const dups = incidents.filter((i) => i.dedupOfIncidentId).length;
  const scenarios = (demo.scenarios as { id: string }[] | undefined) ?? [];

  return (
    <>
      <Topbar mode={String(demo.demoMode ?? "")} />
      <div className="wrap grid" style={{ gap: 18 }}>
        <div className="grid cols-3">
          <div className="card">
            <h2>Active incidents</h2>
            <div className="stat">{active.length}</div>
            <div className="stat-label">{incidents.length} total received</div>
          </div>
          <div className="card">
            <h2>Critical</h2>
            <div className="stat" style={{ color: "var(--critical)" }}>{critical}</div>
            <div className="stat-label">{dups} flagged as duplicates</div>
          </div>
          <div className="card">
            <h2>System health</h2>
            <div className="grid" style={{ gap: 4, marginTop: 4 }}>
              {health.length === 0 && <span className="muted">no data</span>}
              {health.map((h) => (
                <div key={h.serviceName} style={{ fontSize: 13 }}>
                  <span
                    className={`dot ${h.status === "ok" ? "ok" : h.status === "disabled" ? "disabled" : "down"}`}
                  />
                  {h.serviceName} <span className="muted">— {h.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: 0, marginBottom: 6 }}>Incident board (live)</h2>
          <LiveBoard
            initial={incidents}
            scenarios={scenarios.map((s) => s.id)}
            llm={String(demo.llmProvider ?? "mock")}
          />
        </div>
      </div>
    </>
  );
}
