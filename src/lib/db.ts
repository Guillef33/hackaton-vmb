import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { attachDatabasePool } from "@vercel/functions";

export type QueryParam = string | number | boolean | Date | null;

const globalForDb = globalThis as unknown as { dbPool?: Pool };

function createPool() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Run `neon env pull` or check .env.local.");
  }

  // DATABASE_URL is the pooled connection string. Use DATABASE_URL_UNPOOLED
  // only for migrations, dumps, and other session-level operations.
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });

  // Releases idle clients before Vercel Fluid compute suspends a function.
  // No-op outside Vercel.
  attachDatabasePool(pool);

  return pool;
}

export const pool = globalForDb.dbPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.dbPool = pool;
}

export function sql<T extends QueryResultRow>(
  text: string,
  values: QueryParam[] = [],
): Promise<QueryResult<T>> {
  return pool.query<T>(text, values);
}
