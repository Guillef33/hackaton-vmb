import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  LogisticsError,
  createTrip,
  listTrips,
} from "@/lib/logistics";
import { isUuid } from "@/lib/validation";

export async function GET(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!isUuid(companyId)) {
    return Response.json({ error: "`companyId` inválido" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const trips = await listTrips(companyId);
  return Response.json({ trips });
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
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

  const checkId = optionalText(value.check_id);
  if (checkId !== null && !isUuid(checkId)) {
    return Response.json({ error: "`check_id` inválido" }, { status: 400 });
  }

  let qty: number | null = null;
  if (value.qty !== undefined && value.qty !== null && value.qty !== "") {
    qty = Number(value.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      return Response.json({ error: "`qty` inválido" }, { status: 400 });
    }
  }

  try {
    const trip = await createTrip({
      companyId,
      checkId,
      operatorName: optionalText(value.operator_name),
      serviceType: optionalText(value.service_type),
      cargoDescription: optionalText(value.cargo_description),
      qty,
      unit: optionalText(value.unit),
      scheduledFor: optionalText(value.scheduled_for),
      notes: optionalText(value.notes),
      createdBy: session.user.email,
    });

    return Response.json({ trip }, { status: 201 });
  } catch (error) {
    if (error instanceof LogisticsError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
