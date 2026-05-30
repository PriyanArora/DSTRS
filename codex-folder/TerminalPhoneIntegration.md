# DSTRS - TerminalPhone Integration

## The problem the original plan missed

TerminalPhone (https://gitlab.com/here_forawhile/terminalphone) is a **single self-contained Bash script** — a press-to-talk walkie-talkie over **Tor hidden services**. It is interactive and menu-driven.

- **No API, webhook, JSON event stream, or log file** exists to "watch."
- Inbound **audio is memory-only** — it flows through kernel pipes and is never written to disk.
- Text and voice are **AES-256-CBC (PBKDF2, 10k iters) encrypted, base64-encoded**, sent as lines over a Tor TCP socket.
- Wire protocol lines: `ID:<onion>`, `CIPHER:<name>`, `AUDIO:<base64>`, `MSG:<base64>`, `PING`, `HANGUP`.
- Voice path: PCM 8kHz/16-bit mono → Opus 16kbps → AES → base64 → Tor (reverse on receive).
- The `.onion` address **is** the identity and the **return path**. There is no account/number.
- CLI: `bash terminalphone.sh listen | call ADDRESS | relay | status | test | install`.

So the original P0 task "identify the file/event/log signal the wrapper can watch" has **no answer as-is**, and the original P4 ("post inbound messages to the API", "send replies") has **no seam to attach to**. We must create the seam.

## Decision: Bridge fork (recommended)

Patch the bash script to add a thin, machine-readable seam while keeping the wire protocol, ciphers, and onion identity unchanged (so it stays "TerminalPhone-compatible"):

1. **Inbound tee:** at the point where an inbound `MSG:`/`AUDIO:` line is decrypted, also append one JSON line to `inbound.jsonl` (or write to a FIFO):
   ```json
   {"ts":"...","onion":"<caller.onion>","sessionId":"<id>","type":"text|audio","cipher":"...","text":"<decoded>","audioPath":"/tmp/dstrs/<id>.opus"}
   ```
   For audio, write the decrypted Opus bytes to a tmp file (this is the **only** added disk write, scoped to the DSTRS demo and cleared after STT).
2. **Outbound FIFO:** the script tails `outbound.fifo`; when the DSTRS worker writes a line `{"sessionId","type":"text","text":"..."}`, the script encrypts and sends it as `MSG:` over the live session — the same path a human pressing `T` would use.
3. **Identity capture:** record the caller `.onion` from the `ID:` handshake so DSTRS can store it encrypted (`onionAddressEnc`) for callback and hash it (`onionAddressHash`) for display.

The DSTRS worker owns both files: it consumes `inbound.jsonl`, runs the pipeline, and writes replies to `outbound.fifo`. The Hono service routes are the in-process API the worker calls; they bind localhost **and** require HMAC over the body.

### Why this over a full Node reimplementation
- ~30-50 lines of bash vs. reimplementing handshake + cipher negotiation + AES-256-CBC/PBKDF2 + Opus + Tor SOCKS in Node.
- Keeps upstream cipher/relay behavior for free.
- Lower demo risk.

## Alternative: Node-native protocol client

Reimplement the line protocol directly in Node (connect via Tor SOCKS to the caller's onion, speak `ID:`/`CIPHER:`/`MSG:`/`AUDIO:`, AES via `node:crypto`, Opus via a wasm/native lib). Higher fidelity and no bash dependency, but you must reproduce the handshake and cipher negotiation exactly. Use only if the bridge fork proves insufficient.

## Reply-path rule (resolves the hash loophole)

You **cannot reply to a hash**. Replies go to the live session over `outbound.fifo` while connected. For out-of-session callback, use `onionAddressEnc` (decrypt → `call`). The UI only ever shows `onionAddressHash`.

## Voice handling (resolves the "no disk audio" loophole)

The bridge writes decrypted inbound Opus to a tmp file purely so the worker can hand it to **hosted STT**. Delete after transcription. No local STT model in the MVP.

## What to verify in P0

- Inbound text and inbound voice each produce one structured line on the seam.
- A line written to `outbound.fifo` is delivered to the caller over the live session.
- Caller `.onion` is captured and stored encrypted + hashed.
- Everything still works with TerminalPhone's default cipher and HMAC signing enabled.
