import { resolve } from "node:path";
import { config } from "@dstrs/config";
import { createSttAdapter, createTtsAdapter, postFilterReply } from "@dstrs/core";

/**
 * Local voice test CLI — exercises the configured STT/TTS adapters without Tor
 * or the live TerminalPhone path. Use it to verify the Canary/Kokoro sidecars.
 *
 *   npm run voice:stt -- ./path/to/audio.opus
 *   npm run voice:tts -- "your safe reply text" [./out.opus]
 *
 * TTS always runs the deterministic safety post-filter first, so nothing unsafe
 * is ever spoken (same guarantee as the live reply path).
 */
async function stt(audioPath: string) {
  const adapter = createSttAdapter(config);
  console.log(`[voice] STT provider: ${config.STT_PROVIDER} (${adapter.name})`);
  if (config.STT_PROVIDER === "mock") {
    console.log("[voice] NOTE: mock STT returns the sidecar .txt, not real transcription.");
  }
  const text = await adapter.transcribe(resolve(audioPath));
  console.log("[voice] transcript:\n" + text);
}

async function tts(text: string, outPath: string) {
  const adapter = createTtsAdapter(config);
  console.log(`[voice] TTS provider: ${config.TTS_PROVIDER} (${adapter.name})`);
  if (!adapter.enabled) {
    console.error('[voice] TTS is disabled. Set TTS_PROVIDER=local (Kokoro) or "openai".');
    process.exit(1);
  }
  const safe = postFilterReply(text);
  if (safe.decision !== "pass") {
    console.log(`[voice] safety filter ${safe.decision} (${safe.reason}); speaking the safe version.`);
  }
  const path = await adapter.synthesize(safe.text, resolve(outPath));
  console.log(`[voice] wrote audio reply: ${path}`);
}

async function main() {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "stt" && a) return stt(a);
  if (cmd === "tts" && a) return tts(a, b ?? "./.terminalphone/audio/cli-reply.opus");
  console.error(
    'Usage:\n  voice-cli stt <audioPath>\n  voice-cli tts "<text>" [outPath]',
  );
  process.exit(1);
}

main().catch((err) => {
  console.error("[voice] failed:", (err as Error).message);
  process.exit(1);
});
