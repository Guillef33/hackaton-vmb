import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  LogisticsError,
  getTrip,
  linkCustodyToTrip,
  updateTripStatus,
} from "@/lib/logistics";
import { isUuid } from "@/lib/validation";

export async function GET(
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

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!isUuid(companyId)) {
    return Response.json({ error: "`companyId` inválido" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const trip = await getTrip(companyId, id);
  if (!trip) {
    return Response.json({ error: "Viaje no encontrado" }, { status: 404 });
  }

  return Response.json({ trip });
}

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

  const action = typeof value.action === "string" ? value.action : "";

  try {
    if (action === "link_custody") {
      const custodyId =
        typeof value.custody_id === "string" ? value.custody_id : "";
      if (!isUuid(custodyId)) {
        return Response.json(
          { error: "`custody_id` inválido" },
          { status: 400 },
        );
      }
      const code = await linkCustodyToTrip({
        companyId,
        tripId: id,
        custodyId,
      });
      return Response.json({ status: "linked", code });
    }

    const status = await updateTripStatus(companyId, id, action);
    return Response.json({ status });
  } catch (error) {
    if (error instanceof LogisticsError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
