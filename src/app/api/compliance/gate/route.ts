import { auth } from "@/lib/auth/server";
import { getMembership } from "@/lib/members";
import {
  ComplianceError,
  evaluateGate,
  listRecentChecks,
} from "@/lib/compliance";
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

  const checks = await listRecentChecks(companyId);
  return Response.json({ checks });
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

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const vehicleId =
    typeof value.vehicle_id === "string" && value.vehicle_id !== ""
      ? value.vehicle_id
      : null;
  if (vehicleId !== null && !isUuid(vehicleId)) {
    return Response.json({ error: "`vehicle_id` inválido" }, { status: 400 });
  }

  const originSiteId =
    typeof value.origin_site_id === "string" && value.origin_site_id !== ""
      ? value.origin_site_id
      : null;
  const destinationSiteId =
    typeof value.destination_site_id === "string" && value.destination_site_id !== ""
      ? value.destination_site_id
      : null;

  if (originSiteId !== null && !isUuid(originSiteId)) {
    return Response.json({ error: "`origin_site_id` inválido" }, { status: 400 });
  }
  if (destinationSiteId !== null && !isUuid(destinationSiteId)) {
    return Response.json(
      { error: "`destination_site_id` inválido" },
      { status: 400 },
    );
  }

  try {
    const result = await evaluateGate({
      companyId,
      vehicleId,
      driverName:
        typeof value.driver_name === "string" && value.driver_name.trim() !== ""
          ? value.driver_name.trim()
          : null,
      driverDocument:
        typeof value.driver_document === "string" &&
        value.driver_document.trim() !== ""
          ? value.driver_document.trim()
          : null,
      cargoType:
        typeof value.cargo_type === "string" && value.cargo_type.trim() !== ""
          ? value.cargo_type.trim()
          : null,
      operatorName:
        typeof value.operator_name === "string" && value.operator_name.trim() !== ""
          ? value.operator_name.trim()
          : null,
      originSiteId,
      destinationSiteId,
      checkedBy: session.user.email,
    });

    return Response.json({ check: result }, { status: 201 });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
