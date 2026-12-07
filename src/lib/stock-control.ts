import type { PoolClient } from "pg";
import { io } from "next/cache";
import { pool, sql } from "@/lib/db";

import {
  COUNT_REASONS,
  UNIT_STATUSES,
  type CountLine,
  type CountReason,
  type CountSession,
  type LedgerEntry,
  type StockBalance,
  type StockStatus,
  type StockUnit,
  type UnitStatus,
} from "@/lib/stock-constants";

export * from "@/lib/stock-constants";

export class StockError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type MoveStockInput = {
  companyId: string;
  itemId: string;
  qty: number;
  from: { locationId: string; status: StockStatus } | null;
  to: { locationId: string; status: StockStatus } | null;
  reason?: string | null;
  refType?: string | null;
  refId?: string | null;
  createdBy?: string | null;
};

function assertQty(qty: number) {
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new StockError("La cantidad debe ser mayor a cero", 400);
  }
}

async function assertLocation(
  client: PoolClient,
  locationId: string,
  companyId: string,
) {
  const { rowCount } = await client.query(
    "select 1 from locations where id = $1 and company_id = $2",
    [locationId, companyId],
  );
  if (rowCount === 0) {
    throw new StockError("La ubicación no pertenece a la empresa", 400);
  }
}

/**
 * Applies one double-entry stock movement inside an existing transaction.
 * Callers own begin/commit/rollback.
 */
export async function moveStockTx(
  client: PoolClient,
  input: MoveStockInput,
): Promise<void> {
  assertQty(input.qty);

  if (!input.from && !input.to) {
    throw new StockError("El movimiento necesita un origen o un destino", 400);
  }

  if (
    input.from &&
    input.to &&
    input.from.locationId === input.to.locationId &&
    input.from.status === input.to.status
  ) {
    throw new StockError("El origen y el destino son iguales", 400);
  }

  const item = await client.query<{ company_id: string }>(
    "select company_id from items where id = $1 for update",
    [input.itemId],
  );

  if (item.rowCount === 0) {
    throw new StockError("Producto no encontrado", 404);
  }

  if (item.rows[0].company_id !== input.companyId) {
    throw new StockError("El producto no pertenece a la empresa", 400);
  }

  if (input.from) {
    await assertLocation(client, input.from.locationId, input.companyId);

    const taken = await client.query(
      `update inventory_balances
          set qty = qty - $4, updated_at = now()
        where company_id = $1 and item_id = $2
          and location_id = $3 and status = $5
          and qty >= $4`,
      [
        input.companyId,
        input.itemId,
        input.from.locationId,
        input.qty,
        input.from.status,
      ],
    );

    if (taken.rowCount === 0) {
      throw new StockError("Stock insuficiente en la ubicación de origen", 409);
    }
  }

  if (input.to) {
    await assertLocation(client, input.to.locationId, input.companyId);

    await client.query(
      `insert into inventory_balances (company_id, item_id, location_id, status, qty)
       values ($1, $2, $3, $4, $5)
       on conflict (company_id, item_id, location_id, status)
       do update set qty = inventory_balances.qty + excluded.qty,
                     updated_at = now()`,
      [
        input.companyId,
        input.itemId,
        input.to.locationId,
        input.to.status,
        input.qty,
      ],
    );
  }

  await client.query(
    `insert into inventory_ledger
       (company_id, item_id, qty, from_location_id, from_status,
        to_location_id, to_status, reason, ref_type, ref_id, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      input.companyId,
      input.itemId,
      input.qty,
      input.from?.locationId ?? null,
      input.from?.status ?? null,
      input.to?.locationId ?? null,
      input.to?.status ?? null,
      input.reason ?? null,
      input.refType ?? null,
      input.refId ?? null,
      input.createdBy ?? null,
    ],
  );

  const delta = (input.to ? input.qty : 0) - (input.from ? input.qty : 0);

  if (delta !== 0) {
    const updated = await client.query(
      "update items set stock = stock + $2 where id = $1 and stock + $2 >= 0",
      [input.itemId, delta],
    );

    if (updated.rowCount === 0) {
      throw new StockError(
        "El saldo del producto quedaría negativo; revisá la conciliación",
        409,
      );
    }
  }
}

/** Applies one movement in its own transaction. */
export async function moveStock(input: MoveStockInput): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query("begin");
    await moveStockTx(client, input);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listBalances(
  companyId: string,
): Promise<StockBalance[]> {
  await io();
  const { rows } = await sql<StockBalance>(
    `select b.company_id, b.item_id, i.sku, i.name, i.unit,
            b.location_id, l.code as location_code, l.name as location_name,
            l.sector, b.status, b.qty::float8 as qty
       from inventory_balances b
       join items i on i.id = b.item_id
       join locations l on l.id = b.location_id
      where b.company_id = $1
      order by i.name, l.sector, b.status`,
    [companyId],
  );
  return rows;
}

export async function listLedger(
  companyId: string,
  limit = 40,
): Promise<LedgerEntry[]> {
  await io();
  const { rows } = await sql<
    Omit<LedgerEntry, "created_at"> & { created_at: Date }
  >(
    `select g.id::text, g.item_id, i.sku, i.name, g.qty::float8 as qty,
            fl.name as from_location_name, g.from_status,
            tl.name as to_location_name, g.to_status,
            g.reason, g.ref_type, g.created_by, g.created_at
       from inventory_ledger g
       join items i on i.id = g.item_id
       left join locations fl on fl.id = g.from_location_id
       left join locations tl on tl.id = g.to_location_id
      where g.company_id = $1
      order by g.created_at desc
      limit $2`,
    [companyId, limit],
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
  }));
}

export async function listCountSessions(
  companyId: string,
): Promise<CountSession[]> {
  await io();
  const { rows } = await sql<
    Omit<CountSession, "started_at" | "closed_at"> & {
      started_at: Date;
      closed_at: Date | null;
    }
  >(
    `select s.id, s.status, s.location_id, l.name as location_name,
            s.started_by, s.started_at, s.closed_at,
            count(cl.id)::int as lines_total,
            count(cl.counted_qty)::int as lines_counted,
            count(cl.id) filter (where cl.variance <> 0)::int as lines_with_variance
       from count_sessions s
       left join locations l on l.id = s.location_id
       left join count_lines cl on cl.session_id = s.id
      where s.company_id = $1
      group by s.id, l.name
      order by s.started_at desc
      limit 20`,
    [companyId],
  );

  return rows.map((row) => ({
    ...row,
    started_at: row.started_at.toISOString(),
    closed_at: row.closed_at ? row.closed_at.toISOString() : null,
  }));
}

export async function listCountLines(sessionId: string): Promise<CountLine[]> {
  await io();
  const { rows } = await sql<CountLine>(
    `select cl.id, cl.item_id, i.sku, i.name, i.unit,
            cl.location_id, l.code as location_code, l.name as location_name,
            cl.expected_qty::float8 as expected_qty,
            cl.counted_qty::float8 as counted_qty,
            cl.variance::float8 as variance,
            cl.reason
       from count_lines cl
       join items i on i.id = cl.item_id
       join locations l on l.id = cl.location_id
      where cl.session_id = $1
      order by i.name, l.name`,
    [sessionId],
  );
  return rows;
}

export async function createCountSession(input: {
  companyId: string;
  locationId?: string | null;
  createdBy: string;
  notes?: string | null;
}): Promise<{ id: string }> {
  const client = await pool.connect();

  try {
    await client.query("begin");

    if (input.locationId) {
      await assertLocation(client, input.locationId, input.companyId);
    }

    const session = await client.query<{ id: string }>(
      `insert into count_sessions (company_id, location_id, started_by, notes)
       values ($1, $2, $3, $4)
       returning id`,
      [
        input.companyId,
        input.locationId ?? null,
        input.createdBy,
        input.notes ?? null,
      ],
    );

    const sessionId = session.rows[0].id;

    const lines = await client.query(
      `insert into count_lines (session_id, item_id, location_id, expected_qty)
       select $1, b.item_id, b.location_id, b.qty
         from inventory_balances b
        where b.company_id = $2
          and b.status = 'available'
          and ($3::uuid is null or b.location_id = $3)
       on conflict (session_id, item_id, location_id) do nothing`,
      [sessionId, input.companyId, input.locationId ?? null],
    );

    if ((lines.rowCount ?? 0) === 0) {
      throw new StockError(
        "No hay saldos disponibles para contar en ese alcance",
        400,
      );
    }

    await client.query("commit");
    return { id: sessionId };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function recordCountLine(input: {
  sessionId: string;
  companyId: string;
  itemId: string;
  locationId: string;
  countedQty: number;
  reason?: CountReason | null;
}): Promise<void> {
  if (!Number.isFinite(input.countedQty) || input.countedQty < 0) {
    throw new StockError("La cantidad contada debe ser mayor o igual a cero", 400);
  }

  if (input.reason && !COUNT_REASONS.includes(input.reason)) {
    throw new StockError("Causa de diferencia inválida", 400);
  }

  const updated = await sql(
    `update count_lines cl
        set counted_qty = $4,
            variance = $4 - cl.expected_qty,
            reason = $5
       from count_sessions s
      where cl.session_id = s.id
        and cl.session_id = $1
        and s.company_id = $2
        and s.status = 'open'
        and cl.item_id = $3
        and cl.location_id = $6`,
    [
      input.sessionId,
      input.companyId,
      input.itemId,
      input.countedQty,
      input.reason ?? null,
      input.locationId,
    ],
  );

  if (updated.rowCount === 0) {
    throw new StockError(
      "No existe una línea abierta para ese producto y ubicación",
      404,
    );
  }
}

export async function closeCountSession(input: {
  sessionId: string;
  companyId: string;
  closedBy: string;
}): Promise<{ adjusted: number }> {
  const client = await pool.connect();

  try {
    await client.query("begin");

    const session = await client.query<{ status: string }>(
      `select status from count_sessions
        where id = $1 and company_id = $2
        for update`,
      [input.sessionId, input.companyId],
    );

    if (session.rowCount === 0) {
      throw new StockError("Conteo no encontrado", 404);
    }
    if (session.rows[0].status !== "open") {
      throw new StockError("El conteo ya está cerrado", 409);
    }

    const lines = await client.query<{
      item_id: string;
      location_id: string;
      variance: string;
      reason: string | null;
    }>(
      `select item_id, location_id, variance::text, reason
         from count_lines
        where session_id = $1 and counted_qty is not null and variance <> 0`,
      [input.sessionId],
    );

    for (const line of lines.rows) {
      const variance = Number(line.variance);
      const reason = line.reason ?? "otro";

      if (variance > 0) {
        await moveStockTx(client, {
          companyId: input.companyId,
          itemId: line.item_id,
          qty: variance,
          from: null,
          to: { locationId: line.location_id, status: "available" },
          reason: `conteo:${reason}`,
          refType: "count",
          refId: input.sessionId,
          createdBy: input.closedBy,
        });
      } else {
        await moveStockTx(client, {
          companyId: input.companyId,
          itemId: line.item_id,
          qty: Math.abs(variance),
          from: { locationId: line.location_id, status: "available" },
          to: null,
          reason: `conteo:${reason}`,
          refType: "count",
          refId: input.sessionId,
          createdBy: input.closedBy,
        });
      }
    }

    await client.query(
      `update count_sessions
          set status = 'closed', closed_at = now()
        where id = $1`,
      [input.sessionId],
    );

    await client.query("commit");
    return { adjusted: lines.rowCount ?? 0 };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listUnits(companyId: string): Promise<StockUnit[]> {
  await io();
  const { rows } = await sql<
    Omit<StockUnit, "last_seen_at"> & { last_seen_at: Date }
  >(
    `select u.id, u.item_id, i.sku, i.name, u.serial, u.location_id,
            l.code as location_code, u.status, u.notes, u.last_seen_at
       from stock_units u
       join items i on i.id = u.item_id
       left join locations l on l.id = u.location_id
      where u.company_id = $1
      order by i.name, u.serial`,
    [companyId],
  );

  return rows.map((row) => ({
    ...row,
    last_seen_at: row.last_seen_at.toISOString(),
  }));
}

export async function createStockUnit(input: {
  companyId: string;
  itemId: string;
  serial: string;
  locationId?: string | null;
  notes?: string | null;
}): Promise<StockUnit> {
  const item = await sql<{ company_id: string }>(
    "select company_id from items where id = $1",
    [input.itemId],
  );

  if (item.rows[0] === undefined) {
    throw new StockError("Producto no encontrado", 404);
  }
  if (item.rows[0].company_id !== input.companyId) {
    throw new StockError("El producto no pertenece a la empresa", 400);
  }

  if (input.locationId) {
    const location = await sql(
      "select 1 from locations where id = $1 and company_id = $2",
      [input.locationId, input.companyId],
    );
    if (location.rowCount === 0) {
      throw new StockError("La ubicación no pertenece a la empresa", 400);
    }
  }

  try {
    const { rows } = await sql<{ id: string }>(
      `insert into stock_units (company_id, item_id, serial, location_id, notes)
       values ($1, $2, $3, $4, $5)
       returning id`,
      [
        input.companyId,
        input.itemId,
        input.serial.trim(),
        input.locationId ?? null,
        input.notes ?? null,
      ],
    );

    const units = await sql<Omit<StockUnit, "last_seen_at"> & { last_seen_at: Date }>(
      `select u.id, u.item_id, i.sku, i.name, u.serial, u.location_id,
              l.code as location_code, u.status, u.notes, u.last_seen_at
         from stock_units u
         join items i on i.id = u.item_id
         left join locations l on l.id = u.location_id
        where u.id = $1`,
      [rows[0].id],
    );

    return {
      ...units.rows[0],
      last_seen_at: units.rows[0].last_seen_at.toISOString(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("duplicate key")) {
      throw new StockError("Ya existe una serie con ese número", 409);
    }
    throw error;
  }
}

export async function updateStockUnit(input: {
  unitId: string;
  companyId: string;
  status?: UnitStatus;
  locationId?: string | null;
}): Promise<void> {
  if (input.status && !UNIT_STATUSES.includes(input.status)) {
    throw new StockError("Estado de serie inválido", 400);
  }

  if (input.locationId) {
    const location = await sql(
      "select 1 from locations where id = $1 and company_id = $2",
      [input.locationId, input.companyId],
    );
    if (location.rowCount === 0) {
      throw new StockError("La ubicación no pertenece a la empresa", 400);
    }
  }

  const updated = await sql(
    `update stock_units
        set status = coalesce($3, status),
            location_id = case when $4::boolean then $5::uuid else location_id end,
            last_seen_at = now()
      where id = $1 and company_id = $2`,
    [
      input.unitId,
      input.companyId,
      input.status ?? null,
      input.locationId !== undefined,
      input.locationId ?? null,
    ],
  );

  if (updated.rowCount === 0) {
    throw new StockError("Serie no encontrada", 404);
  }
}
