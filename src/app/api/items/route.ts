import { auth } from "@/lib/auth/server";
import { pool, sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
import { moveStockTx } from "@/lib/stock-control";

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;

  const companyId =
    typeof value.company_id === "string" ? value.company_id : "";
  if (!companyId) {
    return Response.json({ error: "`company_id` is required" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const sku = typeof value.sku === "string" ? value.sku.trim() : "";
  if (!sku) return Response.json({ error: "`sku` is required" }, { status: 400 });

  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) return Response.json({ error: "`name` is required" }, { status: 400 });

  const category =
    typeof value.category === "string" ? value.category.trim() : "";
  if (!category) {
    return Response.json({ error: "`category` is required" }, { status: 400 });
  }

  const unit =
    typeof value.unit === "string" && value.unit.trim() !== ""
      ? value.unit.trim()
      : "unidad";

  const stock = value.stock === undefined ? 0 : Number(value.stock);
  const minStock = value.min_stock === undefined ? 0 : Number(value.min_stock);

  if (!Number.isFinite(stock) || stock < 0) {
    return Response.json({ error: "`stock` must be >= 0" }, { status: 400 });
  }
  if (!Number.isFinite(minStock) || minStock < 0) {
    return Response.json({ error: "`min_stock` must be >= 0" }, { status: 400 });
  }

  const locationId =
    typeof value.location_id === "string" && value.location_id !== ""
      ? value.location_id
      : null;

  if (locationId) {
    const location = await sql<{ id: string }>(
      "select id from locations where id = $1 and company_id = $2",
      [locationId, companyId],
    );
    if (location.rows[0] === undefined) {
      return Response.json(
        { error: "La ubicación no pertenece a la empresa" },
        { status: 400 },
      );
    }
  }

  const client = await pool.connect();

  try {
    await client.query("begin");

    // El ítem nace con stock 0: la cantidad inicial entra como saldo de
    // apertura en el ledger, igual que cualquier otra entrada.
    const { rows } = await client.query(
      `insert into items
         (company_id, sku, name, category, description, unit, stock, min_stock, location_id)
       values ($1, $2, $3, $4, $5, $6, 0, $7, $8)
       returning id, sku, name, category, description, unit,
                 stock::float8 as stock, min_stock::float8 as min_stock,
                 location_id`,
      [
        companyId,
        sku,
        name,
        category,
        typeof value.description === "string" && value.description.trim() !== ""
          ? value.description.trim()
          : null,
        unit,
        minStock,
        locationId,
      ],
    );

    if (stock > 0) {
      const opening = await client.query<{ id: string }>(
        `select coalesce(
           $1::uuid,
           (select id from locations where company_id = $2 and code = 'SIN-UBIC')
         ) as id`,
        [locationId, companyId],
      );

      const openingLocation = opening.rows[0]?.id;

      if (!openingLocation) {
        throw new Error("No location available for opening balance");
      }

      await moveStockTx(client, {
        companyId,
        itemId: rows[0].id,
        qty: stock,
        from: null,
        to: { locationId: openingLocation, status: "available" },
        reason: "apertura",
        refType: "opening",
        createdBy: session.user.email,
      });

      rows[0].stock = stock;
    }

    await client.query("commit");
    return Response.json({ item: rows[0] }, { status: 201 });
  } catch (error) {
    await client.query("rollback");
    const message = error instanceof Error ? error.message : "";
    if (message.includes("duplicate key")) {
      return Response.json({ error: "Ya existe un producto con ese SKU" }, { status: 409 });
    }
    throw error;
  } finally {
    client.release();
  }
}
