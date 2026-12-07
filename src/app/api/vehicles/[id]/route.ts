import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
import { isUuid } from "@/lib/validation";

const VEHICLE_STATUSES = ["available", "on_route", "maintenance"] as const;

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
  const body = await request.json().catch(() => null);

  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const current = await sql<{
    plate: string;
    capacity_tons: number;
    status: string;
    current_site_id: string | null;
    lat: number | null;
    lng: number | null;
    company_id: string;
  }>(
    `select plate, capacity_tons::float8 as capacity_tons, status,
            current_site_id, last_lat::float8 as lat, last_lng::float8 as lng,
            company_id
       from vehicles where id = $1`,
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Vehicle not found" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const row = current.rows[0];

  const plate =
    typeof value.plate === "string" && value.plate.trim() !== ""
      ? value.plate.trim()
      : row.plate;

  const capacity =
    value.capacity_tons === undefined
      ? row.capacity_tons
      : Number(value.capacity_tons);

  if (!Number.isFinite(capacity) || capacity <= 0) {
    return Response.json(
      { error: "`capacity_tons` must be a positive number" },
      { status: 400 },
    );
  }

  const status = VEHICLE_STATUSES.includes(
    value.status as (typeof VEHICLE_STATUSES)[number],
  )
    ? (value.status as (typeof VEHICLE_STATUSES)[number])
    : (row.status as (typeof VEHICLE_STATUSES)[number]);

  const siteId =
    value.current_site_id === undefined
      ? row.current_site_id
      : typeof value.current_site_id === "string" && value.current_site_id !== ""
        ? value.current_site_id
        : null;

  const lat =
    value.lat === undefined ? row.lat : value.lat === null ? null : Number(value.lat);
  const lng =
    value.lng === undefined ? row.lng : value.lng === null ? null : Number(value.lng);

  if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
    return Response.json({ error: "`lat` is invalid" }, { status: 400 });
  }
  if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
    return Response.json({ error: "`lng` is invalid" }, { status: 400 });
  }

  const { rows } = await sql(
    `update vehicles
        set plate = $2, capacity_tons = $3, status = $4,
            current_site_id = $5, last_lat = $6, last_lng = $7,
            last_seen_at = now()
      where id = $1
      returning id, plate, capacity_tons::float8 as capacity_tons, status,
                current_site_id,
                last_lat::float8 as lat, last_lng::float8 as lng`,
    [id, plate, capacity, status, siteId, lat, lng],
  );

  return Response.json({ vehicle: rows[0] });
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
    "select company_id from vehicles where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Vehículo no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const deliveries = await sql<{ n: number }>(
    "select count(*)::int as n from deliveries where vehicle_id = $1",
    [id],
  );

  if (deliveries.rows[0].n > 0) {
    return Response.json(
      { error: "El vehículo tiene entregas asociadas" },
      { status: 409 },
    );
  }

  await sql("delete from vehicles where id = $1", [id]);
  return Response.json({ ok: true });
}
