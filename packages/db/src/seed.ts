import { migrate } from "./migrate.js";
import { MockLlmAdapter, runTriage } from "@dstrs/core";
import {
  ensureEndpoint,
  startSession,
  insertInboundMessage,
  markMessageProcessed,
  insertIncident,
  insertAiResponse,
  recentDedupCandidates,
  listIncidents,
  upsertHealth,
} from "./repo.js";
import { DEMO_SCENARIOS } from "./fixtures.js";

/**
 * Seed one demo session + incident (the flood scenario) so the dashboard has
 * data immediately, plus baseline health rows. Idempotent-ish: safe to re-run
 * after db:reset.
 */
async function seed() {
  migrate(false);

  // Idempotent: don't pile up incidents on repeated `npm run dev` / db:seed.
  for (const svc of ["api", "worker", "database", "tor", "listener", "stt", "tts", "llm"]) {
    upsertHealth({ serviceName: svc, status: svc === "tts" ? "disabled" : "ok" });
  }
  if (listIncidents(1).length > 0) {
    console.log("[db] seed skipped (incidents already present)");
    return;
  }

  const llm = new MockLlmAdapter();
  const scenario = DEMO_SCENARIOS[0]!; // flood-riverside
  const endpointId = ensureEndpoint(scenario.onion, scenario.displayName);
  const sessionId = startSession({
    civilianEndpointId: endpointId,
    channelType: scenario.channel,
    demoScenarioId: scenario.id,
  });
  const messageId = insertInboundMessage({
    sessionId,
    messageType: scenario.channel,
    rawText: scenario.text,
  });

  const result = await runTriage(llm, {
    rawText: scenario.text,
    channel: scenario.channel,
    receivedAt: new Date().toISOString(),
    existingIncidents: recentDedupCandidates(),
  });

  insertIncident({
    sessionId,
    messageId,
    extraction: result.extraction,
    sourceText: result.normalizedText,
    dedupOfIncidentId: result.duplicateOf,
  });
  insertAiResponse({
    sessionId,
    messageId,
    text: result.reply.text,
    modelName: llm.name,
    safetyDecision: result.reply.decision,
    safetyReason: result.reply.reason,
  });
  markMessageProcessed(messageId);

  console.log(`[db] seeded session ${sessionId} with 1 incident (${scenario.id})`);
}

seed().catch((err) => {
  console.error("[db] seed failed:", err);
  process.exit(1);
});
