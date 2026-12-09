import { io } from "next/cache";
import type { PoolClient } from "pg";
import { pool, sql } from "@/lib/db";
import { moveStockTx } from "@/lib/stock-control";

export const DC_COMPANY_SLUG = "3d";
export const DC_CENTER_NAME = "Centro de distribución PIC";
/** Sitio del centro en `sites`: lote industrial 12 del PIC, donde está la planta 3D. */
export const DC_SITE_NAME = "Centro de distribución PIC";
export const PALLET_CAPACITY_KG = 120;

const CARRIER_BY_DESTINATION: Record<string, string> = {
  "Base Añelo": "Transportes del Sur",
  "Planta Neuquén": "Andreani Cargo",
  "Yacimiento Loma Campana": "Transportes del Sur",
};

export class DcError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type DcChannel = "email" | "whatsapp" | "portal" | "phone" | "csv";

export type DcMessage = {
  id: string;
  channel: DcChannel;
  sender: string;
  externalRef: string;
  rawText: string;
  customer: string;
  destination: string;
  lines: Array<{ sku: string; qty: number }>;
  priorityHint: number;
  status: "pending" | "processed";
  receivedLabel: string;
};

export type DcOrderLine = {
  sku: string;
  name: string;
  qty: number;
  unitWeightKg: number;
  weightKg: number;
  shortQty: number;
  /** De qué ubicaciones salió la reserva; `sector` es la clave de la escena 3D. */
  picks: DcPick[];
};

export type DcPick = {
  locationCode: string;
  locationName: string;
  sector: string;
  qty: number;
};

export type DcPallet = {
  code: string;
  units: number;
  weightKg: number;
  carrier: string | null;
  status: string;
  lines: Array<{ sku: string; name: string; qty: number }>;
};

export type DcOrder = {
  code: string;
  customer: string;
  destination: string;
  priority: number;
  dueLabel: string;
  status: string;
  sourceCount: number;
  lineCount: number;
  totalUnits: number;
  totalWeightKg: number;
  carrier: string | null;
  createdLabel: string;
  lines: DcOrderLine[];
  pallets: DcPallet[];
};

export type DcStep = {
  no: number;
  name: string;
  detail: string;
  durationMs: number;
};

export type DcRun = {
  id: string;
  messageCount: number;
  lineCount: number;
  startedLabel: string;
  steps: DcStep[];
};

export type DcState = {
  company: { slug: string; name: string };
  center: string;
  site: { name: string; lat: number; lng: number } | null;
  messages: DcMessage[];
  order: DcOrder | null;
  run: DcRun | null;
  stats: {
    messages: number;
    channels: number;
    skus: number;
    units: number;
    pallets: number;
    pending: number;
  };
};

type CompanyRow = { id: string; slug: string; name: string };

type MessageRow = {
  id: string;
  channel: DcChannel;
  sender: string;
  external_ref: string;
  raw_text: string;
  customer: string;
  destination: string;
  request_key: string;
  lines: Array<{ sku: string; qty: number }>;
  priority_hint: number;
  due_at: Date;
  status: "pending" | "processed";
  received_at: Date;
};

type OrderRow = {
  id: string;
  code: string;
  customer: string;
  destination: string;
  priority: number;
  due_at: Date;
  status: string;
  source_count: number;
  line_count: number;
  total_units: number;
  total_weight_kg: number;
  carrier: string | null;
  created_at: Date;
};

type OrderLineRow = {
  sku: string;
  name: string;
  qty: number;
  unit_weight_kg: number;
  short_qty: number;
  allocs: Array<{ locationId: string; qty: number }> | null;
};

type LocationRow = { id: string; code: string; name: string; sector: string };

type PalletRow = {
  id: string;
  code: string;
  units: number;
  weight_kg: number;
  carrier: string | null;
  status: string;
  sku: string | null;
  name: string | null;
  qty: number | null;
};

type RunRow = {
  id: string;
  message_count: number;
  line_count: number;
  started_at: Date;
};

const DUE_FORMAT = new Intl.DateTimeFormat("es-AR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

function formatDue(value: Date | string): string {
  return DUE_FORMAT.format(new Date(value));
}

function formatRelative(value: Date | string): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60_000));

  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;

  return `hace ${Math.round(hours / 24)} d`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function assertQty(value: number): number {
  const qty = Number(value);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new DcError("Cantidad inválida en el mensaje", 400);
  }
  return qty;
}

async function findCompany(slug: string): Promise<CompanyRow> {
  const { rows } = await sql<CompanyRow>(
    "select id, slug, name from companies where slug = $1",
    [slug],
  );
  const company = rows[0];
  if (!company) {
    throw new DcError(`No existe la empresa ${slug}`, 404);
  }
  return company;
}

async function readDcState(company: CompanyRow): Promise<DcState> {
  const [messagesResult, orderResult, runResult, siteResult] = await Promise.all([
    sql<MessageRow>(
      `select id, channel, sender, external_ref, raw_text, customer,
              destination, request_key, lines, priority_hint, due_at,
              status, received_at
         from dc_intake_messages
        where company_id = $1
        order by received_at desc`,
      [company.id],
    ),
    sql<OrderRow>(
      `select id, code, customer, destination, priority, due_at, status,
              source_count, line_count,
              total_units::float8 as total_units,
              total_weight_kg::float8 as total_weight_kg,
              carrier, created_at
         from dc_orders
        where company_id = $1
        order by created_at desc
        limit 1`,
      [company.id],
    ),
    sql<RunRow>(
      `select id, message_count, line_count, started_at
         from dc_bot_runs
        where company_id = $1
        order by started_at desc
        limit 1`,
      [company.id],
    ),
    sql<{ name: string; lat: number | null; lng: number | null }>(
      `select name, lat::float8 as lat, lng::float8 as lng
         from sites
        where company_id = $1 and name = $2`,
      [company.id, DC_SITE_NAME],
    ),
  ]);
  const siteRow = siteResult.rows[0];

  const orderRow = orderResult.rows[0] ?? null;
  const runRow = runResult.rows[0] ?? null;

  const [linesResult, palletsResult, stepsResult] = await Promise.all([
    orderRow
      ? sql<OrderLineRow>(
          `select sku, name, qty::float8 as qty,
                  unit_weight_kg::float8 as unit_weight_kg,
                  short_qty::float8 as short_qty, allocs
             from dc_order_lines
            where order_id = $1
            order by name`,
          [orderRow.id],
        )
      : Promise.resolve({ rows: [] as OrderLineRow[] }),
    orderRow
      ? sql<PalletRow>(
          `select p.id, p.code, p.units::float8 as units,
                  p.weight_kg::float8 as weight_kg, p.carrier, p.status,
                  pl.sku, pl.name, pl.qty::float8 as qty
             from dc_pallets p
             left join dc_pallet_lines pl on pl.pallet_id = p.id
            where p.order_id = $1
            order by p.code, pl.name`,
          [orderRow.id],
        )
      : Promise.resolve({ rows: [] as PalletRow[] }),
    runRow
      ? sql<DcStep>(
          `select step_no as no, name, detail, duration_ms
             from dc_bot_steps
            where run_id = $1
            order by step_no`,
          [runRow.id],
        )
      : Promise.resolve({ rows: [] as DcStep[] }),
  ]);

  const locationIds = new Set<string>();
  for (const row of linesResult.rows) {
    for (const alloc of Array.isArray(row.allocs) ? row.allocs : []) {
      locationIds.add(alloc.locationId);
    }
  }
  const locations = new Map<string, LocationRow>();
  if (locationIds.size > 0) {
    const result = await sql<LocationRow>(
      `select id, code, name, sector
         from locations
        where company_id = $1
          and id in (select jsonb_array_elements_text($2::jsonb)::uuid)`,
      [company.id, JSON.stringify(Array.from(locationIds))],
    );
    for (const row of result.rows) locations.set(row.id, row);
  }

  const palletsById = new Map<string, DcPallet>();
  for (const row of palletsResult.rows) {
    let pallet = palletsById.get(row.id);
    if (!pallet) {
      pallet = {
        code: row.code,
        units: row.units,
        weightKg: row.weight_kg,
        carrier: row.carrier,
        status: row.status,
        lines: [],
      };
      palletsById.set(row.id, pallet);
    }
    if (row.sku && row.name && row.qty !== null) {
      pallet.lines.push({ sku: row.sku, name: row.name, qty: row.qty });
    }
  }

  const messages: DcMessage[] = messagesResult.rows.map((row) => ({
    id: row.id,
    channel: row.channel,
    sender: row.sender,
    externalRef: row.external_ref,
    rawText: row.raw_text,
    customer: row.customer,
    destination: row.destination,
    lines: Array.isArray(row.lines) ? row.lines : [],
    priorityHint: row.priority_hint,
    status: row.status,
    receivedLabel: formatRelative(row.received_at),
  }));

  const order: DcOrder | null = orderRow
    ? {
        code: orderRow.code,
        customer: orderRow.customer,
        destination: orderRow.destination,
        priority: orderRow.priority,
        dueLabel: formatDue(orderRow.due_at),
        status: orderRow.status,
        sourceCount: orderRow.source_count,
        lineCount: orderRow.line_count,
        totalUnits: orderRow.total_units,
        totalWeightKg: orderRow.total_weight_kg,
        carrier: orderRow.carrier,
        createdLabel: formatRelative(orderRow.created_at),
        lines: linesResult.rows.map((row) => ({
          sku: row.sku,
          name: row.name,
          qty: row.qty,
          unitWeightKg: row.unit_weight_kg,
          weightKg: round2(row.qty * row.unit_weight_kg),
          shortQty: row.short_qty,
          picks: (Array.isArray(row.allocs) ? row.allocs : []).flatMap((alloc) => {
            const location = locations.get(alloc.locationId);
            return location
              ? [{
                  locationCode: location.code,
                  locationName: location.name,
                  sector: location.sector,
                  qty: Number(alloc.qty),
                }]
              : [];
          }),
        })),
        pallets: Array.from(palletsById.values()),
      }
    : null;

  const skus = new Set<string>();
  let units = 0;
  for (const message of messages) {
    for (const line of message.lines) {
      skus.add(line.sku);
      units += Number(line.qty) || 0;
    }
  }

  return {
    company: { slug: company.slug, name: company.name },
    center: DC_CENTER_NAME,
    site:
      siteRow && siteRow.lat !== null && siteRow.lng !== null
        ? { name: siteRow.name, lat: siteRow.lat, lng: siteRow.lng }
        : null,
    messages,
    order,
    run: runRow
      ? {
          id: runRow.id,
          messageCount: runRow.message_count,
          lineCount: runRow.line_count,
          startedLabel: formatRelative(runRow.started_at),
          steps: stepsResult.rows,
        }
      : null,
    stats: {
      messages: messages.length,
      channels: new Set(messages.map((message) => message.channel)).size,
      skus: skus.size,
      units: round2(units),
      pallets: order?.pallets.length ?? 0,
      pending: messages.filter((message) => message.status === "pending").length,
    },
  };
}

export async function getDcState(slug: string): Promise<DcState | null> {
  await io();
  const company = await findCompany(slug);
  return readDcState(company);
}

type WorkingLine = {
  itemId: string;
  sku: string;
  name: string;
  qty: number;
  unitWeightKg: number;
  shortQty: number;
  allocs: Array<{ locationId: string; qty: number }>;
};

type PackedPallet = {
  lines: Array<{ sku: string; name: string; qty: number }>;
  units: number;
  weightKg: number;
};

function buildPallets(
  lines: WorkingLine[],
  capacityKg = PALLET_CAPACITY_KG,
): PackedPallet[] {
  const pieces = lines
    .map((line) => ({
      sku: line.sku,
      name: line.name,
      left: line.qty - line.shortQty,
      unitWeightKg: line.unitWeightKg,
    }))
    .filter((piece) => piece.left > 0)
    .sort(
      (a, b) => b.left * b.unitWeightKg - a.left * a.unitWeightKg,
    );

  const pallets: PackedPallet[] = [];
  let current: PackedPallet = { lines: [], units: 0, weightKg: 0 };

  const close = () => {
    if (current.lines.length > 0) {
      pallets.push(current);
      current = { lines: [], units: 0, weightKg: 0 };
    }
  };

  for (const piece of pieces) {
    let left = piece.left;

    while (left > 0) {
      const space = capacityKg - current.weightKg;
      const fit =
        piece.unitWeightKg > 0
          ? Math.floor(space / piece.unitWeightKg)
          : left;
      const wholeFits = fit >= left;

      // Una línea no se parte entre pallets salvo que sola exceda la
      // capacidad del pallet.
      if (!wholeFits && current.lines.length > 0) {
        close();
        continue;
      }

      const take = wholeFits ? left : Math.max(1, Math.min(left, fit));
      const existing = current.lines.find((line) => line.sku === piece.sku);
      if (existing) {
        existing.qty += take;
      } else {
        current.lines.push({ sku: piece.sku, name: piece.name, qty: take });
      }

      current.units += take;
      current.weightKg = round2(
        current.weightKg + take * piece.unitWeightKg,
      );
      left -= take;
    }
  }

  close();
  return pallets;
}

async function allocateLine(
  client: PoolClient,
  companyId: string,
  orderCode: string,
  item: { id: string; sku: string; name: string; weightKg: number },
  qty: number,
  actor: string,
): Promise<WorkingLine> {
  const allocs: Array<{ locationId: string; qty: number }> = [];
  let remaining = qty;

  const balances = await client.query<{ location_id: string; qty: number }>(
    `select location_id, qty::float8 as qty
       from inventory_balances
      where company_id = $1
        and item_id = $2
        and status = 'available'
        and qty > 0
      order by qty desc, location_id`,
    [companyId, item.id],
  );

  for (const balance of balances.rows) {
    if (remaining <= 0) break;

    const take = Math.min(remaining, balance.qty);
    if (take <= 0) continue;

    await moveStockTx(client, {
      companyId,
      itemId: item.id,
      qty: take,
      from: { locationId: balance.location_id, status: "available" },
      to: { locationId: balance.location_id, status: "reserved" },
      reason: `Reserva bot DC ${orderCode}`,
      refType: "dc_order",
      refId: orderCode,
      createdBy: actor,
    });

    allocs.push({ locationId: balance.location_id, qty: take });
    remaining -= take;
  }

  return {
    itemId: item.id,
    sku: item.sku,
    name: item.name,
    qty,
    unitWeightKg: item.weightKg,
    shortQty: round2(Math.max(0, remaining)),
    allocs,
  };
}

export async function runDcBot(
  slug: string,
  actor = "bot@3d.local",
): Promise<DcState> {
  const company = await findCompany(slug);
  const client = await pool.connect();
  const startedAt = Date.now();

  try {
    await client.query("begin");

    const messagesResult = await client.query<MessageRow>(
      `select id, channel, sender, external_ref, raw_text, customer,
              destination, request_key, lines, priority_hint, due_at,
              status, received_at
         from dc_intake_messages
        where company_id = $1 and status = 'pending'
        order by received_at
          for update`,
      [company.id],
    );

    const messages = messagesResult.rows;
    if (messages.length === 0) {
      throw new DcError(
        "No hay mensajes pendientes. Reiniciá la demo para volver a correr el lote.",
        409,
      );
    }

    const receptionDone = Date.now();
    const channels = new Set(messages.map((message) => message.channel));
    const rawLines: Array<{ sku: string; qty: number }> = [];

    for (const message of messages) {
      const lines = Array.isArray(message.lines) ? message.lines : [];
      for (const line of lines) {
        rawLines.push({
          sku: String(line.sku),
          qty: assertQty(Number(line.qty)),
        });
      }
    }

    const skus = Array.from(new Set(rawLines.map((line) => line.sku)));
    const itemsResult = await client.query<{
      id: string;
      sku: string;
      name: string;
      weight_kg: number;
    }>(
      `select id, sku, name, weight_kg::float8 as weight_kg
         from items
        where company_id = $1 and sku = any($2::text[])`,
      [company.id, skus],
    );

    const itemsBySku = new Map(
      itemsResult.rows.map((item) => [item.sku, item]),
    );
    const normalizationDone = Date.now();

    type Group = {
      customer: string;
      destination: string;
      dueAt: Date;
      priority: number;
      messages: MessageRow[];
      lines: Map<string, number>;
      requests: Map<string, Map<string, number>>;
    };

    const groups = new Map<string, Group>();
    for (const message of messages) {
      const dueAt = new Date(message.due_at);
      const key = [
        message.customer,
        message.destination,
        dueAt.toISOString().slice(0, 10),
      ].join("|");

      let group = groups.get(key);
      if (!group) {
        group = {
          customer: message.customer,
          destination: message.destination,
          dueAt,
          priority: message.priority_hint,
          messages: [],
          lines: new Map(),
          requests: new Map(),
        };
        groups.set(key, group);
      }

      group.messages.push(message);
      group.priority = Math.min(group.priority, message.priority_hint);

      // Mismo request_key = el mismo pedido visto en otro canal. Se toma el
      // máximo por SKU para no duplicar cantidades; pedidos distintos suman.
      const requestKey = message.request_key || `MSG-${message.id}`;
      let request = group.requests.get(requestKey);
      if (!request) {
        request = new Map();
        group.requests.set(requestKey, request);
      }

      const lines = Array.isArray(message.lines) ? message.lines : [];
      for (const line of lines) {
        const sku = String(line.sku);
        const qty = assertQty(Number(line.qty));
        request.set(sku, Math.max(request.get(sku) ?? 0, qty));
      }
    }

    for (const group of groups.values()) {
      for (const request of group.requests.values()) {
        for (const [sku, qty] of request) {
          group.lines.set(sku, (group.lines.get(sku) ?? 0) + qty);
        }
      }
    }

    const consolidationDone = Date.now();
    const mergedLineCount = Array.from(groups.values()).reduce(
      (total, group) => total + group.lines.size,
      0,
    );

    const countResult = await client.query<{ count: number }>(
      "select count(*)::int as count from dc_orders where company_id = $1",
      [company.id],
    );
    let nextCode = Number(countResult.rows[0]?.count ?? 0) + 1;

    let totalUnits = 0;
    let totalWeightKg = 0;
    let totalPallets = 0;
    let totalShort = 0;
    let mainOrderId: string | null = null;
    const carriers = new Set<string>();
    let allocMs = 0;
    let packMs = 0;

    for (const group of groups.values()) {
      const code = `ORD-${String(nextCode).padStart(4, "0")}`;
      nextCode += 1;

      const carrier =
        CARRIER_BY_DESTINATION[group.destination] ?? "Transportes del Sur";
      carriers.add(carrier);

      const orderResult = await client.query<{ id: string }>(
        `insert into dc_orders (
           company_id, code, customer, destination, priority, due_at,
           status, source_count
         )
         values ($1, $2, $3, $4, $5, $6, 'picking', $7)
         returning id`,
        [
          company.id,
          code,
          group.customer,
          group.destination,
          group.priority,
          group.dueAt,
          group.messages.length,
        ],
      );
      const orderId = orderResult.rows[0].id;
      if (!mainOrderId) mainOrderId = orderId;

      const workingLines: WorkingLine[] = [];

      for (const [sku, qty] of group.lines) {
        const item = itemsBySku.get(sku);
        if (!item) {
          totalShort += qty;
          workingLines.push({
            itemId: "00000000-0000-0000-0000-000000000000",
            sku,
            name: `${sku} (sin catálogo)`,
            qty,
            unitWeightKg: 0,
            shortQty: qty,
            allocs: [],
          });
          continue;
        }

        const allocStart = Date.now();
        const line = await allocateLine(
          client,
          company.id,
          code,
          {
            id: item.id,
            sku: item.sku,
            name: item.name,
            weightKg: item.weight_kg,
          },
          qty,
          actor,
        );

        workingLines.push(line);
        totalUnits += qty - line.shortQty;
        totalWeightKg += (qty - line.shortQty) * line.unitWeightKg;
        totalShort += line.shortQty;

        await client.query(
          `insert into dc_order_lines (
             order_id, item_id, sku, name, qty, unit_weight_kg,
             short_qty, allocs
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
          [
            orderId,
            item.id,
            item.sku,
            item.name,
            qty,
            item.weight_kg,
            line.shortQty,
            JSON.stringify(line.allocs),
          ],
        );

        allocMs += Date.now() - allocStart;
      }

      const packStart = Date.now();
      const packed = buildPallets(workingLines);
      totalPallets += packed.length;

      for (const [index, pallet] of packed.entries()) {
        const palletCode = `PAL-${code}-${String(index + 1).padStart(2, "0")}`;
        const palletResult = await client.query<{ id: string }>(
          `insert into dc_pallets (
             order_id, code, units, weight_kg, carrier, status
           )
           values ($1, $2, $3, $4, $5, 'packed')
           returning id`,
          [orderId, palletCode, pallet.units, pallet.weightKg, carrier],
        );
        const palletId = palletResult.rows[0].id;

        for (const line of pallet.lines) {
          await client.query(
            `insert into dc_pallet_lines (pallet_id, sku, name, qty)
             values ($1, $2, $3, $4)`,
            [palletId, line.sku, line.name, line.qty],
          );
        }
      }

      packMs += Date.now() - packStart;

      await client.query(
        `update dc_orders
            set status = 'ready',
                line_count = $2,
                total_units = $3,
                total_weight_kg = $4,
                carrier = $5
          where id = $1`,
        [
          orderId,
          group.lines.size,
          round2(
            workingLines.reduce(
              (total, line) => total + line.qty - line.shortQty,
              0,
            ),
          ),
          round2(
            workingLines.reduce(
              (total, line) =>
                total + (line.qty - line.shortQty) * line.unitWeightKg,
              0,
            ),
          ),
          carrier,
        ],
      );

    }

    const finishedAt = Date.now();

    const steps = [
      {
        no: 1,
        name: "Recepción",
        detail: `${messages.length} mensajes · ${channels.size} canales`,
        durationMs: receptionDone - startedAt,
      },
      {
        no: 2,
        name: "Normalización",
        detail: `${rawLines.length} líneas · ${skus.length} SKU`,
        durationMs: normalizationDone - receptionDone,
      },
      {
        no: 3,
        name: "Consolidación",
        detail: `${rawLines.length - mergedLineCount} líneas duplicadas · ${groups.size} orden${groups.size === 1 ? "" : "es"}`,
        durationMs: consolidationDone - normalizationDone,
      },
      {
        no: 4,
        name: "Stock y prioridad",
        detail: `${round2(totalUnits)} u. reservadas · prioridad ${Math.min(...Array.from(groups.values()).map((group) => group.priority))}${totalShort > 0 ? ` · faltante ${round2(totalShort)}` : " · sin faltantes"}`,
        durationMs: allocMs,
      },
      {
        no: 5,
        name: "Packing y handoff",
        detail: `${totalPallets} pallets · ${round2(totalWeightKg)} kg · ${Array.from(carriers).join(" / ")}`,
        durationMs: packMs,
      },
    ];

    const runResult = await client.query<{ id: string }>(
      `insert into dc_bot_runs (
         company_id, order_id, status, message_count, line_count,
         started_at, finished_at, duration_ms
       )
       values ($1, $2, 'ok', $3, $4, to_timestamp($5::double precision / 1000.0), now(), $6)
       returning id`,
      [
        company.id,
        mainOrderId,
        messages.length,
        mergedLineCount,
        startedAt,
        finishedAt - startedAt,
      ],
    );
    const runId = runResult.rows[0].id;

    for (const step of steps) {
      await client.query(
        `insert into dc_bot_steps (run_id, step_no, name, detail, duration_ms)
         values ($1, $2, $3, $4, $5)`,
        [runId, step.no, step.name, step.detail, step.durationMs],
      );
    }

    await client.query(
      `update dc_intake_messages
          set status = 'processed'
        where company_id = $1 and status = 'pending'`,
      [company.id],
    );

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return readDcState(company);
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (!origin || !host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function resetDcDemo(slug: string): Promise<DcState> {
  const company = await findCompany(slug);
  const client = await pool.connect();

  try {
    await client.query("begin");

    const orders = await client.query<{ id: string }>(
      "select id from dc_orders where company_id = $1",
      [company.id],
    );

    for (const order of orders.rows) {
      const lines = await client.query<{
        item_id: string;
        allocs: Array<{ locationId: string; qty: number }>;
      }>(
        "select item_id, allocs from dc_order_lines where order_id = $1",
        [order.id],
      );

      for (const line of lines.rows) {
        const allocs = Array.isArray(line.allocs) ? line.allocs : [];
        for (const alloc of allocs) {
          await moveStockTx(client, {
            companyId: company.id,
            itemId: line.item_id,
            qty: alloc.qty,
            from: { locationId: alloc.locationId, status: "reserved" },
            to: { locationId: alloc.locationId, status: "available" },
            reason: "Reset demo centro de distribución",
            refType: "dc_reset",
          });
        }
      }
    }

    await client.query("delete from dc_bot_runs where company_id = $1", [
      company.id,
    ]);
    await client.query("delete from dc_orders where company_id = $1", [
      company.id,
    ]);
    await client.query(
      "update dc_intake_messages set status = 'pending' where company_id = $1",
      [company.id],
    );

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return readDcState(company);
}
