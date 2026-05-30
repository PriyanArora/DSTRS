"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Incident } from "@/lib/dstrs";
import { SeverityBadge, severityRank } from "../ui";

export function LiveBoard({
  initial,
  scenarios,
  llm,
}: {
  initial: Incident[];
  scenarios: string[];
  llm: string;
}) {
  const router = useRouter();
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const seen = useRef(new Set(initial.map((i) => i.id)));

  useEffect(() => {
    const es = new EventSource("/dashboard/stream");
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.addEventListener("incident", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data);
        setFlash(data.incidentId);
        setTimeout(() => setFlash(null), 1600);
      } catch {}
      router.refresh();
    });
    es.addEventListener("message", () => router.refresh());
    return () => es.close();
  }, [router]);

  async function inject(scenarioId: string) {
    setBusy(true);
    await fetch("/api/replay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scenarioId }),
    }).catch(() => {});
    setBusy(false);
    router.refresh();
  }

  const sorted = [...initial].sort(
    (a, b) =>
      severityRank(a.severity) - severityRank(b.severity) ||
      b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <>
      <div className="row" style={{ marginBottom: 12, justifyContent: "space-between" }}>
        <div className="row">
          <span className={`dot ${live ? "ok" : "down"}`} />
          <span className="muted" style={{ fontSize: 12 }}>
            {live ? "live (SSE connected)" : "reconnecting…"} · model: {llm}
          </span>
        </div>
        <div className="row">
          {scenarios.map((s) => (
            <button key={s} className="btn secondary" disabled={busy} onClick={() => inject(s)}>
              + {s}
            </button>
          ))}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Severity</th>
            <th>Type</th>
            <th>Location</th>
            <th>People</th>
            <th>Needs</th>
            <th>Status</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                No incidents yet — inject a demo report above.
              </td>
            </tr>
          )}
          {sorted.map((i) => (
            <tr key={i.id} className={flash === i.id ? "flash" : ""}>
              <td><SeverityBadge severity={i.severity} /></td>
              <td>
                <Link href={`/incidents/${i.id}`}>{i.incidentType.replace(/_/g, " ")}</Link>
              </td>
              <td>{i.locationText || <span className="muted">unspecified</span>}</td>
              <td>{i.peopleAffected ?? <span className="muted">?</span>}</td>
              <td>
                <div className="chips">
                  {i.immediateNeeds.slice(0, 2).map((n, k) => (
                    <span key={k} className="chip">{n}</span>
                  ))}
                </div>
              </td>
              <td>
                {i.dedupOfIncidentId ? (
                  <span className="pill dup">duplicate</span>
                ) : (
                  <span className="pill">{i.status}</span>
                )}
              </td>
              <td className="muted">{new Date(i.createdAt).toLocaleTimeString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
