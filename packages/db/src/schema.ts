import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

const now = () => new Date().toISOString();

export const endpointIdentity = sqliteTable("endpoint_identity", {
  id: text("id").primaryKey(),
  onionAddressHash: text("onion_address_hash").notNull(),
  onionAddressEnc: text("onion_address_enc"), // encrypted at rest; never shown in UI
  displayName: text("display_name"),
  endpointType: text("endpoint_type").notNull().default("civilian"),
  trustLevel: text("trust_level").notNull().default("unverified"),
  createdAt: text("created_at").notNull().$defaultFn(now),
  lastSeenAt: text("last_seen_at").notNull().$defaultFn(now),
});

export const disasterSession = sqliteTable("disaster_session", {
  id: text("id").primaryKey(),
  civilianEndpointId: text("civilian_endpoint_id"),
  militaryEndpointId: text("military_endpoint_id"),
  startedAt: text("started_at").notNull().$defaultFn(now),
  endedAt: text("ended_at"),
  status: text("status").notNull().default("active"),
  channelType: text("channel_type").notNull().default("text"),
  encryptionMode: text("encryption_mode").notNull().default("aes-256-cbc"),
  liveReplyChannel: text("live_reply_channel"),
  demoScenarioId: text("demo_scenario_id"),
});

export const disasterMessage = sqliteTable("disaster_message", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  direction: text("direction").notNull(),
  messageType: text("message_type").notNull(),
  rawText: text("raw_text"),
  transcriptText: text("transcript_text"),
  audioRef: text("audio_ref"),
  receivedAt: text("received_at").notNull().$defaultFn(now),
  processedAt: text("processed_at"),
  processingStatus: text("processing_status").notNull().default("received"),
});

export const incidentReport = sqliteTable("incident_report", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  messageId: text("message_id").notNull(),
  incidentType: text("incident_type").notNull(),
  severity: text("severity").notNull(),
  locationText: text("location_text").notNull().default(""),
  locationConfidence: real("location_confidence").notNull().default(0),
  peopleAffected: integer("people_affected"),
  injuriesReported: integer("injuries_reported", { mode: "boolean" }).notNull().default(false),
  infrastructureImpact: text("infrastructure_impact").notNull().default(""),
  immediateNeeds: text("immediate_needs", { mode: "json" }).$type<string[]>().notNull().default([]),
  hazards: text("hazards", { mode: "json" }).$type<string[]>().notNull().default([]),
  missingInformation: text("missing_information", { mode: "json" }).$type<string[]>().notNull().default([]),
  confidenceScore: real("confidence_score").notNull().default(0),
  operatorSummary: text("operator_summary").notNull().default(""),
  sourceText: text("source_text").notNull().default(""),
  dedupOfIncidentId: text("dedup_of_incident_id"),
  status: text("status").notNull().default("new"),
  createdAt: text("created_at").notNull().$defaultFn(now),
  updatedAt: text("updated_at").notNull().$defaultFn(now),
});

export const aiResponse = sqliteTable("ai_response", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  messageId: text("message_id").notNull(),
  responseText: text("response_text").notNull(),
  responseType: text("response_type").notNull().default("civilian_reply"),
  modelName: text("model_name").notNull(),
  safetyDecision: text("safety_decision").notNull().default("pass"),
  safetyReason: text("safety_reason"),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const insightHandoffPacket = sqliteTable("insight_handoff_packet", {
  id: text("id").primaryKey(),
  incidentReportId: text("incident_report_id").notNull(),
  handoffFormat: text("handoff_format").notNull(),
  destination: text("destination").notNull().default("export"),
  payload: text("payload").notNull(),
  status: text("status").notNull().default("generated"),
  createdAt: text("created_at").notNull().$defaultFn(now),
  sentAt: text("sent_at"),
});

export const agentRun = sqliteTable("agent_run", {
  id: text("id").primaryKey(),
  sessionId: text("session_id"),
  messageId: text("message_id"),
  stage: text("stage").notNull(),
  modelName: text("model_name").notNull(),
  inputHash: text("input_hash").notNull(),
  outputJson: text("output_json", { mode: "json" }),
  validationStatus: text("validation_status").notNull().default("ok"),
  errorReason: text("error_reason"),
  startedAt: text("started_at").notNull().$defaultFn(now),
  completedAt: text("completed_at"),
});

export const systemHealth = sqliteTable("system_health", {
  id: text("id").primaryKey(),
  serviceName: text("service_name").notNull(),
  status: text("status").notNull().default("unknown"),
  lastHeartbeatAt: text("last_heartbeat_at").notNull().$defaultFn(now),
  errorMessage: text("error_message"),
  latencyMs: integer("latency_ms"),
});

export type IncidentRow = typeof incidentReport.$inferSelect;
export type SessionRow = typeof disasterSession.$inferSelect;
export type MessageRow = typeof disasterMessage.$inferSelect;
export type AiResponseRow = typeof aiResponse.$inferSelect;
export type HandoffRow = typeof insightHandoffPacket.$inferSelect;
export type HealthRow = typeof systemHealth.$inferSelect;
