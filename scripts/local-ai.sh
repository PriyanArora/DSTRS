#!/usr/bin/env bash
# Start the DSTRS local/free AI sidecars (NVIDIA Canary-Qwen STT + Kokoro TTS).
#
#   bash scripts/local-ai.sh setup   # create venv + install requirements
#   bash scripts/local-ai.sh stt      # run STT sidecar  (default :8900)
#   bash scripts/local-ai.sh tts      # run TTS sidecar  (default :8901)
#   bash scripts/local-ai.sh both     # run both (backgrounded)
#
# First run downloads the models. Some models need a Hugging Face login:
#   export HF_TOKEN=hf_xxx   (or: huggingface-cli login)
# These are heavy ML deps — this script does NOT install them automatically.

set -euo pipefail
cd "$(dirname "$0")/.."

VENV="${DSTRS_AI_VENV:-.venv}"
PY="$VENV/bin/python"

ensure_venv() {
  if [ ! -x "$PY" ]; then
    echo "[local-ai] no venv at $VENV — run: bash scripts/local-ai.sh setup" >&2
    exit 1
  fi
}

case "${1:-help}" in
  setup)
    python3 -m venv "$VENV"
    "$VENV/bin/pip" install --upgrade pip
    "$VENV/bin/pip" install -r sidecars/requirements.txt
    echo "[local-ai] setup complete. If a model needs auth: export HF_TOKEN=hf_xxx"
    ;;
  stt)
    ensure_venv
    exec "$PY" sidecars/stt_canary.py
    ;;
  tts)
    ensure_venv
    exec "$PY" sidecars/tts_kokoro.py
    ;;
  both)
    ensure_venv
    "$PY" sidecars/stt_canary.py &
    "$PY" sidecars/tts_kokoro.py &
    echo "[local-ai] STT :${STT_LOCAL_PORT:-8900} and TTS :${TTS_LOCAL_PORT:-8901} starting…"
    wait
    ;;
  *)
    grep '^#' "$0" | sed 's/^# \{0,1\}//'
    ;;
esac
