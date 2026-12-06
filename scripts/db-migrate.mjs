// Applies db/schema.sql using the direct (non-pooled) Neon connection.
// The pooled connection is reserved for the application's query traffic.

import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set.");
  process.exit(1);
}

const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
const pool = new Pool({ connectionString, max: 1 });

try {
  await pool.query(schema);
  console.log("Schema applied successfully.");
} finally {
  await pool.end();
}
