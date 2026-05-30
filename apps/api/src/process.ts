import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { config } from "@dstrs/config";
import { join } from "node:path";
import {
  createLlmAdapter,
  createSttAdapter,
  createTtsAdapter,
  runTriage,
  inputHash,
} from "@dstrs/core";
import {
  ensureEndpoint,
  startSession,
  insertInboundMessage,
  markMessageProcessed,
  insertIncident,
  insertAiResponse,
  recordAgentRun,
  recentDedupCandidates,
  type IncidentRow,
} from "@dstrs/db";
import { broadcast } from "./sse.js";

const llm = createLlmAdapter(config);
const stt = createSttAdapter(config);
const tts = createTtsAdapter(config);

export interface InboundReport {
  onion: string;
  displayName?: string;
  channel: "text" | "voice";
  /** Pre-transcribed text. Optional for voice when audioPath is given. */
  text?: string;
  /** Voice path: decrypted audio file to run through STT (audio -> transcript). */
  audioPath?: string;
  audioRef?: string;
  demoScenarioId?: string;
  sessionId?: string;
}

export interface ProcessOutcome {
  sessionId: string;
  messageId: string;
  incident: IncidentRow;
  reply: string;
  safetyDecision: string;
  duplicateOf: string | null;
}

/**
 * The single ingestion path used by both the TerminalPhone adapter and replay.
 * Runs the pipeline, persists everything, emits SSE, and queues the reply to
 * the civilian (over the live session FIFO when present).
 */
export async function processInbound(report: InboundReport): Promise<ProcessOutcome> {
  const endpointId = ensureEndpoint(report.onion, report.displayName ?? "Civilian");
  const sessionId =
    report.sessionId ??
    startSession({
      civilianEndpointId: endpointId,
      channelType: report.channel,
      demoScenarioId: report.demoScenarioId,
    });

  // Voice path: transcribe the decrypted audio through the STT adapter
  // (sidecar transcript in mock mode; real recognition with a hosted key).
  let text = report.text ?? "";
  const audioRef = report.audioRef ?? report.audioPath;
  if (report.channel === "voice" && report.audioPath) {
    try {
      text = await stt.transcribe(report.audioPath);
      recordAgentRun({
        sessionId,
        stage: "stt",
        modelName: stt.name,
        inputHash: inputHash("audio", report.audioPath),
        outputJson: { chars: text.length },
      });
    } catch (err) {
      recordAgentRun({
        sessionId,
        stage: "stt",
        modelName: stt.name,
        inputHash: inputHash("audio", report.audioPath),
        validationStatus: "failed",
        errorReason: (err as Error).message,
      });
      text = report.text ?? "[voice message — transcription unavailable]";
    }
  }

  const messageId = insertInboundMessage({
    sessionId,
    messageType: report.channel,
    rawText: report.channel === "text" ? text : undefined,
    transcriptText: report.channel === "voice" ? text : undefined,
    audioRef,
  });
  broadcast("message", { sessionId, messageId, channel: report.channel });

  const result = await runTriage(llm, {
    rawText: text,
    channel: report.channel,
    receivedAt: new Date().toISOString(),
    existingIncidents: recentDedupCandidates(),
  });

  recordAgentRun({
    sessionId,
    messageId,
    stage: "triage",
    modelName: llm.name,
    inputHash: inputHash(report.channel, result.normalizedText),
    outputJson: result.extraction,
    validationStatus: result.usedFallback ? "fallback" : "ok",
    errorReason: result.rejected ? result.rejectionReason : undefined,
  });

  const incident = insertIncident({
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

  await queueReply(sessionId, result.reply.text);

  broadcast("incident", {
    incidentId: incident.id,
    sessionId,
    incidentType: incident.incidentType,
    severity: incident.severity,
    locationText: incident.locationText,
    status: incident.status,
    duplicateOf: result.duplicateOf,
  });

  return {
    sessionId,
    messageId,
    incident,
    reply: result.reply.text,
    safetyDecision: result.reply.decision,
    duplicateOf: result.duplicateOf,
  };
}

/** Write the reply to the outbound FIFO/file so the bridge sends it to the caller. */
async function queueReply(sessionId: string, text: string): Promise<void> {
  if (config.DEMO_MODE === "replay") return; // no live channel in replay
  try {
    await mkdir(dirname(config.TERMINAL_OUTBOUND_FIFO), { recursive: true });
    await appendFile(
      config.TERMINAL_OUTBOUND_FIFO,
      JSON.stringify({ sessionId, type: "text", text }) + "\n",
    );

    // Optional spoken reply (disabled by default). When a TTS key is set, also
    // synthesize the reply to Opus so the bridge can send it as an AUDIO: message.
    if (tts.enabled) {
      try {
        await mkdir(config.TERMINAL_AUDIO_DIR, { recursive: true });
        const out = join(config.TERMINAL_AUDIO_DIR, `reply-${Date.now()}.opus`);
        const path = await tts.synthesize(text, out);
        if (path) {
          await appendFile(
            config.TERMINAL_OUTBOUND_FIFO,
            JSON.stringify({ sessionId, type: "audio", audioPath: path }) + "\n",
          );
        }
      } catch (err) {
        console.warn("[api] TTS synthesis failed (text reply still sent):", (err as Error).message);
      }
    }
  } catch (err) {
    // Non-fatal: the dashboard still shows the reply even if the bridge is down.
    console.warn("[api] could not queue reply to outbound FIFO:", (err as Error).message);
  }
}
