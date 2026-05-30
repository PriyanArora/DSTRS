import { z } from "zod";

/**
 * DSTRS configuration. Parsed once from process.env with demo-safe defaults so
 * the system runs fully offline (mock LLM/STT, replay mode) without any secrets.
 * Provide real keys in .env to switch adapters to hosted providers.
 */
const EnvSchema = z.object({
  DATABASE_DRIVER: z.enum(["sqlite", "postgres"]).default("sqlite"),
  DATABASE_URL: z.string().default("./dstrs.db"),

  OPERATOR_LOGIN_SECRET: z.string().min(8).default("dev-operator-secret-change-me"),
  OPERATOR_PASSWORD: z.string().min(1).default("demo"),
  OPERATOR_API_TOKEN: z.string().min(8).default("dev-operator-token-change-me"),
  ONION_ENC_KEY: z.string().min(8).default("dev-onion-key-change-me-0123456789"),
  TERMINAL_SERVICE_SECRET: z.string().min(8).default("dev-terminal-secret-change-me"),

  TERMINAL_LISTENER_COMMAND: z
    .string()
    .default("bash scripts/terminalphone-bridge.sh listen"),
  TERMINAL_INBOUND_PATH: z.string().default("./.terminalphone/inbound.jsonl"),
  TERMINAL_OUTBOUND_FIFO: z.string().default("./.terminalphone/outbound.fifo"),
  TERMINAL_AUDIO_DIR: z.string().default("./.terminalphone/audio"),

  TOR_SOCKS_HOST: z.string().default("127.0.0.1"),
  TOR_SOCKS_PORT: z.coerce.number().int().default(9050),

  DEMO_MODE: z.enum(["replay", "live"]).default("replay"),

  API_PORT: z.coerce.number().int().default(8787),
  API_BASE_URL: z.string().default("http://127.0.0.1:8787"),

  LLM_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
  LLM_API_KEY: z.string().default(""),
  LLM_MODEL: z.string().default("gpt-4o-mini"),
  LLM_BASE_URL: z.string().default("https://api.openai.com/v1"),

  // STT: "mock" (offline sidecar transcript, NOT real recognition),
  // "local" (NVIDIA Canary-Qwen Python sidecar), "openai", "deepgram".
  STT_PROVIDER: z.enum(["mock", "local", "openai", "deepgram"]).default("mock"),
  STT_API_KEY: z.string().default(""),
  STT_MODEL: z.string().default("gpt-4o-transcribe"),
  STT_LOCAL_URL: z.string().default("http://127.0.0.1:8900"),

  // TTS: "disabled" (text-only), "local" (Kokoro Python sidecar), "openai".
  TTS_PROVIDER: z.enum(["disabled", "local", "openai"]).default("disabled"),
  TTS_API_KEY: z.string().default(""),
  TTS_MODEL: z.string().default("gpt-4o-mini-tts"),
  TTS_LOCAL_URL: z.string().default("http://127.0.0.1:8901"),
  TTS_LOCAL_VOICE: z.string().default("af_heart"),
});

export type AppConfig = z.infer<typeof EnvSchema>;

let cached: AppConfig | null = null;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid DSTRS configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const config: AppConfig = loadConfig();

/** Test helper: force re-parse (e.g. after mutating process.env). */
export function resetConfigCache(): void {
  cached = null;
}
