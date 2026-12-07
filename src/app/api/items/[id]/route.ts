import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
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
  const current = await sql<{ company_id: string }>(
    "select company_id from items where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const updates: string[] = [];
  const values: Array<string | number | null> = [];
  let index = 1;

  if (typeof value.name === "string" && value.name.trim() !== "") {
    updates.push(`name = $${index++}`);
    values.push(value.name.trim());
  }
  if (typeof value.category === "string" && value.category.trim() !== "") {
    updates.push(`category = $${index++}`);
    values.push(value.category.trim());
  }
  if (typeof value.description === "string" || value.description === null) {
    updates.push(`description = $${index++}`);
    values.push(value.description === null ? null : String(value.description).trim() || null);
  }
  if (typeof value.unit === "string" && value.unit.trim() !== "") {
    updates.push(`unit = $${index++}`);
    values.push(value.unit.trim());
  }
  if (value.min_stock !== undefined) {
    const minStock = Number(value.min_stock);
    if (!Number.isFinite(minStock) || minStock < 0) {
      return Response.json({ error: "`min_stock` inválido" }, { status: 400 });
    }
    updates.push(`min_stock = $${index++}`);
    values.push(minStock);
  }
  if (value.location_id !== undefined) {
    if (value.location_id === null || value.location_id === "") {
      updates.push(`location_id = $${index++}`);
      values.push(null);
    } else {
      const location = await sql<{ id: string }>(
        "select id from locations where id = $1 and company_id = $2",
        [String(value.location_id), current.rows[0].company_id],
      );
      if (location.rows[0] === undefined) {
        return Response.json({ error: "Ubicación inválida" }, { status: 400 });
      }
      updates.push(`location_id = $${index++}`);
      values.push(String(value.location_id));
    }
  }

  if (updates.length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  values.push(id);
  const { rows } = await sql(
    `update items set ${updates.join(", ")} where id = $${index}
     returning id, sku, name, category, description, unit,
               stock::float8 as stock, min_stock::float8 as min_stock, location_id`,
    values,
  );

  return Response.json({ item: rows[0] });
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
  const current = await sql<{ company_id: string }>(
    "select company_id from items where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const movements = await sql<{ n: number }>(
    "select count(*)::int as n from stock_movements where item_id = $1",
    [id],
  );

  if (movements.rows[0].n > 0) {
    return Response.json(
      { error: "No se puede borrar un producto con movimientos" },
      { status: 409 },
    );
  }

  await sql("delete from items where id = $1", [id]);
  return Response.json({ ok: true });
}
