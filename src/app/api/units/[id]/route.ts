import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
import {
  StockError,
  UNIT_STATUSES,
  updateStockUnit,
  type UnitStatus,
} from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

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

  const { rows } = await sql<{ company_id: string }>(
    "select company_id from stock_units where id = $1",
    [id],
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Serie no encontrada" }, { status: 404 });
  }

  if (!(await canEditCompany(rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;

  if (
    value.status !== undefined &&
    !UNIT_STATUSES.includes(value.status as UnitStatus)
  ) {
    return Response.json({ error: "Estado de serie inválido" }, { status: 400 });
  }

  const locationId = value.location_id;
  if (
    locationId !== undefined &&
    locationId !== null &&
    !isUuid(locationId)
  ) {
    return Response.json({ error: "`location_id` inválido" }, { status: 400 });
  }

  try {
    await updateStockUnit({
      unitId: id,
      companyId: rows[0].company_id,
      status:
        value.status === undefined ? undefined : (value.status as UnitStatus),
      locationId:
        locationId === undefined
          ? undefined
          : typeof locationId === "string"
            ? locationId
            : null,
    });

    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
