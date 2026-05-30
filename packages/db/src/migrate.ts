import { getRawSqlite } from "./client.js";

/**
 * Idempotent schema creation. Kept as explicit DDL so `npm run db:migrate`
 * always succeeds with no codegen step. (drizzle.config.ts is provided for
 * teams that prefer `drizzle-kit generate` later.)
 */
const DDL = `
CREATE TABLE IF NOT EXISTS endpoint_identity (
  id TEXT PRIMARY KEY,
  onion_address_hash TEXT NOT NULL,
  onion_address_enc TEXT,
  display_name TEXT,
  endpoint_type TEXT NOT NULL DEFAULT 'civilian',
  trust_level TEXT NOT NULL DEFAULT 'unverified',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS disaster_session (
  id TEXT PRIMARY KEY,
  civilian_endpoint_id TEXT,
  military_endpoint_id TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  channel_type TEXT NOT NULL DEFAULT 'text',
  encryption_mode TEXT NOT NULL DEFAULT 'aes-256-cbc',
  live_reply_channel TEXT,
  demo_scenario_id TEXT
);

CREATE TABLE IF NOT EXISTS disaster_message (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  direction TEXT NOT NULL,
  message_type TEXT NOT NULL,
  raw_text TEXT,
  transcript_text TEXT,
  audio_ref TEXT,
  received_at TEXT NOT NULL,
  processed_at TEXT,
  processing_status TEXT NOT NULL DEFAULT 'received'
);

CREATE TABLE IF NOT EXISTS incident_report (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  incident_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  location_text TEXT NOT NULL DEFAULT '',
  location_confidence REAL NOT NULL DEFAULT 0,
  people_affected INTEGER,
  injuries_reported INTEGER NOT NULL DEFAULT 0,
  infrastructure_impact TEXT NOT NULL DEFAULT '',
  immediate_needs TEXT NOT NULL DEFAULT '[]',
  hazards TEXT NOT NULL DEFAULT '[]',
  missing_information TEXT NOT NULL DEFAULT '[]',
  confidence_score REAL NOT NULL DEFAULT 0,
  operator_summary TEXT NOT NULL DEFAULT '',
  source_text TEXT NOT NULL DEFAULT '',
  dedup_of_incident_id TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_response (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  response_text TEXT NOT NULL,
  response_type TEXT NOT NULL DEFAULT 'civilian_reply',
  model_name TEXT NOT NULL,
  safety_decision TEXT NOT NULL DEFAULT 'pass',
  safety_reason TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS insight_handoff_packet (
  id TEXT PRIMARY KEY,
  incident_report_id TEXT NOT NULL,
  handoff_format TEXT NOT NULL,
  destination TEXT NOT NULL DEFAULT 'export',
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'generated',
  created_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS agent_run (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  message_id TEXT,
  stage TEXT NOT NULL,
  model_name TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  output_json TEXT,
  validation_status TEXT NOT NULL DEFAULT 'ok',
  error_reason TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS system_health (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown',
  last_heartbeat_at TEXT NOT NULL,
  error_message TEXT,
  latency_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_incident_session ON incident_report(session_id);
CREATE INDEX IF NOT EXISTS idx_incident_created ON incident_report(created_at);
CREATE INDEX IF NOT EXISTS idx_message_session ON disaster_message(session_id);
CREATE INDEX IF NOT EXISTS idx_response_session ON ai_response(session_id);
CREATE INDEX IF NOT EXISTS idx_handoff_incident ON insight_handoff_packet(incident_report_id);
`;

const RESET = `
DROP TABLE IF EXISTS endpoint_identity;
DROP TABLE IF EXISTS disaster_session;
DROP TABLE IF EXISTS disaster_message;
DROP TABLE IF EXISTS incident_report;
DROP TABLE IF EXISTS ai_response;
DROP TABLE IF EXISTS insight_handoff_packet;
DROP TABLE IF EXISTS agent_run;
DROP TABLE IF EXISTS system_health;
`;

export function migrate(reset = false): void {
  const sqlite = getRawSqlite();
  if (reset) sqlite.exec(RESET);
  sqlite.exec(DDL);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const reset = process.argv.includes("--reset");
  migrate(reset);
  console.log(`[db] migration complete${reset ? " (reset)" : ""}`);
}
