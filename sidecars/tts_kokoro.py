"""
DSTRS local TTS sidecar — Kokoro.

A tiny HTTP server that loads Kokoro ONCE and synthesizes the safe civilian
reply. The Node `LocalTtsAdapter` (TTS_PROVIDER=local) POSTs { text, voice,
format } and receives audio bytes (Opus by default, for TerminalPhone AUDIO:).

Model:   https://huggingface.co/hexgrad/Kokoro-82M
Space:   https://huggingface.co/spaces/hexgrad/Kokoro-TTS
Run:     see sidecars/README.md  (venv + pip install -r requirements.txt)
         python sidecars/tts_kokoro.py
Env:
  TTS_LOCAL_PORT   default 8901
  KOKORO_LANG      default "a" (American English)

The reply text is already deterministically safety-filtered before it reaches
this sidecar (DSTRS never sends an unfiltered reply to be spoken).
"""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import tempfile
import wave

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

PORT = int(os.environ.get("TTS_LOCAL_PORT", "8901"))
LANG = os.environ.get("KOKORO_LANG", "a")
SAMPLE_RATE = 24000

app = FastAPI(title="DSTRS Kokoro TTS sidecar")
_pipeline = None


class TtsRequest(BaseModel):
    text: str
    voice: str = "af_heart"
    format: str = "opus"  # "opus" | "wav"


def _load_pipeline():
    global _pipeline
    if _pipeline is not None:
        return _pipeline
    try:
        from kokoro import KPipeline  # type: ignore
    except Exception as exc:  # pragma: no cover - depends on local install
        raise RuntimeError(
            "kokoro not installed. Install sidecars/requirements.txt in a venv. "
            f"Underlying error: {exc}"
        ) from exc
    _pipeline = KPipeline(lang_code=LANG)
    return _pipeline


def _synth_wav_bytes(text: str, voice: str) -> bytes:
    import numpy as np  # type: ignore

    pipeline = _load_pipeline()
    chunks = []
    for _, _, audio in pipeline(text, voice=voice):
        chunks.append(audio)
    if not chunks:
        raise RuntimeError("Kokoro produced no audio")
    samples = np.concatenate(chunks)
    pcm16 = (np.clip(samples, -1.0, 1.0) * 32767).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm16)
    return buf.getvalue()


def _wav_to_opus(wav_bytes: bytes) -> bytes:
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg not found on PATH (needed to encode Opus).")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as fin:
        fin.write(wav_bytes)
        in_path = fin.name
    out_path = in_path + ".opus"
    try:
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
             "-i", in_path, "-c:a", "libopus", "-b:a", "16k", out_path],
            check=True,
        )
        with open(out_path, "rb") as f:
            return f.read()
    finally:
        for p in (in_path, out_path):
            if os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass


@app.get("/health")
def health():
    return {"status": "ok", "lang": LANG, "loaded": _pipeline is not None}


@app.post("/tts")
def tts(req: TtsRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="empty text")
    try:
        wav_bytes = _synth_wav_bytes(req.text, req.voice)
        if req.format == "wav":
            return Response(content=wav_bytes, media_type="audio/wav")
        return Response(content=_wav_to_opus(wav_bytes), media_type="audio/ogg")
    except Exception as exc:  # pragma: no cover - runtime/model dependent
        raise HTTPException(status_code=500, detail=str(exc))


if __name__ == "__main__":
    import uvicorn

    print("[tts-kokoro] loading Kokoro (first run downloads the model)…")
    _load_pipeline()
    print(f"[tts-kokoro] ready on http://127.0.0.1:{PORT}")
    uvicorn.run(app, host="127.0.0.1", port=PORT)
