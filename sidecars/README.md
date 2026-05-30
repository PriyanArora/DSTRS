# DSTRS local/free AI sidecars

Two tiny Python HTTP servers that give DSTRS a **free, local** voice path with no
paid APIs. Node talks to them over HTTP (the same way it talks to OpenAI), so the
TerminalPhone bridge/FIFO/JSONL flow is unchanged.

| Sidecar | Model | Port (default) | Node provider |
|---|---|---|---|
| `stt_canary.py` | [NVIDIA Canary-Qwen 2.5B](https://huggingface.co/nvidia/canary-qwen-2.5b) | `8900` | `STT_PROVIDER=local` |
| `tts_kokoro.py` | [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) | `8901` | `TTS_PROVIDER=local` |

These are **heavy ML dependencies** (PyTorch + NeMo, multi-GB downloads). They are
**not** installed by `npm install`. A GPU is recommended for Canary (CPU works but
is slow). This is the one genuinely manual setup step.

## 1. Install (one time)

```bash
bash scripts/local-ai.sh setup
# = python3 -m venv .venv && .venv/bin/pip install -r sidecars/requirements.txt
```

> Install the torch build for your machine first if needed (see https://pytorch.org).
> System `ffmpeg` is required (used to normalize/encode audio).

## 2. Hugging Face access (only if a model gates downloads)

Canary-Qwen may require accepting terms / being logged in:

```bash
export HF_TOKEN=hf_xxxxxxxx        # or: .venv/bin/huggingface-cli login
```

No tokens are hardcoded anywhere; the sidecars read `HF_TOKEN` from the env.

## 3. Run

```bash
bash scripts/local-ai.sh stt      # STT on :8900  (first run downloads Canary)
bash scripts/local-ai.sh tts      # TTS on :8901  (first run downloads Kokoro)
# or both:  bash scripts/local-ai.sh both
```

Health check: `curl http://127.0.0.1:8900/health` and `:8901/health`.

## 4. Point DSTRS at them

In `.env`:

```
STT_PROVIDER=local
STT_LOCAL_URL=http://127.0.0.1:8900
TTS_PROVIDER=local
TTS_LOCAL_URL=http://127.0.0.1:8901
TTS_LOCAL_VOICE=af_heart
```

Then test without Tor:

```bash
npm run voice:stt -- ./packages/db/fixtures/audio/quake-harbor.opus   # real transcription
npm run voice:tts -- "Move to higher ground if it is safe."            # writes an Opus reply
```

## Notes

- If a sidecar is **not running**, DSTRS degrades safely: STT falls back to a
  placeholder transcript (and logs a failed agent run), TTS is skipped and the
  **text** reply is still sent. The demo never hard-crashes.
- The reply text is deterministically **safety-filtered before** it is ever sent
  to Kokoro — DSTRS never speaks an unfiltered reply.
- HTTP API:
  - `POST /stt` multipart `file=<audio>` → `{ "text": "..." }`
  - `POST /tts` JSON `{ "text", "voice", "format": "opus"|"wav" }` → audio bytes
