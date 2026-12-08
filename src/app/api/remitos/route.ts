import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  ComplianceError,
  issueRemito,
  listRemitos,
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

  const remitos = await listRemitos(companyId);
  return Response.json({ remitos });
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

  const caiRangeId =
    typeof value.cai_range_id === "string" ? value.cai_range_id : "";
  if (!isUuid(caiRangeId)) {
    return Response.json({ error: "`cai_range_id` inválido" }, { status: 400 });
  }

  const receiverName =
    typeof value.receiver_name === "string" ? value.receiver_name.trim() : "";
  const origin =
    typeof value.origin === "string" ? value.origin.trim() : "";
  const destination =
    typeof value.destination === "string" ? value.destination.trim() : "";
  const cargo = typeof value.cargo === "string" ? value.cargo.trim() : "";

  if (!receiverName || !origin || !destination || !cargo) {
    return Response.json(
      {
        error:
          "`receiver_name`, `origin`, `destination` y `cargo` son obligatorios",
      },
      { status: 400 },
    );
  }

  const qty = Number(value.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return Response.json({ error: "`qty` inválido" }, { status: 400 });
  }

  const tripId = typeof value.trip_id === "string" ? value.trip_id : "";
  if (tripId !== "" && !isUuid(tripId)) {
    return Response.json({ error: "`trip_id` inválido" }, { status: 400 });
  }

  try {
    const remito = await issueRemito({
      companyId,
      caiRangeId,
      receiverName,
      receiverDoc:
        typeof value.receiver_doc === "string" && value.receiver_doc.trim() !== ""
          ? value.receiver_doc.trim()
          : null,
      origin,
      destination,
      cargo,
      qty,
      unit:
        typeof value.unit === "string" && value.unit.trim() !== ""
          ? value.unit.trim()
          : "unidad",
      vehiclePlate:
        typeof value.vehicle_plate === "string" && value.vehicle_plate.trim() !== ""
          ? value.vehicle_plate.trim()
          : null,
      driverName:
        typeof value.driver_name === "string" && value.driver_name.trim() !== ""
          ? value.driver_name.trim()
          : null,
      tripId: tripId !== "" ? tripId : null,
      createdBy: session.user.email,
    });

    return Response.json({ remito }, { status: 201 });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
