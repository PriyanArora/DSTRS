import { config } from "@dstrs/config";
import { DEMO_SCENARIOS } from "@dstrs/db";

/**
 * Replay driver: pushes fixture reports to the API, bypassing Tor/TerminalPhone.
 * This is the first-class demo fallback so the AI/dashboard/handoff story always
 * runs. Uses /api/demo/replay (must have DEMO_MODE=replay).
 */
async function main() {
  const only = process.argv[2]; // optional scenario id
  const scenarios = only ? DEMO_SCENARIOS.filter((s) => s.id === only) : DEMO_SCENARIOS;
  if (scenarios.length === 0) {
    console.error(`[replay] no scenario matched "${only}"`);
    process.exit(1);
  }

  for (const s of scenarios) {
    const res = await fetch(`${config.API_BASE_URL}/api/demo/replay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scenarioId: s.id }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      console.error(`[replay] ${s.id} -> ${res.status}`, data);
      continue;
    }
    console.log(
      `[replay] ${s.id} -> incident ${data.incidentId}${
        data.duplicateOf ? ` (duplicate of ${data.duplicateOf})` : ""
      }`,
    );
    console.log(`         reply: ${String(data.reply).slice(0, 120)}...`);
    await new Promise((r) => setTimeout(r, 600));
  }
  console.log("[replay] done");
}

main().catch((err) => {
  console.error("[replay] failed:", err);
  process.exit(1);
});
