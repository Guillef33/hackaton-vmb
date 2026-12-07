import { io } from "next/cache";
import { sql } from "@/lib/db";
import { isPlatformAdmin } from "@/lib/admin";

export const COMPANY_ROLES = ["owner", "admin", "operator", "viewer"] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

export type CompanyMember = {
  id: string;
  company_id: string;
  user_id: string;
  email: string;
  role: CompanyRole;
  created_at: string;
};

export class MemberError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const EDIT_ROLES: CompanyRole[] = ["owner", "admin", "operator"];
const ADMIN_ROLES: CompanyRole[] = ["owner", "admin"];

export async function getMembership(
  companyId: string,
  userId: string,
): Promise<CompanyRole | null> {
  // Un administrador de plataforma opera cualquier empresa sin necesidad de
  // ser miembro. Devuelve "owner" para atravesar los mismos chequeos.
  if (await isPlatformAdmin(userId)) {
    return "owner";
  }

  const { rows } = await sql<{ role: CompanyRole }>(
    "select role from company_members where company_id = $1 and user_id = $2",
    [companyId, userId],
  );

  return rows[0]?.role ?? null;
}

export async function canEditCompany(
  companyId: string,
  userId: string,
): Promise<boolean> {
  const role = await getMembership(companyId, userId);
  return role !== null && EDIT_ROLES.includes(role);
}

export async function canAdminCompany(
  companyId: string,
  userId: string,
): Promise<boolean> {
  const role = await getMembership(companyId, userId);
  return role !== null && ADMIN_ROLES.includes(role);
}

export async function listCompanyMembers(
  companyId: string,
): Promise<CompanyMember[]> {
  await io();
  const { rows } = await sql<CompanyMember & { created_at: Date }>(
    `select id, company_id, user_id, email, role, created_at
       from company_members
      where company_id = $1
      order by role, email`,
    [companyId],
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
  }));
}

export async function addCompanyMember(
  companyId: string,
  email: string,
  role: CompanyRole,
): Promise<CompanyMember> {
  if (!COMPANY_ROLES.includes(role)) {
    throw new MemberError("Rol inválido");
  }

  const user = await sql<{ id: string; email: string }>(
    'select id, email from neon_auth."user" where lower(email) = lower($1)',
    [email],
  );

  if (user.rows[0] === undefined) {
    throw new MemberError(
      "No existe un usuario con ese email. Pedile que se registre primero.",
      404,
    );
  }

  const { rows } = await sql<CompanyMember & { created_at: Date }>(
    `insert into company_members (company_id, user_id, email, role)
     values ($1, $2, $3, $4)
     on conflict (company_id, user_id)
     do update set role = excluded.role
     returning id, company_id, user_id, email, role, created_at`,
    [companyId, user.rows[0].id, user.rows[0].email, role],
  );

  return { ...rows[0], created_at: rows[0].created_at.toISOString() };
}

export async function updateCompanyMember(
  memberId: string,
  role: CompanyRole,
): Promise<CompanyMember> {
  if (!COMPANY_ROLES.includes(role)) {
    throw new MemberError("Rol inválido");
  }

  const member = await sql<{ company_id: string; role: CompanyRole }>(
    "select company_id, role from company_members where id = $1",
    [memberId],
  );

  if (member.rows[0] === undefined) {
    throw new MemberError("Miembro no encontrado", 404);
  }

  if (member.rows[0].role === "owner" && role !== "owner") {
    const owners = await sql<{ n: number }>(
      "select count(*)::int as n from company_members where company_id = $1 and role = 'owner'",
      [member.rows[0].company_id],
    );
    if (owners.rows[0].n <= 1) {
      throw new MemberError("La empresa debe conservar al menos un owner");
    }
  }

  const { rows } = await sql<CompanyMember & { created_at: Date }>(
    `update company_members set role = $2 where id = $1
     returning id, company_id, user_id, email, role, created_at`,
    [memberId, role],
  );

  return { ...rows[0], created_at: rows[0].created_at.toISOString() };
}

export async function removeCompanyMember(memberId: string): Promise<void> {
  const member = await sql<{ company_id: string; role: CompanyRole }>(
    "select company_id, role from company_members where id = $1",
    [memberId],
  );

  if (member.rows[0] === undefined) {
    throw new MemberError("Miembro no encontrado", 404);
  }

  if (member.rows[0].role === "owner") {
    const owners = await sql<{ n: number }>(
      "select count(*)::int as n from company_members where company_id = $1 and role = 'owner'",
      [member.rows[0].company_id],
    );
    if (owners.rows[0].n <= 1) {
      throw new MemberError("La empresa debe conservar al menos un owner");
    }
  }

  await sql("delete from company_members where id = $1", [memberId]);
}
