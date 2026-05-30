import type { Config } from "drizzle-kit";

/**
 * Provided for teams that prefer `drizzle-kit generate` migrations later.
 * The runtime demo uses the idempotent DDL in src/migrate.ts instead.
 */
export default {
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "./dstrs.db",
  },
} satisfies Config;
