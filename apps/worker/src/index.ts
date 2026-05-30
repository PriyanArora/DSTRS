import { createReadStream, existsSync, watch } from "node:fs";
import { mkdir, open } from "node:fs/promises";
import { createInterface } from "node:readline";
import { dirname } from "node:path";
import { z } from "zod";
import { config } from "@dstrs/config";
import { postInbound, heartbeat } from "./client.js";

/**
 * Live TerminalPhone seam reader. Tails the bridge fork's inbound.jsonl, runs
 * STT on voice entries (the bridge wrote the decrypted audio file), and forwards
 * each report to the API. See codex-folder/TerminalPhoneIntegration.md.
 *
 * In DEMO_MODE=replay this just heartbeats — use `npm run demo:replay` instead.
 */
const InboundLine = z.object({
  onion: z.string().min(4),
  displayName: z.string().optional(),
  sessionId: z.string().optional(),
  type: z.enum(["text", "audio"]),
  text: z.string().optional(),
  audioPath: z.string().optional(),
});

let offset = 0;

async function processLine(line: string) {
  if (!line.trim()) return;
  const parsed = InboundLine.safeParse(JSON.parse(line));
  if (!parsed.success) {
    console.warn("[worker] skipping malformed inbound line");
    return;
  }
  const e = parsed.data;
  try {
    if (e.type === "audio") {
      if (!e.audioPath || !existsSync(e.audioPath)) {
        console.warn("[worker] audio entry missing file:", e.audioPath);
        return;
      }
      // Forward the decrypted audio path; the API runs STT (audio -> transcript).
      await postInbound({
        onion: e.onion,
        displayName: e.displayName,
        channel: "voice",
        audioPath: e.audioPath,
        audioRef: e.audioPath,
        sessionId: e.sessionId,
      });
      console.log(`[worker] voice -> forwarded ${e.audioPath} for STT`);
    } else {
      await postInbound({
        onion: e.onion,
        displayName: e.displayName,
        channel: "text",
        text: e.text ?? "",
        sessionId: e.sessionId,
      });
      console.log("[worker] text forwarded");
    }
  } catch (err) {
    console.error("[worker] failed to process line:", (err as Error).message);
  }
}

async function readNewLines(path: string) {
  const handle = await open(path, "r");
  const stream = handle.createReadStream({ start: offset });
  const rl = createInterface({ input: stream });
  let consumed = 0;
  for await (const line of rl) {
    consumed += Buffer.byteLength(line) + 1;
    await processLine(line);
  }
  offset += consumed;
  await handle.close();
}

async function main() {
  await heartbeat("worker", "ok");

  if (config.DEMO_MODE === "replay") {
    console.log("[worker] DEMO_MODE=replay — live seam disabled. Use `npm run demo:replay`.");
    setInterval(() => heartbeat("worker", "ok"), 15000);
    return;
  }

  const path = config.TERMINAL_INBOUND_PATH;
  await mkdir(dirname(path), { recursive: true });
  if (!existsSync(path)) {
    await (await open(path, "a")).close();
  }
  console.log(`[worker] watching TerminalPhone seam: ${path}`);
  await heartbeat("listener", "ok");

  // Prime offset to current end so we only process new lines.
  await new Promise<void>((resolve) => {
    const s = createReadStream(path);
    s.on("data", (chunk) => (offset += chunk.length));
    s.on("end", resolve);
    s.on("error", () => resolve());
  });

  watch(path, { persistent: true }, async (event) => {
    if (event === "change") {
      try {
        await readNewLines(path);
      } catch (err) {
        console.error("[worker] read error:", (err as Error).message);
      }
    }
  });

  setInterval(() => heartbeat("worker", "ok"), 15000);
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
