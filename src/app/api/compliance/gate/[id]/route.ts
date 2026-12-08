import { auth } from "@/lib/auth/server";
import { canEditCompany } from "@/lib/members";
import { LogisticsError, overrideDispatchCheck } from "@/lib/logistics";
import { isUuid } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "`id` inválido" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body inválido" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  if (!isUuid(companyId)) {
    return Response.json({ error: "`company_id` inválido" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const reason = typeof value.reason === "string" ? value.reason : "";

  try {
    await overrideDispatchCheck({
      companyId,
      checkId: id,
      reason,
      actor: session.user.email,
    });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof LogisticsError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
