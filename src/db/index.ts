import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { db?: Db };

/** Connects on first use, so builds and pages that don't touch the DB work without DATABASE_URL. */
export function getDb(): Db {
  if (globalForDb.db) return globalForDb.db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // prepare:false keeps it compatible with pooled (pgbouncer) Neon URLs.
  const db = drizzle(postgres(url, { max: 1, prepare: false }), { schema });
  globalForDb.db = db;
  return db;
}
