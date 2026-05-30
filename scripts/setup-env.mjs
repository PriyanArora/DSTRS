// Create .env files from examples if missing, so `npm run dev` works out of the box.
import { copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const pairs = [
  [join(root, ".env.example"), join(root, ".env")],
  [join(root, "apps/web/.env.local.example"), join(root, "apps/web/.env.local")],
];

for (const [src, dest] of pairs) {
  if (!existsSync(dest) && existsSync(src)) {
    copyFileSync(src, dest);
    console.log(`[setup] created ${dest.replace(root + "/", "")}`);
  }
}
