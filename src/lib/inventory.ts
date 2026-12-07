import { io } from "next/cache";
import { pool, sql } from "@/lib/db";
import { moveStockTx } from "@/lib/stock-control";

export type InventoryStatus = "ok" | "low" | "out";

export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string | null;
  unit: string;
  stock: number;
  min_stock: number;
  status: InventoryStatus;
  location_id: string | null;
  location_code: string | null;
  location_name: string | null;
  sector: string | null;
};

export type InventoryLocation = {
  id: string;
  code: string;
  name: string;
  kind: string;
  sector: string;
  item_count: number;
  units: number;
  status: InventoryStatus;
};

export type InventoryMovement = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  qty: number;
  movement_type: "in" | "out";
  reason: string | null;
  created_by: string | null;
  created_at: string;
  location_name: string | null;
  sector: string | null;
};

export type InventoryDashboard = {
  products: number;
  units: number;
  low: number;
  out: number;
};

export type NewStockMovement = {
  itemId: string;
  qty: number;
  type: "in" | "out";
  reason?: string | null;
  createdBy: string;
};

export class InventoryError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function listInventoryItems(
  companyId: string,
): Promise<InventoryItem[]> {
  await io();
  const { rows } = await sql<InventoryItem>(
    `select i.id, i.sku, i.name, i.category, i.description, i.unit,
            i.stock::float8 as stock, i.min_stock::float8 as min_stock,
            case
              when i.stock <= 0 then 'out'
              when i.stock < i.min_stock then 'low'
              else 'ok'
            end as status,
            i.location_id, l.code as location_code,
            l.name as location_name, l.sector
       from items i
       left join locations l on l.id = i.location_id
      where i.company_id = $1
      order by l.sector nulls last, i.name`,
    [companyId],
  );
  return rows;
}

export async function listInventoryLocations(
  companyId: string,
): Promise<InventoryLocation[]> {
  await io();
  const { rows } = await sql<InventoryLocation>(
    `select l.id, l.code, l.name, l.kind, l.sector,
            count(i.id)::int as item_count,
            coalesce(sum(i.stock), 0)::float8 as units,
            case
              when count(i.id) = 0 then 'ok'
              when bool_or(i.stock <= 0) then 'out'
              when bool_or(i.stock > 0 and i.stock < i.min_stock) then 'low'
              else 'ok'
            end as status
       from locations l
       left join items i on i.location_id = l.id
      where l.company_id = $1
      group by l.id
      order by l.sector, l.name`,
    [companyId],
  );
  return rows;
}

export async function getInventoryDashboard(
  companyId: string,
): Promise<InventoryDashboard> {
  await io();
  const { rows } = await sql<InventoryDashboard>(
    `select count(*)::int as products,
            coalesce(sum(stock), 0)::float8 as units,
            count(*) filter (where stock <= 0)::int as out,
            count(*) filter (where stock > 0 and stock < min_stock)::int as low
       from items
      where company_id = $1`,
    [companyId],
  );
  return rows[0];
}

export async function listRecentMovements(
  companyId: string,
  limit = 12,
): Promise<InventoryMovement[]> {
  await io();
  const { rows } = await sql<Omit<InventoryMovement, "created_at"> & { created_at: Date }>(
    `select m.id::text, m.item_id, i.sku, i.name, m.qty::float8,
            m.movement_type, m.reason, m.created_by, m.created_at,
            l.name as location_name, l.sector
       from stock_movements m
       join items i on i.id = m.item_id
       left join locations l on l.id = i.location_id
      where m.company_id = $1
      order by m.created_at desc
      limit $2`,
    [companyId, limit],
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
  }));
}

export async function getInventoryData(companyId: string) {
  const [items, locations, dashboard, movements] = await Promise.all([
    listInventoryItems(companyId),
    listInventoryLocations(companyId),
    getInventoryDashboard(companyId),
    listRecentMovements(companyId),
  ]);

  return { items, locations, dashboard, movements };
}

export async function applyStockMovement(
  input: NewStockMovement,
): Promise<InventoryItem> {
  const client = await pool.connect();

  try {
    await client.query("begin");

    // El stock deja de ser un número mutable: cada entrada/salida se aplica
    // como un movimiento del ledger sobre un saldo 'available'.
    const itemResult = await client.query<{
      company_id: string;
      location_id: string | null;
    }>(
      `select i.company_id,
              coalesce(
                i.location_id,
                (select l.id from locations l
                  where l.company_id = i.company_id and l.code = 'SIN-UBIC')
              ) as location_id
         from items i
        where i.id = $1`,
      [input.itemId],
    );

    if (itemResult.rowCount === 0) {
      throw new InventoryError("Item not found", 404);
    }

    const { company_id, location_id } = itemResult.rows[0];

    if (!location_id) {
      throw new InventoryError(
        "El producto no tiene ubicación y la empresa no tiene la ubicación SIN-UBIC",
        409,
      );
    }

    const location = { locationId: location_id, status: "available" as const };

    await moveStockTx(client, {
      companyId: company_id,
      itemId: input.itemId,
      qty: input.qty,
      from: input.type === "out" ? location : null,
      to: input.type === "in" ? location : null,
      reason: input.reason ?? null,
      refType: "movement",
      createdBy: input.createdBy,
    });

    // Log legado que alimenta la lista de "últimos movimientos".
    await client.query(
      `insert into stock_movements
         (company_id, item_id, qty, movement_type, reason, created_by)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        company_id,
        input.itemId,
        input.qty,
        input.type,
        input.reason ?? null,
        input.createdBy,
      ],
    );

    const updated = await client.query<InventoryItem>(
      `select id, sku, name, category, description, unit,
              stock::float8 as stock, min_stock::float8 as min_stock,
              case
                when stock <= 0 then 'out'
                when stock < min_stock then 'low'
                else 'ok'
              end as status,
              location_id,
              (select code from locations where id = items.location_id) as location_code,
              (select name from locations where id = items.location_id) as location_name,
              (select sector from locations where id = items.location_id) as sector
         from items where id = $1`,
      [input.itemId],
    );

    await client.query("commit");
    return updated.rows[0];
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
