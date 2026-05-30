import { fileURLToPath } from "node:url";

/** Demo/replay scenarios. Used by seed + DEMO_MODE=replay (no Tor needed). */

export interface DemoScenario {
  id: string;
  channel: "text" | "voice";
  onion: string;
  displayName: string;
  /** For text scenarios: the message. For voice: the expected/sidecar transcript. */
  text: string;
  /** For voice scenarios: a real audio file run through the STT adapter end-to-end. */
  audioFixture?: string;
}

/** Absolute path to a bundled audio fixture, resolvable at runtime. */
export function audioFixturePath(name: string): string {
  return fileURLToPath(new URL(`../fixtures/audio/${name}`, import.meta.url));
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "flood-riverside",
    channel: "text",
    onion: "civ7k3xq2demoflood0000000000000000000000000000000000000.onion",
    displayName: "Civilian A",
    text: "Water is rising fast at Riverside Road near the old bridge. About 12 people are stuck on second floors. Two elderly residents can't get out. The current is strong and a power line is down in the water.",
  },
  {
    id: "fire-maple",
    channel: "text",
    onion: "civ9m2pn8demofire00000000000000000000000000000000000000.onion",
    displayName: "Civilian B",
    text: "There is a large fire spreading on Maple Street, lots of smoke, I can see it jumping between houses. People are evacuating but one person looks injured near the corner shop.",
  },
  {
    id: "quake-harbor",
    channel: "voice",
    onion: "civ4t6rw1demoquake0000000000000000000000000000000000000.onion",
    displayName: "Civilian C",
    text: "There was a strong earthquake near the harbor district. A small building has collapsed on Dock Street and we think someone is trapped under the rubble. Aftershocks are still happening and there are about eight people here who need help.",
    audioFixture: "quake-harbor.opus",
  },
  {
    id: "flood-riverside-dup",
    channel: "text",
    onion: "civ8a1bz5demodup000000000000000000000000000000000000000.onion",
    displayName: "Civilian D",
    text: "Flooding at Riverside Road by the bridge, water rising quickly, several people trapped upstairs and a downed power line in the water.",
  },
];

export function getScenario(id: string): DemoScenario | undefined {
  return DEMO_SCENARIOS.find((s) => s.id === id);
}
