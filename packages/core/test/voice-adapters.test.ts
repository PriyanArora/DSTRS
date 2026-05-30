import { describe, it, expect, vi, afterEach } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFile, readFile, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { AppConfig } from "@dstrs/config";
import {
  createSttAdapter,
  MockSttAdapter,
  LocalSttAdapter,
  createTtsAdapter,
  DisabledTtsAdapter,
  LocalTtsAdapter,
} from "../src/index.js";

function cfg(over: Partial<AppConfig>): AppConfig {
  return {
    STT_PROVIDER: "mock",
    STT_API_KEY: "",
    STT_MODEL: "x",
    STT_LOCAL_URL: "http://127.0.0.1:8900",
    TTS_PROVIDER: "disabled",
    TTS_API_KEY: "",
    TTS_MODEL: "x",
    TTS_LOCAL_URL: "http://127.0.0.1:8901",
    TTS_LOCAL_VOICE: "af_heart",
    ...over,
  } as AppConfig;
}

afterEach(() => vi.restoreAllMocks());

describe("adapter selection stays free-by-default", () => {
  it("STT defaults to mock (no paid key required)", () => {
    expect(createSttAdapter(cfg({}))).toBeInstanceOf(MockSttAdapter);
  });
  it("TTS defaults to disabled (no paid key required)", () => {
    expect(createTtsAdapter(cfg({}))).toBeInstanceOf(DisabledTtsAdapter);
  });
  it("STT_PROVIDER=local selects the Canary sidecar adapter", () => {
    const a = createSttAdapter(cfg({ STT_PROVIDER: "local" }));
    expect(a).toBeInstanceOf(LocalSttAdapter);
    expect(a.name).toContain("canary");
  });
  it("TTS_PROVIDER=local selects the Kokoro sidecar adapter", () => {
    const a = createTtsAdapter(cfg({ TTS_PROVIDER: "local" }));
    expect(a).toBeInstanceOf(LocalTtsAdapter);
    expect(a.enabled).toBe(true);
    expect(a.name).toContain("kokoro");
  });
});

describe("local STT adapter calls the sidecar", () => {
  it("POSTs audio to /stt and returns the transcript", async () => {
    const audio = join(tmpdir(), `dstrs-stt-${randomUUID()}.opus`);
    await writeFile(audio, Buffer.from([0x01, 0x02, 0x03]));
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ text: "  earthquake near the harbor  " }), {
          status: 200,
        }),
      );
    const a = new LocalSttAdapter({ baseUrl: "http://127.0.0.1:8900", model: "canary-qwen-2.5b" });
    const text = await a.transcribe(audio);
    expect(text).toBe("earthquake near the harbor");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8900/stt",
      expect.objectContaining({ method: "POST" }),
    );
    await rm(audio, { force: true });
  });

  it("wraps connection errors with a helpful hint", async () => {
    const audio = join(tmpdir(), `dstrs-stt-${randomUUID()}.opus`);
    await writeFile(audio, Buffer.from([0x01]));
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));
    const a = new LocalSttAdapter({ baseUrl: "http://127.0.0.1:8900", model: "canary-qwen-2.5b" });
    await expect(a.transcribe(audio)).rejects.toThrow(/sidecar unreachable/i);
    await rm(audio, { force: true });
  });
});

describe("local TTS adapter calls the sidecar", () => {
  it("POSTs text to /tts and writes the returned audio", async () => {
    const out = join(tmpdir(), `dstrs-tts-${randomUUID()}.opus`);
    const bytes = new Uint8Array([0x4f, 0x67, 0x67, 0x53]); // "OggS"
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(bytes, { status: 200 }));
    const a = new LocalTtsAdapter({ baseUrl: "http://127.0.0.1:8901", voice: "af_heart" });
    const path = await a.synthesize("Move to higher ground if it is safe.", out);
    expect(path).toBe(out);
    expect(await readFile(out)).toEqual(Buffer.from(bytes));
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body).toMatchObject({ voice: "af_heart", format: "opus" });
    await rm(out, { force: true });
  });
});
