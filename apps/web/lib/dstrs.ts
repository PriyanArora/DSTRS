import "server-only";

const API = process.env.DSTRS_API_URL ?? "http://127.0.0.1:8787";
const TOKEN = process.env.DSTRS_OPERATOR_TOKEN ?? "dev-operator-token-change-me";

export function apiBase() {
  return API;
}
export function operatorToken() {
  return TOKEN;
}

async function authed(path: string, init?: RequestInit) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${TOKEN}`, ...(init?.headers ?? {}) },
    cache: "no-store",
  });
}

export interface Incident {
  id: string;
  sessionId: string;
  messageId: string;
  incidentType: string;
  severity: string;
  locationText: string;
  locationConfidence: number;
  peopleAffected: number | null;
  injuriesReported: boolean;
  infrastructureImpact: string;
  immediateNeeds: string[];
  hazards: string[];
  missingInformation: string[];
  confidenceScore: number;
  operatorSummary: string;
  sourceText: string;
  dedupOfIncidentId: string | null;
  status: string;
  createdAt: string;
}

export interface HealthRow {
  serviceName: string;
  status: string;
  lastHeartbeatAt: string;
  latencyMs: number | null;
}

export async function getIncidents(): Promise<Incident[]> {
  const res = await authed("/api/incidents");
  if (!res.ok) return [];
  return (await res.json()).incidents ?? [];
}

export async function getIncident(id: string): Promise<{ incident: Incident; view: unknown } | null> {
  const res = await authed(`/api/incidents/${id}`);
  if (!res.ok) return null;
  return res.json();
}

export async function getHealth(): Promise<HealthRow[]> {
  const res = await authed("/api/system-health");
  if (!res.ok) return [];
  return (await res.json()).health ?? [];
}

export async function getDemoStatus(): Promise<Record<string, unknown>> {
  const res = await fetch(`${API}/api/demo/status`, { cache: "no-store" });
  if (!res.ok) return {};
  return res.json();
}

export async function setIncidentStatus(id: string, status: string) {
  return authed(`/api/incidents/${id}/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export async function exportHandoff(id: string, format: string): Promise<string> {
  const res = await authed(`/api/handoffs/${id}/export?format=${format}`, { method: "POST" });
  return res.text();
}

export async function replay(scenarioId: string) {
  const res = await fetch(`${API}/api/demo/replay`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ scenarioId }),
    cache: "no-store",
  });
  return res.json();
}
