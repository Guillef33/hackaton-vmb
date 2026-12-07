import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { io } from "next/cache";
import { pool, sql } from "@/lib/db";
import { moveStockTx } from "@/lib/stock-control";
import type {
  CustodyAction,
  CustodyDetail,
  CustodyEvent,
  CustodyLine,
  CustodyStatus,
  CustodyTransfer,
} from "@/lib/custody-constants";

export class CustodyError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type NewCustodyTransfer = {
  companyId: string;
  createdBy: string;
  reference?: string | null;
  vehicleId?: string | null;
  fromLocationId: string;
  toLocationId: string;
  driverName: string;
  seal?: string | null;
  notes?: string | null;
  lines: { itemId: string; qty: number }[];
};

export type CustodyEventInput = {
  companyId: string;
  transferId: string;
  action: CustodyAction;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  counterpartName: string;
  lat: number;
  lng: number;
  accuracyM?: number | null;
  photo?: string | null;
  signature?: string | null;
  notes?: string | null;
  overrideReason?: string | null;
  lines: { lineId: string; scanCode: string; qty: number }[];
};

const GEOFENCE_METERS = Number(process.env.CUSTODY_GEOFENCE_METERS ?? 300);
const MAX_PHOTO_CHARS = 900_000;
const MAX_SIGNATURE_CHARS = 250_000;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i;

const OVERRIDE_ROLES = ["owner", "admin"];

function checkEvidence(
  value: string | null | undefined,
  maxChars: number,
  label: string,
): string | null {
  if (!value) return null;
  if (value.length > maxChars) {
    throw new CustodyError(`${label}: la imagen es demasiado grande`, 413);
  }
  if (!IMAGE_DATA_URL.test(value)) {
    throw new CustodyError(`${label}: formato de imagen inválido`, 400);
  }
  return value;
}

function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(h));
}

async function locationSite(
  client: PoolClient,
  locationId: string,
  companyId: string,
): Promise<{ lat: number; lng: number } | null> {
  const { rows } = await client.query<{ lat: number | null; lng: number | null }>(
    `select s.lat::float8 as lat, s.lng::float8 as lng
       from locations l
       join sites s on s.id = l.site_id
      where l.id = $1 and l.company_id = $2`,
    [locationId, companyId],
  );

  const row = rows[0];
  if (!row || row.lat === null || row.lng === null) return null;

  return { lat: row.lat, lng: row.lng };
}

async function assertGeofence(
  client: PoolClient,
  input: {
    locationId: string;
    companyId: string;
    lat: number;
    lng: number;
    actorRole: string;
    overrideReason?: string | null;
  },
): Promise<{ distanceM: number | null; ok: boolean | null }> {
  const site = await locationSite(client, input.locationId, input.companyId);

  // Sin coordenadas de sitio no hay geocerca posible: se registra sin control.
  if (!site) return { distanceM: null, ok: null };

  const distance = distanceMeters(site, { lat: input.lat, lng: input.lng });
  const ok = distance <= GEOFENCE_METERS;

  if (ok) return { distanceM: distance, ok };

  const canOverride =
    OVERRIDE_ROLES.includes(input.actorRole) &&
    typeof input.overrideReason === "string" &&
    input.overrideReason.trim() !== "";

  if (!canOverride) {
    throw new CustodyError(
      `Estás a ${Math.round(distance)} m del sitio; el máximo es ${GEOFENCE_METERS} m. ` +
        "Acercate o pedile a un owner/admin que autorice la excepción.",
      422,
    );
  }

  return { distanceM: distance, ok };
}

function newTransferCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return `CUS-${stamp}-${suffix}`;
}

export async function listCustodyTransfers(
  companyId: string,
): Promise<CustodyTransfer[]> {
  await io();
  const { rows } = await sql<
    Omit<CustodyTransfer, "created_at" | "dispatched_at" | "received_at"> & {
      created_at: Date;
      dispatched_at: Date | null;
      received_at: Date | null;
    }
  >(
    `select t.id, t.code, t.reference, t.status, t.driver_name, t.custodian_name,
            t.from_location_id, fl.code as from_location_code,
            fl.name as from_location_name,
            t.to_location_id, tl.code as to_location_code,
            tl.name as to_location_name,
            v.plate as vehicle_plate, t.seal,
            count(cl.id)::int as lines_total,
            coalesce(sum(cl.qty), 0)::float8 as units_total,
            t.created_at, t.dispatched_at, t.received_at, t.dispute_reason
       from custody_transfers t
       join locations fl on fl.id = t.from_location_id
       join locations tl on tl.id = t.to_location_id
       left join vehicles v on v.id = t.vehicle_id
       left join custody_lines cl on cl.transfer_id = t.id
      where t.company_id = $1
      group by t.id, fl.code, fl.name, tl.code, tl.name, v.plate
      order by t.created_at desc
      limit 50`,
    [companyId],
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
    dispatched_at: row.dispatched_at ? row.dispatched_at.toISOString() : null,
    received_at: row.received_at ? row.received_at.toISOString() : null,
  }));
}

export async function getCustodyTransfer(
  companyId: string,
  transferId: string,
): Promise<CustodyDetail | null> {
  await io();
  const transfer = await sql<
    Omit<CustodyTransfer, "created_at" | "dispatched_at" | "received_at"> & {
      created_at: Date;
      dispatched_at: Date | null;
      received_at: Date | null;
    }
  >(
    `select t.id, t.code, t.reference, t.status, t.driver_name, t.custodian_name,
            t.from_location_id, fl.code as from_location_code,
            fl.name as from_location_name,
            t.to_location_id, tl.code as to_location_code,
            tl.name as to_location_name,
            v.plate as vehicle_plate, t.seal,
            0::int as lines_total, 0::float8 as units_total,
            t.created_at, t.dispatched_at, t.received_at, t.dispute_reason
       from custody_transfers t
       join locations fl on fl.id = t.from_location_id
       join locations tl on tl.id = t.to_location_id
       left join vehicles v on v.id = t.vehicle_id
      where t.id = $1 and t.company_id = $2`,
    [transferId, companyId],
  );

  if (transfer.rows[0] === undefined) return null;

  const [lines, events] = await Promise.all([
    sql<CustodyLine>(
      `select cl.id, cl.item_id, i.sku, i.name, i.unit, cl.scan_code,
              cl.qty::float8 as qty,
              cl.loaded_qty::float8 as loaded_qty,
              cl.received_qty::float8 as received_qty,
              cl.variance::float8 as variance
         from custody_lines cl
         join items i on i.id = cl.item_id
        where cl.transfer_id = $1
        order by i.name`,
      [transferId],
    ),
    sql<
      Omit<CustodyEvent, "created_at"> & { created_at: Date }
    >(
      `select id::text, action, actor_name, actor_role, counterpart_name,
              lat::float8 as lat, lng::float8 as lng,
              accuracy_m::float8 as accuracy_m, distance_m::float8 as distance_m,
              geofence_ok, geofence_override_reason,
              photo_data_url, signature_data_url, notes, hash, created_at
         from custody_events
        where transfer_id = $1
        order by id asc`,
      [transferId],
    ),
  ]);

  const row = transfer.rows[0];

  return {
    transfer: {
      ...row,
      created_at: row.created_at.toISOString(),
      dispatched_at: row.dispatched_at ? row.dispatched_at.toISOString() : null,
      received_at: row.received_at ? row.received_at.toISOString() : null,
      lines_total: lines.rows.length,
      units_total: lines.rows.reduce((sum, line) => sum + line.qty, 0),
    },
    lines: lines.rows,
    events: events.rows.map((event) => ({
      ...event,
      created_at: event.created_at.toISOString(),
    })),
  };
}

export async function createCustodyTransfer(
  input: NewCustodyTransfer,
): Promise<{ id: string; code: string }> {
  if (input.fromLocationId === input.toLocationId) {
    throw new CustodyError("El origen y el destino no pueden ser iguales", 400);
  }
  if (!input.driverName.trim()) {
    throw new CustodyError("El responsable del transporte es obligatorio", 400);
  }
  if (input.lines.length === 0) {
    throw new CustodyError("La transferencia necesita al menos una línea", 400);
  }

  const client = await pool.connect();

  try {
    await client.query("begin");

    for (const locationId of [input.fromLocationId, input.toLocationId]) {
      const found = await client.query(
        "select 1 from locations where id = $1 and company_id = $2",
        [locationId, input.companyId],
      );
      if (found.rowCount === 0) {
        throw new CustodyError("La ubicación no pertenece a la empresa", 400);
      }
    }

    if (input.vehicleId) {
      const vehicle = await client.query(
        "select 1 from vehicles where id = $1 and company_id = $2",
        [input.vehicleId, input.companyId],
      );
      if (vehicle.rowCount === 0) {
        throw new CustodyError("El vehículo no pertenece a la empresa", 400);
      }
    }

    const code = newTransferCode();

    const transfer = await client.query<{ id: string }>(
      `insert into custody_transfers
         (company_id, code, reference, vehicle_id, from_location_id,
          to_location_id, driver_name, seal, notes, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning id`,
      [
        input.companyId,
        code,
        input.reference ?? null,
        input.vehicleId ?? null,
        input.fromLocationId,
        input.toLocationId,
        input.driverName.trim(),
        input.seal ?? null,
        input.notes ?? null,
        input.createdBy,
      ],
    );

    const transferId = transfer.rows[0].id;

    for (let index = 0; index < input.lines.length; index += 1) {
      const line = input.lines[index];

      if (!Number.isFinite(line.qty) || line.qty <= 0) {
        throw new CustodyError("Cada línea necesita una cantidad mayor a cero", 400);
      }

      const item = await client.query<{ company_id: string }>(
        "select company_id from items where id = $1",
        [line.itemId],
      );

      if (item.rows[0]?.company_id !== input.companyId) {
        throw new CustodyError("El producto no pertenece a la empresa", 400);
      }

      const scanCode = `${code}-${String(index + 1).padStart(2, "0")}`;

      await client.query(
        `insert into custody_lines (transfer_id, item_id, scan_code, qty)
         values ($1, $2, $3, $4)`,
        [transferId, line.itemId, scanCode, line.qty],
      );
    }

    await client.query("commit");
    return { id: transferId, code };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

function eventHash(input: {
  prevHash: string | null;
  transferId: string;
  action: CustodyAction;
  actorUserId: string;
  actorName: string;
  counterpartName: string;
  lat: number;
  lng: number;
  distanceM: number | null;
  notes: string | null;
  lines: { lineId: string; scanCode: string; qty: number }[];
  createdAt: string;
}): string {
  const payload = JSON.stringify({
    transferId: input.transferId,
    action: input.action,
    actorUserId: input.actorUserId,
    actorName: input.actorName,
    counterpartName: input.counterpartName,
    lat: input.lat,
    lng: input.lng,
    distanceM: input.distanceM,
    notes: input.notes,
    lines: input.lines,
    createdAt: input.createdAt,
  });

  return createHash("sha256")
    .update(`${input.prevHash ?? "genesis"}|${payload}`)
    .digest("hex");
}

export async function recordCustodyEvent(input: CustodyEventInput): Promise<{
  status: CustodyStatus;
  geofenceOk: boolean | null;
  distanceM: number | null;
}> {
  const photo = checkEvidence(input.photo, MAX_PHOTO_CHARS, "Foto");
  const signature = checkEvidence(
    input.signature,
    MAX_SIGNATURE_CHARS,
    "Firma",
  );

  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
    throw new CustodyError(
      "Necesitamos tu ubicación para validar la geocerca",
      400,
    );
  }

  if (!input.counterpartName?.trim()) {
    throw new CustodyError("Falta el nombre de la contraparte", 400);
  }

  if (input.action !== "dispute" && (!photo || !signature)) {
    throw new CustodyError(
      "La evidencia es obligatoria: foto y firma en cada traspaso",
      400,
    );
  }

  const client = await pool.connect();

  try {
    await client.query("begin");

    const transferResult = await client.query<{
      id: string;
      status: CustodyStatus;
      from_location_id: string;
      to_location_id: string;
      driver_name: string;
    }>(
      `select id, status, from_location_id, to_location_id, driver_name
         from custody_transfers
        where id = $1 and company_id = $2
        for update`,
      [input.transferId, input.companyId],
    );

    if (transferResult.rowCount === 0) {
      throw new CustodyError("Transferencia no encontrada", 404);
    }

    const transfer = transferResult.rows[0];

    if (input.action === "load" && transfer.status !== "draft") {
      throw new CustodyError("Solo se puede cargar una transferencia en borrador", 409);
    }
    if (input.action === "receive" && transfer.status !== "in_transit") {
      throw new CustodyError(
        "Solo se puede recibir una transferencia en tránsito",
        409,
      );
    }
    if (
      input.action === "dispute" &&
      transfer.status !== "in_transit" &&
      transfer.status !== "received"
    ) {
      throw new CustodyError("No se puede disputar en este estado", 409);
    }

    const lines = await client.query<{
      id: string;
      item_id: string;
      scan_code: string;
      qty: string;
      loaded_qty: string | null;
    }>(
      `select id, item_id, scan_code, qty::text, loaded_qty::text
         from custody_lines
        where transfer_id = $1
        order by created_at`,
      [input.transferId],
    );

    const locationId =
      input.action === "load" ? transfer.from_location_id : transfer.to_location_id;

    const fence =
      input.action === "dispute"
        ? { distanceM: null, ok: null }
        : await assertGeofence(client, {
            locationId,
            companyId: input.companyId,
            lat: input.lat,
            lng: input.lng,
            actorRole: input.actorRole,
            overrideReason: input.overrideReason ?? null,
          });

    let nextStatus: CustodyStatus = transfer.status;
    const createdAt = new Date().toISOString();

    if (input.action === "load") {
      const provided = new Map(input.lines.map((line) => [line.lineId, line]));

      for (const line of lines.rows) {
        const entry = provided.get(line.id);
        if (!entry) {
          throw new CustodyError(
            "Falta escanear una de las líneas de la transferencia",
            400,
          );
        }
        if (entry.scanCode.trim() !== line.scan_code) {
          throw new CustodyError(
            `El código escaneado no coincide con ${line.scan_code}`,
            400,
          );
        }
        if (!Number.isFinite(entry.qty) || entry.qty <= 0 || entry.qty > Number(line.qty)) {
          throw new CustodyError(
            "La cantidad cargada debe ser mayor a cero y no superar lo declarado",
            400,
          );
        }

        await moveStockTx(client, {
          companyId: input.companyId,
          itemId: line.item_id,
          qty: entry.qty,
          from: { locationId: transfer.from_location_id, status: "available" },
          to: { locationId: transfer.from_location_id, status: "in_transit" },
          reason: `custodia:carga:${transfer.driver_name}`,
          refType: "custody",
          refId: input.transferId,
          createdBy: input.actorName,
        });

        await client.query(
          "update custody_lines set loaded_qty = $2 where id = $1",
          [line.id, entry.qty],
        );
      }

      nextStatus = "in_transit";
    }

    if (input.action === "receive") {
      const provided = new Map(input.lines.map((line) => [line.lineId, line]));

      for (const line of lines.rows) {
        const entry = provided.get(line.id);
        if (!entry) {
          throw new CustodyError(
            "Falta escanear una de las líneas de la transferencia",
            400,
          );
        }
        if (entry.scanCode.trim() !== line.scan_code) {
          throw new CustodyError(
            `El código escaneado no coincide con ${line.scan_code}`,
            400,
          );
        }

        const loaded = Number(line.loaded_qty ?? 0);
        if (loaded <= 0) {
          throw new CustodyError("La transferencia no tiene carga registrada", 409);
        }
        if (!Number.isFinite(entry.qty) || entry.qty < 0 || entry.qty > loaded) {
          throw new CustodyError(
            "La cantidad recibida no puede superar la cargada",
            400,
          );
        }

        const missing = loaded - entry.qty;

        if (entry.qty > 0) {
          await moveStockTx(client, {
            companyId: input.companyId,
            itemId: line.item_id,
            qty: entry.qty,
            from: { locationId: transfer.from_location_id, status: "in_transit" },
            to: { locationId: transfer.to_location_id, status: "available" },
            reason: "custodia:recepción",
            refType: "custody",
            refId: input.transferId,
            createdBy: input.actorName,
          });
        }

        if (missing > 0) {
          await moveStockTx(client, {
            companyId: input.companyId,
            itemId: line.item_id,
            qty: missing,
            from: { locationId: transfer.from_location_id, status: "in_transit" },
            to: { locationId: transfer.from_location_id, status: "blocked" },
            reason: "custodia:faltante",
            refType: "custody",
            refId: input.transferId,
            createdBy: input.actorName,
          });
        }

        await client.query(
          `update custody_lines
              set received_qty = $2, variance = $2 - qty
            where id = $1`,
          [line.id, entry.qty],
        );
      }

      const hasVariance = input.lines.some(
        (line) =>
          Math.abs(
            line.qty -
              Number(lines.rows.find((row) => row.id === line.lineId)?.qty ?? 0),
          ) > 0.0001,
      );

      nextStatus = hasVariance ? "disputed" : "received";
    }

    if (input.action === "dispute") {
      if (typeof input.notes !== "string" || input.notes.trim() === "") {
        throw new CustodyError("La disputa necesita un motivo", 400);
      }
      nextStatus = "disputed";
    }

    const last = await client.query<{ hash: string }>(
      "select hash from custody_events where transfer_id = $1 order by id desc limit 1",
      [input.transferId],
    );

    const prevHash = last.rows[0]?.hash ?? null;
    const hash = eventHash({
      prevHash,
      transferId: input.transferId,
      action: input.action,
      actorUserId: input.actorUserId,
      actorName: input.actorName,
      counterpartName: input.counterpartName.trim(),
      lat: input.lat,
      lng: input.lng,
      distanceM: fence.distanceM,
      notes: input.notes ?? null,
      lines: input.lines,
      createdAt,
    });

    await client.query(
      `insert into custody_events
         (company_id, transfer_id, action, actor_user_id, actor_name, actor_role,
          counterpart_name, lat, lng, accuracy_m, distance_m, geofence_ok,
          geofence_override_reason, photo_data_url, signature_data_url,
          notes, prev_hash, hash, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
               $13, $14, $15, $16, $17, $18, $19)`,
      [
        input.companyId,
        input.transferId,
        input.action,
        input.actorUserId,
        input.actorName,
        input.actorRole,
        input.counterpartName.trim(),
        input.lat,
        input.lng,
        input.accuracyM ?? null,
        fence.distanceM,
        fence.ok,
        input.overrideReason ?? null,
        photo,
        signature,
        input.notes ?? null,
        prevHash,
        hash,
        createdAt,
      ],
    );

    await client.query(
      `update custody_transfers
          set status = $2,
              custodian_name = $3,
              custodian_user_id = case when $4 = 'receive' then null else custodian_user_id end,
              dispatched_at = case when $4 = 'load' then now() else dispatched_at end,
              received_at = case when $4 = 'receive' then now() else received_at end,
              dispute_reason = case
                when $2 = 'disputed' then coalesce($5, dispute_reason, 'Diferencia en recepción')
                else dispute_reason
              end
        where id = $1`,
      [
        input.transferId,
        nextStatus,
        input.counterpartName.trim(),
        input.action,
        input.notes ?? null,
      ],
    );

    await client.query("commit");
    return {
      status: nextStatus,
      geofenceOk: fence.ok,
      distanceM: fence.distanceM,
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
