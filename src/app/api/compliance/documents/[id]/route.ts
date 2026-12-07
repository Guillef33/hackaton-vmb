import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  ComplianceError,
  softDeleteDocument,
  verifyDocument,
} from "@/lib/compliance";
import { isUuid } from "@/lib/validation";

async function context(request: Request, id: string) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return { error: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  if (!isUuid(id)) {
    return { error: Response.json({ error: "Identificador inválido" }, { status: 400 }) };
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!isUuid(companyId)) {
    return { error: Response.json({ error: "`companyId` inválido" }, { status: 400 }) };
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return { error: Response.json({ error: "Sin acceso" }, { status: 403 }) };
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return { error: Response.json({ error: "Sin permiso" }, { status: 403 }) };
  }

  return { companyId, session };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await context(request, id);
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body inválido" }, { status: 400 });
  }

  const action = (body as Record<string, unknown>).action;
  if (action !== "verify") {
    return Response.json({ error: "Acción inválida" }, { status: 400 });
  }

  try {
    await verifyDocument(ctx.companyId, id, ctx.session.user.email);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await context(request, id);
  if ("error" in ctx) return ctx.error;

  try {
    await softDeleteDocument(ctx.companyId, id, ctx.session.user.email);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
