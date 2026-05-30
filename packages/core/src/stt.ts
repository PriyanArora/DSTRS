import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { AppConfig } from "@dstrs/config";

export interface SttAdapter {
  readonly name: string;
  /** Transcribe an audio file (decrypted Opus/PCM written by the bridge). */
  transcribe(audioPath: string): Promise<string>;
}

/**
 * Offline STT. TerminalPhone is store-and-forward, so the bridge can drop a
 * sidecar `<audio>.txt` (e.g. a known fixture transcript). If present we use it;
 * otherwise we return a clearly-marked placeholder so the demo never hard-fails.
 */
export class MockSttAdapter implements SttAdapter {
  readonly name = "mock-stt";
  async transcribe(audioPath: string): Promise<string> {
    try {
      const sidecar = audioPath.replace(/\.(opus|wav|pcm|ogg)$/i, ".txt");
      return (await readFile(sidecar, "utf8")).trim();
    } catch {
      return `[voice message ${basename(audioPath)} — transcript unavailable in mock STT]`;
    }
  }
}

/**
 * Local/free STT via the NVIDIA Canary-Qwen 2.5B Python sidecar (see
 * `sidecars/stt_canary.py`). Real transcription, no paid API. The sidecar loads
 * the model once and serves POST /stt (multipart audio) -> { text }.
 */
export class LocalSttAdapter implements SttAdapter {
  readonly name: string;
  constructor(private readonly opts: { baseUrl: string; model: string }) {
    this.name = `local-canary:${opts.model}`;
  }
  async transcribe(audioPath: string): Promise<string> {
    const bytes = await readFile(audioPath);
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: "audio/ogg" }),
      basename(audioPath),
    );
    let res: Response;
    try {
      res = await fetch(`${this.opts.baseUrl}/stt`, { method: "POST", body: form });
    } catch (err) {
      throw new Error(
        `Local STT sidecar unreachable at ${this.opts.baseUrl} (start it: bash scripts/local-ai.sh stt): ${(err as Error).message}`,
      );
    }
    if (!res.ok) throw new Error(`Local STT failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { text?: string };
    return (data.text ?? "").trim();
  }
}

/** Hosted OpenAI-compatible transcription (gpt-4o-transcribe / whisper). */
export class OpenAiSttAdapter implements SttAdapter {
  readonly name: string;
  constructor(private readonly opts: { apiKey: string; model: string }) {
    this.name = `openai:${opts.model}`;
  }
  async transcribe(audioPath: string): Promise<string> {
    const bytes = await readFile(audioPath);
    const form = new FormData();
    form.append("model", this.opts.model);
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: "audio/ogg" }),
      basename(audioPath),
    );
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${this.opts.apiKey}` },
      body: form,
    });
    if (!res.ok) throw new Error(`STT failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { text?: string };
    return (data.text ?? "").trim();
  }
}

export function createSttAdapter(cfg: AppConfig): SttAdapter {
  if (cfg.STT_PROVIDER === "local") {
    return new LocalSttAdapter({ baseUrl: cfg.STT_LOCAL_URL, model: "canary-qwen-2.5b" });
  }
  if (cfg.STT_PROVIDER === "openai" && cfg.STT_API_KEY) {
    return new OpenAiSttAdapter({ apiKey: cfg.STT_API_KEY, model: cfg.STT_MODEL });
  }
  // Deepgram intentionally falls through to mock unless wired by the operator.
  return new MockSttAdapter();
}
