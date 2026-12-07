import type { PoolClient } from "pg";
import { pool } from "@/lib/db";

/**
 * Runs a callback inside a transaction scoped to one tenant.
 *
 * PostgreSQL RLS policies on the compliance tables read
 * `app.company_id`; setting it with `is_local = true` means the value
 * disappears at commit and cannot leak to the next pooled connection.
 */
export async function withTenant<T>(
  companyId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("begin");
    await client.query("select set_config('app.company_id', $1, true)", [
      companyId,
    ]);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
