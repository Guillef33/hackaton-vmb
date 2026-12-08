import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { sql } from "@/lib/db";
import { withTenant } from "@/lib/tenant";
import { isSafeImageSource } from "@/lib/validation";
import type {
  FieldTicket,
  FieldTicketLine,
  FieldTicketStatus,
  StandbyInterval,
  TripCheck,
  TripCustody,
  TripDetail,
  TripStatus,
  TripSummary,
  TripTimelineEntry,
} from "@/lib/logistics-constants";

export class LogisticsError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type TripRow = {
  id: string;
  code: string;
  status: TripStatus;
  operator_name: string | null;
  service_type: string | null;
  driver_name: string | null;
  driver_document: string | null;
  vehicle_id: string | null;
  vehicle_plate: string | null;
  cargo_type: string | null;
  cargo_description: string | null;
  qty: number | null;
  unit: string;
  origin_site_id: string | null;
  destination_site_id: string | null;
  origin_name: string | null;
  destination_name: string | null;
  dispatch_check_id: string | null;
  scheduled_for: string | null;
  dispatched_at: string | null;
  received_at: string | null;
  closed_at: string | null;
  notes: string | null;
  created_at: string;
  remito_code: string | null;
  remito_id: string | null;
  ticket_code: string | null;
  ticket_status: FieldTicketStatus | null;
  check_result: string | null;
  check_overridden: boolean;
};

const TRIP_SELECT = `
  select t.id, t.code, t.status, t.operator_name, t.service_type, t.driver_name,
         t.driver_document, t.vehicle_id, v.plate as vehicle_plate,
         t.cargo_type, t.cargo_description, t.qty::float8 as qty, t.unit,
         t.origin_site_id, t.destination_site_id,
         os.name as origin_name, ds.name as destination_name,
         t.dispatch_check_id,
         t.scheduled_for::text as scheduled_for,
         t.dispatched_at::text as dispatched_at,
         t.received_at::text as received_at,
         t.closed_at::text as closed_at,
         t.notes, t.created_at::text as created_at,
         r.code as remito_code, r.id as remito_id,
         ft.code as ticket_code, ft.status as ticket_status,
         dc.result as check_result,
         (dc.override_reason is not null) as check_overridden
    from trips t
    left join vehicles v on v.id = t.vehicle_id
    left join sites os on os.id = t.origin_site_id
    left join sites ds on ds.id = t.destination_site_id
    left join lateral (
      select id, code from remitos
       where trip_id = t.id
       order by issued_at desc limit 1
    ) r on true
    left join lateral (
      select code, status from field_tickets
       where trip_id = t.id
       order by created_at desc limit 1
    ) ft on true
    left join dispatch_checks dc on dc.id = t.dispatch_check_id
`;

function mapTripSummary(row: TripRow): TripSummary {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    operator_name: row.operator_name,
    service_type: row.service_type,
    driver_name: row.driver_name,
    vehicle_plate: row.vehicle_plate,
    cargo_type: row.cargo_type,
    destination_name: row.destination_name,
    scheduled_for: row.scheduled_for,
    created_at: row.created_at,
    remito_code: row.remito_code,
    remito_id: row.remito_id,
    ticket_code: row.ticket_code,
    ticket_status: row.ticket_status,
    check_result: row.check_result,
    check_overridden: row.check_overridden,
  };
}

export async function listTrips(companyId: string): Promise<TripSummary[]> {
  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<TripRow>(
      `${TRIP_SELECT} where t.company_id = $1 order by t.created_at desc`,
      [companyId],
    );
    return rows.map(mapTripSummary);
  });
}

export async function listTripOptions(companyId: string): Promise<{
  vehicles: { id: string; plate: string }[];
  sites: { id: string; name: string }[];
}> {
  return withTenant(companyId, async (client) => {
    const [vehicles, sites] = await Promise.all([
      client.query<{ id: string; plate: string }>(
        "select id, plate from vehicles where company_id = $1 order by plate",
        [companyId],
      ),
      client.query<{ id: string; name: string }>(
        "select id, name from sites where company_id = $1 order by name",
        [companyId],
      ),
    ]);
    return { vehicles: vehicles.rows, sites: sites.rows };
  });
}

type TicketRow = {
  id: string;
  code: string;
  status: FieldTicketStatus;
  service_type: string | null;
  started_at: string | null;
  ended_at: string | null;
  receiver_name: string | null;
  receiver_doc: string | null;
  receiver_role: string | null;
  photo_data_url: string | null;
  signature_data_url: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  hash: string | null;
  notes: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

async function loadTickets(
  client: PoolClient,
  companyId: string,
  tripId: string,
): Promise<FieldTicket[]> {
  const { rows: tickets } = await client.query<TicketRow>(
    `select id, code, status, service_type,
            started_at::text as started_at, ended_at::text as ended_at,
            receiver_name, receiver_doc, receiver_role, photo_data_url,
            signature_data_url, lat::float8 as lat, lng::float8 as lng,
            accuracy_m::float8 as accuracy_m, hash, notes, approved_by,
            approved_at::text as approved_at, created_at::text as created_at
       from field_tickets
      where company_id = $1 and trip_id = $2
      order by created_at desc`,
    [companyId, tripId],
  );

  if (tickets.length === 0) return [];

  const ids = tickets.map((ticket) => ticket.id);

  const [{ rows: lines }, { rows: standby }] = await Promise.all([
    client.query<FieldTicketLine & { ticket_id: string }>(
      `select id, ticket_id, description, qty::float8 as qty, unit,
              unit_price::float8 as unit_price,
              (qty * unit_price)::float8 as amount
         from field_ticket_lines
        where ticket_id = any($1::uuid[])
        order by created_at`,
      [ids],
    ),
    client.query<StandbyInterval & { ticket_id: string }>(
      `select id, ticket_id, started_at::text as started_at,
              ended_at::text as ended_at, minutes, reason,
              rate::float8 as rate,
              (minutes / 60.0 * rate)::float8 as amount
         from standby_intervals
        where ticket_id = any($1::uuid[])
        order by started_at`,
      [ids],
    ),
  ]);

  return tickets.map((ticket) => {
    const ticketLines = lines
      .filter((line) => line.ticket_id === ticket.id)
      .map((line) => ({
        id: line.id,
        description: line.description,
        qty: line.qty,
        unit: line.unit,
        unit_price: line.unit_price,
        amount: line.amount,
      }));
    const ticketStandby = standby
      .filter((interval) => interval.ticket_id === ticket.id)
      .map((interval) => ({
        id: interval.id,
        started_at: interval.started_at,
        ended_at: interval.ended_at,
        minutes: interval.minutes,
        reason: interval.reason,
        rate: interval.rate,
        amount: interval.amount,
      }));
    const linesTotal = ticketLines.reduce((acc, line) => acc + line.amount, 0);
    const standbyTotal = ticketStandby.reduce(
      (acc, interval) => acc + interval.amount,
      0,
    );

    return {
      ...ticket,
      lines: ticketLines,
      standby: ticketStandby,
      lines_total: linesTotal,
      standby_total: standbyTotal,
      total: linesTotal + standbyTotal,
    };
  });
}

export async function getTrip(
  companyId: string,
  tripId: string,
): Promise<TripDetail | null> {
  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<TripRow>(
      `${TRIP_SELECT} where t.company_id = $1 and t.id = $2`,
      [companyId, tripId],
    );

    const row = rows[0];
    if (!row) return null;

    const { rows: checks } = row.dispatch_check_id
      ? await client.query<TripCheck>(
          `select id, result, reasons, override_reason, overridden_by,
                  overridden_at::text as overridden_at, checked_by,
                  created_at::text as created_at
             from dispatch_checks
            where id = $1 and company_id = $2`,
          [row.dispatch_check_id, companyId],
        )
      : { rows: [] as TripCheck[] };

    const { rows: custody } = await client.query<TripCustody>(
      `select ct.id, ct.code, ct.status, ct.driver_name,
              (select count(*) from custody_events ce where ce.transfer_id = ct.id)::int as events,
              ct.received_at::text as received_at
         from custody_transfers ct
        where ct.company_id = $1 and ct.trip_id = $2
        order by ct.created_at desc`,
      [companyId, tripId],
    );

    const tickets = await loadTickets(client, companyId, tripId);
    const check = checks[0] ?? null;

    const timeline: TripTimelineEntry[] = [
      {
        at: row.created_at,
        kind: "trip",
        title: `Viaje ${row.code} creado`,
        detail: row.destination_name
          ? `Destino ${row.destination_name}`
          : "Sin destino cargado",
      },
    ];

    if (check) {
      timeline.push({
        at: check.created_at,
        kind: "gate",
        title: `Gate: ${check.result}`,
        detail:
          check.reasons.length > 0
            ? `${check.reasons.length} requisitos evaluados`
            : "Sin requisitos configurados",
      });
      if (check.override_reason) {
        timeline.push({
          at: check.overridden_at ?? check.created_at,
          kind: "override",
          title: "Override auditado",
          detail: `${check.overridden_by ?? "—"}: ${check.override_reason}`,
        });
      }
    }

    if (row.dispatched_at) {
      timeline.push({
        at: row.dispatched_at,
        kind: "remito",
        title: row.remito_code
          ? `Despachado con ${row.remito_code}`
          : "Despachado sin remito vinculado",
        detail: "Salida del depósito",
      });
    }

    for (const transfer of custody) {
      timeline.push({
        at: transfer.received_at ?? row.dispatched_at ?? row.created_at,
        kind: "custody",
        title: `Custodia ${transfer.code}: ${transfer.status}`,
        detail: `${transfer.events} eventos de evidencia`,
      });
    }

    for (const ticket of tickets) {
      timeline.push({
        at: ticket.approved_at ?? ticket.created_at,
        kind: "ticket",
        title: `Field ticket ${ticket.code}: ${ticket.status}`,
        detail:
          ticket.receiver_name !== null
            ? `Recibido por ${ticket.receiver_name}`
            : "Sin receptor identificado",
      });
    }

    if (row.received_at) {
      timeline.push({
        at: row.received_at,
        kind: "status",
        title: "Recepción confirmada",
        detail: "Fin del traslado",
      });
    }

    if (row.closed_at) {
      timeline.push({
        at: row.closed_at,
        kind: "status",
        title: "Viaje cerrado",
        detail: "Listo para certificar y facturar",
      });
    }

    timeline.sort((a, b) => b.at.localeCompare(a.at));

    return {
      ...mapTripSummary(row),
      driver_document: row.driver_document,
      cargo_description: row.cargo_description,
      qty: row.qty,
      unit: row.unit,
      origin_name: row.origin_name,
      notes: row.notes,
      dispatch_check_id: row.dispatch_check_id,
      dispatched_at: row.dispatched_at,
      received_at: row.received_at,
      closed_at: row.closed_at,
      check,
      custody,
      tickets,
      timeline,
    };
  });
}

async function nextCode(
  client: PoolClient,
  companyId: string,
  prefix: string,
  table: "trips" | "field_tickets",
): Promise<string> {
  const { rows } = await client.query<{ n: number }>(
    `select coalesce(max(substring(code from ${prefix.length + 3})::int), 0) + 1 as n
       from ${table}
      where company_id = $1 and code ~ $2`,
    [companyId, `^${prefix}-[0-9]+$`],
  );
  return `${prefix}-${String(rows[0]?.n ?? 1).padStart(4, "0")}`;
}

export type CreateTripInput = {
  companyId: string;
  checkId?: string | null;
  operatorName?: string | null;
  serviceType?: string | null;
  cargoDescription?: string | null;
  qty?: number | null;
  unit?: string | null;
  scheduledFor?: string | null;
  notes?: string | null;
  createdBy: string;
};

export async function createTrip(input: CreateTripInput): Promise<TripSummary> {
  return withTenant(input.companyId, async (client) => {
    type CheckForTrip = {
      id: string;
      result: "ready" | "warning" | "blocked";
      vehicle_id: string | null;
      driver_name: string | null;
      driver_document: string | null;
      cargo_type: string | null;
      origin_site_id: string | null;
      destination_site_id: string | null;
      override_reason: string | null;
    };

    let check: CheckForTrip | null = null;

    if (input.checkId) {
      const { rows } = await client.query<CheckForTrip>(
        `select id, result, vehicle_id, driver_name, driver_document,
                cargo_type, origin_site_id, destination_site_id, override_reason
           from dispatch_checks
          where id = $1 and company_id = $2`,
        [input.checkId, input.companyId],
      );
      check = rows[0] ?? null;
      if (!check) {
        throw new LogisticsError("El control de despacho no existe", 404);
      }
    }

    const code = await nextCode(client, input.companyId, "V", "trips");
    const blocked =
      check !== null &&
      check.result === "blocked" &&
      check.override_reason === null;

    const status: TripStatus = blocked ? "docs_pending" : "ready";

    const { rows } = await client.query<TripRow>(
      `with inserted as (
         insert into trips
           (company_id, code, operator_name, service_type, status, vehicle_id,
            driver_name, driver_document, cargo_type, cargo_description, qty,
            unit, origin_site_id, destination_site_id, dispatch_check_id,
            scheduled_for, notes, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
                 $14, $15, $16, $17, $18)
         returning *
       )
       select t.id, t.code, t.status, t.operator_name, t.service_type,
              t.driver_name, t.driver_document, t.vehicle_id,
              v.plate as vehicle_plate, t.cargo_type, t.cargo_description,
              t.qty::float8 as qty, t.unit, t.origin_site_id,
              t.destination_site_id, os.name as origin_name,
              ds.name as destination_name, t.dispatch_check_id,
              t.scheduled_for::text as scheduled_for,
              t.dispatched_at::text as dispatched_at,
              t.received_at::text as received_at, t.closed_at::text as closed_at,
              t.notes, t.created_at::text as created_at,
              null::text as remito_code, null::uuid as remito_id,
              null::text as ticket_code, null::text as ticket_status,
              $19::text as check_result, false as check_overridden
         from inserted t
         left join vehicles v on v.id = t.vehicle_id
         left join sites os on os.id = t.origin_site_id
         left join sites ds on ds.id = t.destination_site_id`,
      [
        input.companyId,
        code,
        input.operatorName?.trim() || null,
        input.serviceType?.trim() || null,
        status,
        check?.vehicle_id ?? null,
        check?.driver_name ?? null,
        check?.driver_document ?? null,
        check?.cargo_type ?? null,
        input.cargoDescription?.trim() || null,
        input.qty ?? null,
        input.unit?.trim() || "unidad",
        check?.origin_site_id ?? null,
        check?.destination_site_id ?? null,
        check?.id ?? null,
        input.scheduledFor || null,
        input.notes?.trim() || null,
        input.createdBy,
        check?.result ?? null,
      ],
    );

    return mapTripSummary(rows[0]);
  });
}

const TRIP_TRANSITIONS: Record<
  string,
  { from: TripStatus[]; to: TripStatus }
> = {
  dispatch: { from: ["ready"], to: "dispatched" },
  receive: { from: ["dispatched"], to: "received" },
  close: { from: ["received"], to: "closed" },
  dispute: { from: ["ready", "dispatched", "received"], to: "disputed" },
  reopen: { from: ["disputed"], to: "ready" },
};

export async function updateTripStatus(
  companyId: string,
  tripId: string,
  action: string,
): Promise<TripStatus> {
  const transition = TRIP_TRANSITIONS[action];
  if (!transition) {
    throw new LogisticsError("Acción de viaje inválida");
  }

  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<{ status: TripStatus }>(
      "select status from trips where id = $1 and company_id = $2 for update",
      [tripId, companyId],
    );
    const current = rows[0]?.status;
    if (!current) {
      throw new LogisticsError("Viaje no encontrado", 404);
    }
    if (!transition.from.includes(current)) {
      throw new LogisticsError(
        `No se puede pasar de ${current} a ${transition.to}`,
        409,
      );
    }

    if (action === "dispatch") {
      const { rows: remitos } = await client.query<{ n: number }>(
        "select count(*)::int as n from remitos where trip_id = $1 and status = 'issued'",
        [tripId],
      );
      if ((remitos[0]?.n ?? 0) === 0) {
        throw new LogisticsError(
          "Emití el remito antes de despachar el viaje",
          409,
        );
      }
    }

    const temporal =
      action === "dispatch"
        ? "dispatched_at = now(),"
        : action === "receive"
          ? "received_at = now(),"
          : action === "close"
            ? "closed_at = now(),"
            : "";

    await client.query(
      `update trips
          set status = $3, ${temporal} updated_at = now()
        where id = $1 and company_id = $2`,
      [tripId, companyId, transition.to],
    );

    return transition.to;
  });
}

export type NewFieldTicket = {
  companyId: string;
  tripId: string;
  serviceType?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  receiverName: string;
  receiverDoc?: string | null;
  receiverRole?: string | null;
  photoDataUrl?: string | null;
  signatureDataUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  accuracyM?: number | null;
  notes?: string | null;
  lines: { description: string; qty: number; unit: string; unitPrice: number }[];
  standby: {
    startedAt: string;
    endedAt: string;
    reason?: string | null;
    rate: number;
  }[];
  createdBy: string;
};

function dataUrlOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  return isSafeImageSource(value) ? value : null;
}

function ticketHash(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

export async function createFieldTicket(
  input: NewFieldTicket,
): Promise<FieldTicket> {
  if (!input.receiverName.trim()) {
    throw new LogisticsError("Falta el nombre del receptor");
  }
  if (input.lines.length === 0 && input.standby.length === 0) {
    throw new LogisticsError("Agregá al menos un ítem o un intervalo de espera");
  }

  for (const line of input.lines) {
    if (!line.description.trim() || !Number.isFinite(line.qty) || line.qty <= 0) {
      throw new LogisticsError("Ítem inválido: descripción y cantidad mayor a cero");
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
      throw new LogisticsError("Precio unitario inválido");
    }
  }

  for (const interval of input.standby) {
    const start = new Date(interval.startedAt).getTime();
    const end = new Date(interval.endedAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new LogisticsError("Intervalo de espera inválido");
    }
    if (!Number.isFinite(interval.rate) || interval.rate < 0) {
      throw new LogisticsError("Tarifa de espera inválida");
    }
  }

  return withTenant(input.companyId, async (client) => {
    const { rows: trips } = await client.query<{ id: string; code: string }>(
      "select id, code from trips where id = $1 and company_id = $2",
      [input.tripId, input.companyId],
    );
    if (!trips[0]) {
      throw new LogisticsError("Viaje no encontrado", 404);
    }

    const code = await nextCode(client, input.companyId, "FT", "field_tickets");

    const standby = input.standby.map((interval) => ({
      ...interval,
      minutes: Math.round(
        (new Date(interval.endedAt).getTime() -
          new Date(interval.startedAt).getTime()) /
          60_000,
      ),
    }));

    const hash = ticketHash({
      code,
      trip: trips[0].code,
      receiver: input.receiverName.trim(),
      started_at: input.startedAt ?? null,
      ended_at: input.endedAt ?? null,
      lines: input.lines,
      standby,
      evidence: {
        photo: Boolean(input.photoDataUrl),
        signature: Boolean(input.signatureDataUrl),
        lat: input.lat ?? null,
        lng: input.lng ?? null,
      },
    });

    const { rows } = await client.query<{ id: string }>(
      `insert into field_tickets
         (company_id, trip_id, code, status, service_type, started_at, ended_at,
          receiver_name, receiver_doc, receiver_role, photo_data_url,
          signature_data_url, lat, lng, accuracy_m, hash, notes, created_by)
       values ($1, $2, $3, 'submitted', $4, $5, $6, $7, $8, $9, $10, $11,
               $12, $13, $14, $15, $16, $17)
       returning id`,
      [
        input.companyId,
        input.tripId,
        code,
        input.serviceType?.trim() || null,
        input.startedAt || null,
        input.endedAt || null,
        input.receiverName.trim(),
        input.receiverDoc?.trim() || null,
        input.receiverRole?.trim() || null,
        dataUrlOrNull(input.photoDataUrl),
        dataUrlOrNull(input.signatureDataUrl),
        input.lat ?? null,
        input.lng ?? null,
        input.accuracyM ?? null,
        hash,
        input.notes?.trim() || null,
        input.createdBy,
      ],
    );

    const ticketId = rows[0].id;

    for (const line of input.lines) {
      await client.query(
        `insert into field_ticket_lines
           (ticket_id, description, qty, unit, unit_price)
         values ($1, $2, $3, $4, $5)`,
        [
          ticketId,
          line.description.trim(),
          line.qty,
          line.unit.trim() || "unidad",
          line.unitPrice,
        ],
      );
    }

    for (const interval of standby) {
      await client.query(
        `insert into standby_intervals
           (ticket_id, started_at, ended_at, minutes, reason, rate)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          ticketId,
          interval.startedAt,
          interval.endedAt,
          interval.minutes,
          interval.reason?.trim() || null,
          interval.rate,
        ],
      );
    }

    const tickets = await loadTickets(client, input.companyId, input.tripId);
    const created = tickets.find((ticket) => ticket.id === ticketId);
    if (!created) {
      throw new LogisticsError("No se pudo leer el field ticket creado", 500);
    }
    return created;
  });
}

const TICKET_ACTIONS: Record<
  string,
  { from: FieldTicketStatus[]; to: FieldTicketStatus }
> = {
  accept: { from: ["submitted", "disputed"], to: "accepted" },
  dispute: { from: ["submitted", "accepted"], to: "disputed" },
  invoice: { from: ["accepted"], to: "invoiced" },
};

export async function updateFieldTicketStatus(
  companyId: string,
  ticketId: string,
  action: string,
  actor: string,
): Promise<FieldTicketStatus> {
  const transition = TICKET_ACTIONS[action];
  if (!transition) {
    throw new LogisticsError("Acción de field ticket inválida");
  }

  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<{
      status: FieldTicketStatus;
      trip_id: string;
    }>(
      "select status, trip_id from field_tickets where id = $1 and company_id = $2 for update",
      [ticketId, companyId],
    );
    const current = rows[0];
    if (!current) {
      throw new LogisticsError("Field ticket no encontrado", 404);
    }
    if (!transition.from.includes(current.status)) {
      throw new LogisticsError(
        `No se puede pasar de ${current.status} a ${transition.to}`,
        409,
      );
    }

    await client.query(
      `update field_tickets
          set status = $3,
              approved_by = case when $3 = 'accepted' then $4 else approved_by end,
              approved_at = case when $3 = 'accepted' then now() else approved_at end,
              updated_at = now()
        where id = $1 and company_id = $2`,
      [ticketId, companyId, transition.to, actor],
    );

    if (transition.to === "accepted") {
      await client.query(
        `update trips
            set status = case when status = 'dispatched' then 'received' else status end,
                received_at = case when received_at is null then now() else received_at end,
                updated_at = now()
          where id = $1 and company_id = $2`,
        [current.trip_id, companyId],
      );
    }

    if (transition.to === "disputed") {
      await client.query(
        `update trips set status = 'disputed', updated_at = now()
          where id = $1 and company_id = $2 and status <> 'closed'`,
        [current.trip_id, companyId],
      );
    }

    if (transition.to === "invoiced") {
      await client.query(
        `update trips
            set status = 'closed', closed_at = coalesce(closed_at, now()),
                updated_at = now()
          where id = $1 and company_id = $2`,
        [current.trip_id, companyId],
      );
    }

    return transition.to;
  });
}

export async function linkCustodyToTrip(input: {
  companyId: string;
  tripId: string;
  custodyId: string;
}): Promise<string> {
  return withTenant(input.companyId, async (client) => {
    const trip = await client.query(
      "select 1 from trips where id = $1 and company_id = $2",
      [input.tripId, input.companyId],
    );
    if ((trip.rowCount ?? 0) === 0) {
      throw new LogisticsError("Viaje no encontrado", 404);
    }

    const { rows } = await client.query<{ code: string }>(
      `update custody_transfers
          set trip_id = $3
        where id = $1 and company_id = $2
        returning code`,
      [input.custodyId, input.companyId, input.tripId],
    );

    const updated = rows[0];
    if (!updated) {
      throw new LogisticsError("Transferencia de custodia no encontrada", 404);
    }
    return updated.code;
  });
}

export async function overrideDispatchCheck(input: {  companyId: string;
  checkId: string;
  reason: string;
  actor: string;
}): Promise<void> {
  const reason = input.reason.trim();
  if (reason.length < 10) {
    throw new LogisticsError(
      "El motivo del override debe tener al menos 10 caracteres",
    );
  }

  await withTenant(input.companyId, async (client) => {
    const { rows } = await client.query<{
      result: string;
      override_reason: string | null;
    }>(
      `select result, override_reason from dispatch_checks
        where id = $1 and company_id = $2 for update`,
      [input.checkId, input.companyId],
    );
    const check = rows[0];
    if (!check) {
      throw new LogisticsError("Control de despacho no encontrado", 404);
    }
    if (check.result === "ready") {
      throw new LogisticsError("El despacho ya estaba habilitado", 409);
    }
    if (check.override_reason) {
      throw new LogisticsError("El control ya tiene un override registrado", 409);
    }

    await client.query(
      `update dispatch_checks
          set override_reason = $3, overridden_by = $4, overridden_at = now()
        where id = $1 and company_id = $2`,
      [input.checkId, input.companyId, reason, input.actor],
    );
  });
}

export type PublicRemito = {
  code: string;
  company_name: string;
  company_cuit: string | null;
  issued_at: string;
  receiver_name: string;
  origin: string;
  destination: string;
  cargo: string;
  qty: number;
  unit: string;
  vehicle_plate: string | null;
  cai: string;
  point_of_sale: number;
  number: number;
  status: string;
  hash: string;
};

/**
 * Proyección pública del remito. Vive fuera de RLS a propósito y expone solo
 * los campos impresos en el documento de traslado.
 */
export async function getPublicRemito(
  code: string,
): Promise<PublicRemito | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^R-[0-9]{1,6}-[0-9]{8}$/.test(normalized)) return null;

  const { rows } = await sql<PublicRemito>(
    `select code, company_name, company_cuit, issued_at::text as issued_at,
            receiver_name, origin, destination, cargo, qty::float8 as qty,
            unit, vehicle_plate, cai, point_of_sale, number, status, hash
       from remito_verifications
      where code = $1`,
    [normalized],
  );

  return rows[0] ?? null;
}
