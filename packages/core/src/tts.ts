import { writeFile } from "node:fs/promises";
import type { AppConfig } from "@dstrs/config";

/**
 * Optional TTS for spoken civilian replies. Disabled by default (text-only).
 * TerminalPhone is store-and-forward PTT, so a synthesized reply is encoded to
 * Opus and sent as an AUDIO: message by the bridge — same as a recorded reply.
 */
export interface TtsAdapter {
  readonly name: string;
  readonly enabled: boolean;
  /** Synthesize text to an audio file; returns the path, or null if disabled. */
  synthesize(text: string, outPath: string): Promise<string | null>;
}

export class DisabledTtsAdapter implements TtsAdapter {
  readonly name = "tts-disabled";
  readonly enabled = false;
  async synthesize(): Promise<string | null> {
    return null;
  }
}

/**
 * Local/free TTS via the Kokoro Python sidecar (see `sidecars/tts_kokoro.py`).
 * The sidecar loads Kokoro once and serves POST /tts { text, voice, format } and
 * returns audio bytes (Opus by default, for TerminalPhone AUDIO: replies).
 */
export class LocalTtsAdapter implements TtsAdapter {
  readonly name: string;
  readonly enabled = true;
  constructor(private readonly opts: { baseUrl: string; voice: string }) {
    this.name = `local-kokoro:${opts.voice}`;
  }
  async synthesize(text: string, outPath: string): Promise<string | null> {
    const format = outPath.toLowerCase().endsWith(".wav") ? "wav" : "opus";
    let res: Response;
    try {
      res = await fetch(`${this.opts.baseUrl}/tts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, voice: this.opts.voice, format }),
      });
    } catch (err) {
      throw new Error(
        `Local TTS sidecar unreachable at ${this.opts.baseUrl} (start it: bash scripts/local-ai.sh tts): ${(err as Error).message}`,
      );
    }
    if (!res.ok) throw new Error(`Local TTS failed: ${res.status} ${await res.text()}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(outPath, buf);
    return outPath;
  }
}

export class OpenAiTtsAdapter implements TtsAdapter {
  readonly name: string;
  readonly enabled = true;
  constructor(private readonly opts: { apiKey: string; model: string }) {
    this.name = `openai:${opts.model}`;
  }
  async synthesize(text: string, outPath: string): Promise<string | null> {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.opts.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: this.opts.model,
        voice: "alloy",
        input: text,
        response_format: "opus",
      }),
    });
    if (!res.ok) throw new Error(`TTS failed: ${res.status} ${await res.text()}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(outPath, buf);
    return outPath;
  }
}

export function createTtsAdapter(cfg: AppConfig): TtsAdapter {
  if (cfg.TTS_PROVIDER === "local") {
    return new LocalTtsAdapter({ baseUrl: cfg.TTS_LOCAL_URL, voice: cfg.TTS_LOCAL_VOICE });
  }
  if (cfg.TTS_PROVIDER === "openai" && cfg.TTS_API_KEY) {
    return new OpenAiTtsAdapter({ apiKey: cfg.TTS_API_KEY, model: cfg.TTS_MODEL });
  }
  return new DisabledTtsAdapter();
}
