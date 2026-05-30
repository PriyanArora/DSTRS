"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (res.ok) router.push("/dashboard");
    else setError("Invalid operator password.");
  }

  return (
    <div className="login">
      <div className="brand" style={{ fontSize: 22, marginBottom: 6 }}>
        DSTRS <small>operator console</small>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Disaster relay intake — demo. Authorized operators only.
      </p>
      <form onSubmit={submit} className="card">
        <label className="muted">Operator password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          placeholder="••••••"
        />
        {error && <div className="err">{error}</div>}
        <button className="btn" disabled={busy} style={{ width: "100%", marginTop: 8 }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
