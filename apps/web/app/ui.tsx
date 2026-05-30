export function Topbar({ mode }: { mode?: string }) {
  return (
    <div className="topbar">
      <div className="brand">
        DSTRS <small>disaster relay — operator console</small>
      </div>
      <div className="row">
        {mode && <span className="tag">DEMO: {mode}</span>}
        <span className="tag">Exercise — not a real dispatch system</span>
        <form action="/api/logout" method="post">
          <button className="btn secondary" formAction="/api/logout">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <span className={`badge sev-${severity}`}>{severity.toUpperCase()}</span>;
}

export function severityRank(s: string): number {
  return { critical: 0, high: 1, moderate: 2, low: 3, unknown: 4 }[s] ?? 5;
}
