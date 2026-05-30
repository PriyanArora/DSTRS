import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { config } from "@dstrs/config";
import * as schema from "./schema.js";

export type Db = BetterSQLite3Database<typeof schema>;

let sqlite: Database.Database | null = null;
let db: Db | null = null;

export function getDb(): Db {
  if (db) return db;
  if (config.DATABASE_DRIVER !== "sqlite") {
    throw new Error(
      `DATABASE_DRIVER=${config.DATABASE_DRIVER} not wired for the demo. Use sqlite.`,
    );
  }
  sqlite = new Database(config.DATABASE_URL);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  db = drizzle(sqlite, { schema });
  return db;
}

export function getRawSqlite(): Database.Database {
  getDb();
  if (!sqlite) throw new Error("SQLite not initialized");
  return sqlite;
}

export { schema };
