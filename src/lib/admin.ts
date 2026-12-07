import type { PoolClient } from "pg";
import { io } from "next/cache";
import { pool, sql } from "@/lib/db";

/**
 * Platform administration.
 *
 * The platform role lives in Neon Auth (`neon_auth."user".role`): `admin` is
 * the superadmin, `user` is a company user. Company-level roles stay in
 * `company_members` and are managed separately.
 */

export type PlatformRole = "admin" | "user";

export type PlatformUser = {
  id: string;
  name: string;
  email: string;
  role: PlatformRole;
  banned: boolean;
  created_at: string;
  companies: { id: string; name: string; role: string }[];
};

export type PlatformCompany = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  distribution_mode: string;
  items: number;
  vehicles: number;
  members: number;
  created_at: string;
};

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const { rows } = await sql<{ role: string | null }>(
    'select role from neon_auth."user" where id = $1',
    [userId],
  );
  return rows[0]?.role === "admin";
}

export async function countPlatformAdmins(): Promise<number> {
  const { rows } = await sql<{ n: number }>(
    `select count(*)::int as n from neon_auth."user" where role = 'admin'`,
  );
  return rows[0]?.n ?? 0;
}

export async function listPlatformUsers(): Promise<PlatformUser[]> {
  await io();

  const [users, memberships] = await Promise.all([
    sql<{
      id: string;
      name: string;
      email: string;
      role: string | null;
      banned: boolean | null;
      created_at: Date;
    }>(
      `select id, name, email, role, banned, "createdAt" as created_at
         from neon_auth."user"
        order by "createdAt"`,
    ),
    sql<{ user_id: string; company_id: string; company_name: string; role: string }>(
      `select m.user_id, m.company_id, c.name as company_name, m.role
         from company_members m
         join companies c on c.id = m.company_id
        order by c.name`,
    ),
  ]);

  return users.rows.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "user",
    banned: Boolean(user.banned),
    created_at: user.created_at.toISOString(),
    companies: memberships.rows
      .filter((membership) => membership.user_id === user.id)
      .map((membership) => ({
        id: membership.company_id,
        name: membership.company_name,
        role: membership.role,
      })),
  }));
}

export async function listPlatformCompanies(): Promise<PlatformCompany[]> {
  await io();
  const { rows } = await sql<PlatformCompany & { created_at: Date }>(
    `select c.id, c.slug, c.name, c.industry, c.distribution_mode,
            (select count(*) from items i where i.company_id = c.id)::int as items,
            (select count(*) from vehicles v where v.company_id = c.id)::int as vehicles,
            (select count(*) from company_members m where m.company_id = c.id)::int as members,
            c.created_at
       from companies c
      order by c.name`,
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
  }));
}

/**
 * Hard-deletes a company and every row that depends on it.
 *
 * Foreign keys do not cascade across the operational tables, so the order
 * matters. Runs in one transaction: either the company disappears completely
 * or nothing changes.
 */
export async function deleteCompanyCascade(companyId: string): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query("begin");
    await cascade(client, companyId);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function cascade(client: PoolClient, companyId: string): Promise<void> {
  const byCompany = (table: string) =>
    client.query(`delete from ${table} where company_id = $1`, [companyId]);

  const bySubquery = (table: string, subquery: string, params: unknown[] = []) =>
    client.query(`delete from ${table} where ${subquery}`, params);

  // Custodia
  await byCompany("custody_events");
  await bySubquery(
    "custody_lines",
    "transfer_id in (select id from custody_transfers where company_id = $1)",
    [companyId],
  );
  await byCompany("custody_transfers");

  // Conteos
  await bySubquery(
    "count_lines",
    "session_id in (select id from count_sessions where company_id = $1)",
    [companyId],
  );
  await byCompany("count_sessions");

  // Ledger y saldos
  await byCompany("inventory_ledger");
  await byCompany("inventory_balances");
  await byCompany("stock_units");

  // Operación
  await byCompany("stock_movements");
  await client.query(
    "update deliveries set replanned_from_id = null where company_id = $1",
    [companyId],
  );
  await byCompany("deliveries");
  await byCompany("orders");
  await byCompany("shifts");
  await byCompany("transfers");
  await byCompany("workers");
  await byCompany("vehicle_positions");
  await byCompany("vehicles");

  // Maestros
  await byCompany("locations");
  await byCompany("sites");
  await byCompany("items");
  await byCompany("company_members");

  await client.query("delete from companies where id = $1", [companyId]);
}
