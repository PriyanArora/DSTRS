"""
DSTRS local STT sidecar — NVIDIA Canary-Qwen 2.5B.

A tiny HTTP server that loads the model ONCE and transcribes audio. The Node
`LocalSttAdapter` (STT_PROVIDER=local) POSTs audio here and reads { "text": ... }.

Model:   https://huggingface.co/nvidia/canary-qwen-2.5b
Run:     see sidecars/README.md  (venv + pip install -r requirements.txt)
         python sidecars/stt_canary.py
Env:
  STT_LOCAL_PORT   default 8900
  HF_TOKEN / HUGGINGFACE_HUB_TOKEN   if the model requires accepting terms

This file is intentionally dependency-light at import time so it can be linted
without the heavy ML stack installed; the model is imported lazily on startup.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

PORT = int(os.environ.get("STT_LOCAL_PORT", "8900"))
MODEL_ID = os.environ.get("STT_MODEL_ID", "nvidia/canary-qwen-2.5b")

app = FastAPI(title="DSTRS Canary-Qwen STT sidecar")
_model = None


def _load_model():
    """Lazily load Canary-Qwen via NeMo. Raises a clear error if NeMo is missing."""
    global _model
    if _model is not None:
        return _model
    try:
        from nemo.collections.speechlm2.models import SALM  # type: ignore
    except Exception as exc:  # pragma: no cover - depends on local install
        raise RuntimeError(
            "NeMo not installed. Install sidecars/requirements.txt in a venv. "
            f"Underlying error: {exc}"
        ) from exc
    _model = SALM.from_pretrained(MODEL_ID)
    return _model


def _to_wav16k(src_path: str) -> str:
    """Canary expects 16 kHz mono WAV. Convert with ffmpeg (any input format)."""
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg not found on PATH (needed to normalize audio).")
    out_path = src_path + ".16k.wav"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
         "-i", src_path, "-ar", "16000", "-ac", "1", out_path],
        check=True,
    )
    return out_path


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_ID, "loaded": _model is not None}


@app.post("/stt")
async def stt(file: UploadFile = File(...)):
    model = _load_model()
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(file.filename or "audio")[1] or ".bin")
    wav = None
    try:
        tmp.write(await file.read())
        tmp.flush()
        tmp.close()
        wav = _to_wav16k(tmp.name)
        prompt = [{"role": "user",
                   "content": f"Transcribe the following: {model.audio_locator_tag}",
                   "audio": [wav]}]
        answer_ids = model.generate(prompts=[prompt], max_new_tokens=256)
        text = model.tokenizer.ids_to_text(answer_ids[0].cpu())
        return JSONResponse({"text": text.strip()})
    except Exception as exc:  # pragma: no cover - runtime/model dependent
        raise HTTPException(status_code=500, detail=str(exc))
    finally:
        for p in (tmp.name, wav):
            if p and os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass


if __name__ == "__main__":
    import uvicorn

    print(f"[stt-canary] loading {MODEL_ID} (first run downloads the model)…")
    _load_model()
    print(f"[stt-canary] ready on http://127.0.0.1:{PORT}")
    uvicorn.run(app, host="127.0.0.1", port=PORT)
