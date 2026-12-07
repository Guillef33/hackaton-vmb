import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  createStockUnit,
  listUnits,
  StockError,
} from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const companyId = await itemCompany(id);
  if (!companyId) {
    return Response.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const units = (await listUnits(companyId)).filter(
    (unit) => unit.item_id === id,
  );

  return Response.json({ units });
}

export async function POST(request: Request, { params }: Params) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const companyId = await itemCompany(id);
  if (!companyId) {
    return Response.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const serial = typeof value.serial === "string" ? value.serial.trim() : "";
  if (!serial) {
    return Response.json({ error: "`serial` is required" }, { status: 400 });
  }

  const locationId = value.location_id ?? null;
  if (locationId !== null && !isUuid(locationId)) {
    return Response.json({ error: "`location_id` inválido" }, { status: 400 });
  }

  try {
    const unit = await createStockUnit({
      companyId,
      itemId: id,
      serial,
      locationId: typeof locationId === "string" ? locationId : null,
      notes:
        typeof value.notes === "string" && value.notes.trim() !== ""
          ? value.notes.trim()
          : null,
    });

    return Response.json({ unit }, { status: 201 });
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

async function itemCompany(itemId: string): Promise<string | null> {
  const { rows } = await sql<{ company_id: string }>(
    "select company_id from items where id = $1",
    [itemId],
  );
  return rows[0]?.company_id ?? null;
}
