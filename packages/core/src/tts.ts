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
  if (cfg.TTS_PROVIDER === "openai" && cfg.TTS_API_KEY) {
    return new OpenAiTtsAdapter({ apiKey: cfg.TTS_API_KEY, model: cfg.TTS_MODEL });
  }
  return new DisabledTtsAdapter();
}
