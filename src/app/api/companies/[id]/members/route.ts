import { auth } from "@/lib/auth/server";
import {
  addCompanyMember,
  canAdminCompany,
  COMPANY_ROLES,
  getMembership,
  listCompanyMembers,
  MemberError,
  type CompanyRole,
} from "@/lib/members";
import { isUuid } from "@/lib/validation";

export async function GET(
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
  const role = await getMembership(id, session.user.id);

  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const members = await listCompanyMembers(id);
  return Response.json({
    members,
    currentRole: role,
    canManage: role === "owner" || role === "admin",
  });
}

export async function POST(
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

  if (!(await canAdminCompany(id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const email = typeof value.email === "string" ? value.email.trim() : "";
  if (!email) {
    return Response.json({ error: "`email` is required" }, { status: 400 });
  }

  const role = COMPANY_ROLES.includes(value.role as CompanyRole)
    ? (value.role as CompanyRole)
    : "operator";

  try {
    const member = await addCompanyMember(id, email, role);
    return Response.json({ member }, { status: 201 });
  } catch (error) {
    if (error instanceof MemberError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
