import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import {
  canAdminCompany,
  COMPANY_ROLES,
  MemberError,
  removeCompanyMember,
  updateCompanyMember,
  type CompanyRole,
} from "@/lib/members";
import { isUuid } from "@/lib/validation";

async function memberCompany(memberId: string) {
  const { rows } = await sql<{ company_id: string }>(
    "select company_id from company_members where id = $1",
    [memberId],
  );
  return rows[0]?.company_id ?? null;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }
  const companyId = await memberCompany(id);

  if (!companyId) {
    return Response.json({ error: "Miembro no encontrado" }, { status: 404 });
  }

  if (!(await canAdminCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const role =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).role
      : undefined;

  if (!COMPANY_ROLES.includes(role as CompanyRole)) {
    return Response.json({ error: "Rol inválido" }, { status: 400 });
  }

  try {
    const member = await updateCompanyMember(id, role as CompanyRole);
    return Response.json({ member });
  } catch (error) {
    if (error instanceof MemberError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }
  const companyId = await memberCompany(id);

  if (!companyId) {
    return Response.json({ error: "Miembro no encontrado" }, { status: 404 });
  }

  if (!(await canAdminCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  try {
    await removeCompanyMember(id);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof MemberError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
