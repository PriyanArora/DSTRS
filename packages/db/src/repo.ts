import { randomUUID } from "node:crypto";
import { eq, desc } from "drizzle-orm";
import {
  type IncidentView,
  type IncidentExtraction,
  type SafetyDecision,
  hashOnion,
  encryptOnion,
} from "@dstrs/core";
import { config } from "@dstrs/config";
import { getDb } from "./client.js";
import {
  endpointIdentity,
  disasterSession,
  disasterMessage,
  incidentReport,
  aiResponse,
  insightHandoffPacket,
  agentRun,
  systemHealth,
  type IncidentRow,
} from "./schema.js";

const iso = () => new Date().toISOString();

export function ensureEndpoint(onion: string, displayName: string): string {
  const db = getDb();
  const hash = hashOnion(onion);
  const existing = db
    .select()
    .from(endpointIdentity)
    .where(eq(endpointIdentity.onionAddressHash, hash))
    .get();
  if (existing) {
    db.update(endpointIdentity)
      .set({ lastSeenAt: iso() })
      .where(eq(endpointIdentity.id, existing.id))
      .run();
    return existing.id;
  }
  const id = randomUUID();
  db.insert(endpointIdentity)
    .values({
      id,
      onionAddressHash: hash,
      onionAddressEnc: encryptOnion(config.ONION_ENC_KEY, onion),
      displayName,
      endpointType: "civilian",
      trustLevel: "unverified",
      createdAt: iso(),
      lastSeenAt: iso(),
    })
    .run();
  return id;
}

export function startSession(opts: {
  civilianEndpointId: string;
  channelType: "text" | "voice";
  demoScenarioId?: string;
  liveReplyChannel?: string;
}): string {
  const db = getDb();
  const id = randomUUID();
  db.insert(disasterSession)
    .values({
      id,
      civilianEndpointId: opts.civilianEndpointId,
      startedAt: iso(),
      status: "active",
      channelType: opts.channelType,
      demoScenarioId: opts.demoScenarioId ?? null,
      liveReplyChannel: opts.liveReplyChannel ?? null,
    })
    .run();
  return id;
}

export function endSession(sessionId: string): void {
  getDb()
    .update(disasterSession)
    .set({ status: "ended", endedAt: iso() })
    .where(eq(disasterSession.id, sessionId))
    .run();
}

export function insertInboundMessage(opts: {
  sessionId: string;
  messageType: "text" | "voice";
  rawText?: string;
  transcriptText?: string;
  audioRef?: string;
}): string {
  const db = getDb();
  const id = randomUUID();
  db.insert(disasterMessage)
    .values({
      id,
      sessionId: opts.sessionId,
      direction: "inbound",
      messageType: opts.messageType,
      rawText: opts.rawText ?? null,
      transcriptText: opts.transcriptText ?? null,
      audioRef: opts.audioRef ?? null,
      receivedAt: iso(),
      processingStatus: "processing",
    })
    .run();
  return id;
}

export function markMessageProcessed(messageId: string, status = "processed"): void {
  getDb()
    .update(disasterMessage)
    .set({ processingStatus: status, processedAt: iso() })
    .where(eq(disasterMessage.id, messageId))
    .run();
}

export function insertIncident(opts: {
  sessionId: string;
  messageId: string;
  extraction: IncidentExtraction;
  sourceText: string;
  dedupOfIncidentId: string | null;
}): IncidentRow {
  const db = getDb();
  const id = randomUUID();
  const e = opts.extraction;
  const row = {
    id,
    sessionId: opts.sessionId,
    messageId: opts.messageId,
    incidentType: e.incidentType,
    severity: e.severity,
    locationText: e.locationText,
    locationConfidence: e.locationConfidence,
    peopleAffected: e.peopleAffected,
    injuriesReported: e.injuriesReported,
    infrastructureImpact: e.infrastructureImpact,
    immediateNeeds: e.immediateNeeds,
    hazards: e.hazards,
    missingInformation: e.missingInformation,
    confidenceScore: e.confidenceScore,
    operatorSummary: e.operatorSummary,
    sourceText: opts.sourceText.slice(0, 2000),
    dedupOfIncidentId: opts.dedupOfIncidentId,
    status: opts.dedupOfIncidentId ? "duplicate" : "new",
    createdAt: iso(),
    updatedAt: iso(),
  } as const;
  db.insert(incidentReport).values(row).run();
  return db.select().from(incidentReport).where(eq(incidentReport.id, id)).get()!;
}

export function insertAiResponse(opts: {
  sessionId: string;
  messageId: string;
  text: string;
  modelName: string;
  safetyDecision: SafetyDecision;
  safetyReason?: string;
}): string {
  const db = getDb();
  const id = randomUUID();
  db.insert(aiResponse)
    .values({
      id,
      sessionId: opts.sessionId,
      messageId: opts.messageId,
      responseText: opts.text,
      responseType: "civilian_reply",
      modelName: opts.modelName,
      safetyDecision: opts.safetyDecision,
      safetyReason: opts.safetyReason ?? null,
      createdAt: iso(),
    })
    .run();
  return id;
}

export function recordAgentRun(opts: {
  sessionId?: string;
  messageId?: string;
  stage: string;
  modelName: string;
  inputHash: string;
  outputJson?: unknown;
  validationStatus?: string;
  errorReason?: string;
}): void {
  getDb()
    .insert(agentRun)
    .values({
      id: randomUUID(),
      sessionId: opts.sessionId ?? null,
      messageId: opts.messageId ?? null,
      stage: opts.stage,
      modelName: opts.modelName,
      inputHash: opts.inputHash,
      outputJson: (opts.outputJson ?? null) as never,
      validationStatus: opts.validationStatus ?? "ok",
      errorReason: opts.errorReason ?? null,
      startedAt: iso(),
      completedAt: iso(),
    })
    .run();
}

export function listIncidents(limit = 100): IncidentRow[] {
  return getDb()
    .select()
    .from(incidentReport)
    .orderBy(desc(incidentReport.createdAt))
    .limit(limit)
    .all();
}

export function getIncident(id: string): IncidentRow | undefined {
  return getDb().select().from(incidentReport).where(eq(incidentReport.id, id)).get();
}

export function updateIncidentStatus(id: string, status: string): IncidentRow | undefined {
  const db = getDb();
  db.update(incidentReport)
    .set({ status, updatedAt: iso() })
    .where(eq(incidentReport.id, id))
    .run();
  return getIncident(id);
}

export function recentDedupCandidates(limit = 50) {
  const rows = listIncidents(limit);
  return rows.map((r) => ({
    incidentId: r.id,
    incidentType: r.incidentType as IncidentView["incidentType"],
    locationText: r.locationText,
    createdAt: r.createdAt,
    text: r.sourceText || `${r.operatorSummary} ${r.locationText}`,
  }));
}

export function listSessions(limit = 100) {
  return getDb()
    .select()
    .from(disasterSession)
    .orderBy(desc(disasterSession.startedAt))
    .limit(limit)
    .all();
}

export function getSessionBundle(sessionId: string) {
  const db = getDb();
  const session = db
    .select()
    .from(disasterSession)
    .where(eq(disasterSession.id, sessionId))
    .get();
  if (!session) return undefined;
  const messages = db
    .select()
    .from(disasterMessage)
    .where(eq(disasterMessage.sessionId, sessionId))
    .all();
  const responses = db
    .select()
    .from(aiResponse)
    .where(eq(aiResponse.sessionId, sessionId))
    .all();
  const incidents = db
    .select()
    .from(incidentReport)
    .where(eq(incidentReport.sessionId, sessionId))
    .all();
  return { session, messages, responses, incidents };
}

export function saveHandoff(opts: {
  incidentReportId: string;
  handoffFormat: string;
  payload: string;
}): string {
  const db = getDb();
  const id = randomUUID();
  db.insert(insightHandoffPacket)
    .values({
      id,
      incidentReportId: opts.incidentReportId,
      handoffFormat: opts.handoffFormat,
      destination: "export",
      payload: opts.payload,
      status: "generated",
      createdAt: iso(),
    })
    .run();
  return id;
}

export function listHandoffs(limit = 100) {
  return getDb()
    .select()
    .from(insightHandoffPacket)
    .orderBy(desc(insightHandoffPacket.createdAt))
    .limit(limit)
    .all();
}

export function upsertHealth(opts: {
  serviceName: string;
  status: string;
  errorMessage?: string;
  latencyMs?: number;
}): void {
  const db = getDb();
  const existing = db
    .select()
    .from(systemHealth)
    .where(eq(systemHealth.serviceName, opts.serviceName))
    .get();
  if (existing) {
    db.update(systemHealth)
      .set({
        status: opts.status,
        errorMessage: opts.errorMessage ?? null,
        latencyMs: opts.latencyMs ?? null,
        lastHeartbeatAt: iso(),
      })
      .where(eq(systemHealth.id, existing.id))
      .run();
  } else {
    db.insert(systemHealth)
      .values({
        id: randomUUID(),
        serviceName: opts.serviceName,
        status: opts.status,
        errorMessage: opts.errorMessage ?? null,
        latencyMs: opts.latencyMs ?? null,
        lastHeartbeatAt: iso(),
      })
      .run();
  }
}

export function listHealth() {
  return getDb().select().from(systemHealth).all();
}

/** Look up the civilian guidance (AI reply) tied to an incident's message. */
export function guidanceForMessage(messageId: string): string {
  const row = getDb()
    .select()
    .from(aiResponse)
    .where(eq(aiResponse.messageId, messageId))
    .orderBy(desc(aiResponse.createdAt))
    .get();
  return row?.responseText ?? "";
}

/** Map a stored incident row to the handoff IncidentView. */
export function incidentToView(row: IncidentRow): IncidentView {
  return {
    incidentId: row.id,
    sessionId: row.sessionId,
    createdAt: row.createdAt,
    incidentType: row.incidentType as IncidentView["incidentType"],
    severity: row.severity as IncidentView["severity"],
    locationText: row.locationText,
    locationConfidence: row.locationConfidence,
    peopleAffected: row.peopleAffected,
    injuriesReported: row.injuriesReported,
    infrastructureImpact: row.infrastructureImpact,
    immediateNeeds: row.immediateNeeds,
    hazards: row.hazards,
    missingInformation: row.missingInformation,
    confidenceScore: row.confidenceScore,
    civilianGuidanceGiven: guidanceForMessage(row.messageId),
    operatorSummary: row.operatorSummary,
    rawTranscriptRef: `message:${row.messageId}`,
    status: row.status as IncidentView["status"],
  };
}
