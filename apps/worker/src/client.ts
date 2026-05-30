import { config } from "@dstrs/config";
import { signBody } from "@dstrs/core";

export interface InboundPayload {
  onion: string;
  displayName?: string;
  channel: "text" | "voice";
  text?: string;
  audioPath?: string;
  audioRef?: string;
  sessionId?: string;
}

/** POST an inbound message to the API with an HMAC signature over the body. */
export async function postInbound(payload: InboundPayload): Promise<unknown> {
  const body = JSON.stringify(payload);
  const res = await fetch(`${config.API_BASE_URL}/api/terminal/messages/inbound`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-dstrs-signature": signBody(config.TERMINAL_SERVICE_SECRET, body),
    },
    body,
  });
  if (!res.ok) {
    throw new Error(`inbound POST failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export async function heartbeat(service: string, status = "ok"): Promise<void> {
  const body = JSON.stringify({ service, status });
  await fetch(`${config.API_BASE_URL}/api/terminal/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-dstrs-signature": signBody(config.TERMINAL_SERVICE_SECRET, body),
    },
    body,
  }).catch(() => {});
}
