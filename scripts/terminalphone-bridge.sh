#!/usr/bin/env bash
# DSTRS <-> TerminalPhone bridge.
#
# TerminalPhone (https://gitlab.com/here_forawhile/terminalphone) is an
# interactive Bash TUI with no event/log seam and memory-only audio. This bridge
# defines the machine-readable seam DSTRS reads/writes, and gives you a local
# simulator so the live path is testable WITHOUT Tor.
#
# See codex-folder/TerminalPhoneIntegration.md for the full rationale.
#
# Seam files (override via .env):
#   inbound : ${TERMINAL_INBOUND_PATH:-./.terminalphone/inbound.jsonl}  (bridge -> worker)
#   outbound: ${TERMINAL_OUTBOUND_FIFO:-./.terminalphone/outbound.fifo} (api -> bridge)
#   audio   : ${TERMINAL_AUDIO_DIR:-./.terminalphone/audio}             (decrypted opus)
#
# ---------------------------------------------------------------------------
# HOW TO PATCH THE REAL terminalphone.sh (one-time, ~30 lines):
#
#   1. Find where an inbound `MSG:<base64>` is decrypted to plaintext. After the
#      decrypt, call:  tp_emit_text "$caller_onion" "$plaintext"
#   2. Find where an inbound `AUDIO:<base64>` is decoded to an Opus/PCM file.
#      Write that file under $TERMINAL_AUDIO_DIR, then call:
#                       tp_emit_audio "$caller_onion" "$audio_file"
#   3. Where the script sends an outbound `MSG:`, also start tp_outbound_loop in
#      the background so replies written by DSTRS are encrypted and sent over the
#      live session (same path as pressing `T`).
#   Source this file from terminalphone.sh to get tp_emit_* / tp_outbound_loop.
# ---------------------------------------------------------------------------

set -euo pipefail

INBOUND="${TERMINAL_INBOUND_PATH:-./.terminalphone/inbound.jsonl}"
OUTBOUND="${TERMINAL_OUTBOUND_FIFO:-./.terminalphone/outbound.fifo}"
AUDIO_DIR="${TERMINAL_AUDIO_DIR:-./.terminalphone/audio}"

_json_escape() { python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$1"; }

mkdir -p "$(dirname "$INBOUND")" "$AUDIO_DIR"

# Append one inbound text event to the seam.
tp_emit_text() {
  local onion="$1" text="$2" session="${3:-}"
  printf '{"ts":"%s","onion":%s,"type":"text","text":%s,"sessionId":"%s"}\n' \
    "$(date -u +%FT%TZ)" "$(_json_escape "$onion")" "$(_json_escape "$text")" "$session" \
    >> "$INBOUND"
}

# Append one inbound audio event (audio file already decrypted to $path).
tp_emit_audio() {
  local onion="$1" path="$2" session="${3:-}"
  printf '{"ts":"%s","onion":%s,"type":"audio","audioPath":%s,"sessionId":"%s"}\n' \
    "$(date -u +%FT%TZ)" "$(_json_escape "$onion")" "$(_json_escape "$path")" "$session" \
    >> "$INBOUND"
}

# Tail outbound replies from DSTRS. In the real patch, replace the echo with the
# TerminalPhone send path (encrypt + MSG:<base64> over the live socket).
tp_outbound_loop() {
  [ -p "$OUTBOUND" ] || { rm -f "$OUTBOUND"; mkfifo "$OUTBOUND"; }
  echo "[bridge] reading outbound replies from $OUTBOUND"
  while true; do
    if read -r line < "$OUTBOUND"; then
      local reply
      reply="$(python3 -c 'import json,sys; print(json.load(sys.stdin).get("text",""))' <<<"$line")"
      echo "[bridge] -> SEND TO CALLER (encrypt+MSG): $reply"
    fi
  done
}

cmd="${1:-help}"
case "$cmd" in
  listen)
    echo "[bridge] DSTRS bridge active."
    echo "[bridge] inbound seam : $INBOUND"
    echo "[bridge] outbound fifo: $OUTBOUND"
    echo "[bridge] NOTE: patch terminalphone.sh to call tp_emit_text/tp_emit_audio."
    tp_outbound_loop
    ;;
  inject-text)
    # Usage: inject-text <onion> "<message>"
    tp_emit_text "${2:?onion}" "${3:?text}"
    echo "[bridge] injected inbound text from ${2}"
    ;;
  inject-audio)
    # Usage: inject-audio <onion> <audioPath>  (sidecar <audioPath>.txt = transcript for mock STT)
    tp_emit_audio "${2:?onion}" "${3:?audioPath}"
    echo "[bridge] injected inbound audio from ${2}"
    ;;
  outbound-tail)
    tp_outbound_loop
    ;;
  *)
    grep '^#' "$0" | sed 's/^# \{0,1\}//'
    ;;
esac
