// Applies db/seed-demo.sql: demo tenant data for the compliance + trips spine.
// Uses the direct (non-pooled) connection, same as migrations.

import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set.");
  process.exit(1);
}

const seed = await readFile(new URL("../db/seed-demo.sql", import.meta.url), "utf8");
const pool = new Pool({ connectionString, max: 1 });

try {
  await pool.query(seed);
  console.log("Demo seed applied successfully.");
} finally {
  await pool.end();
}
