import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany, getMembership } from "@/lib/members";
import { isUuid } from "@/lib/validation";

export async function GET(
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

  const vehicle = await sql<{ company_id: string }>(
    "select company_id from vehicles where id = $1",
    [id],
  );
  if (vehicle.rows[0] === undefined) {
    return Response.json({ error: "Vehículo no encontrado" }, { status: 404 });
  }

  const role = await getMembership(vehicle.rows[0].company_id, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const limit = Math.min(
    Math.max(Number(new URL(request.url).searchParams.get("limit") ?? 50), 1),
    500,
  );

  const { rows } = await sql<{
    id: string;
    lat: number;
    lng: number;
    speed_kmh: number | null;
    heading: number | null;
    source: string;
    recorded_at: Date;
  }>(
    `select id::text, lat::float8 as lat, lng::float8 as lng,
            speed_kmh::float8 as speed_kmh, heading, source, recorded_at
       from vehicle_positions
      where vehicle_id = $1
      order by recorded_at asc
      limit $2`,
    [id, limit],
  );

  return Response.json({
    positions: rows.map((row) => ({
      ...row,
      recorded_at: row.recorded_at.toISOString(),
    })),
  });
}

export async function POST(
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
  const vehicle = await sql<{ company_id: string }>(
    "select company_id from vehicles where id = $1",
    [id],
  );

  if (vehicle.rows[0] === undefined) {
    return Response.json({ error: "Vehículo no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(vehicle.rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const lat = Number(value.lat);
  const lng = Number(value.lng);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return Response.json({ error: "`lat` inválida" }, { status: 400 });
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return Response.json({ error: "`lng` inválida" }, { status: 400 });
  }

  const speed =
    value.speed_kmh === undefined || value.speed_kmh === null
      ? null
      : Number(value.speed_kmh);
  const heading =
    value.heading === undefined || value.heading === null
      ? null
      : Number(value.heading);
  const source = ["gps", "driver_app", "manual", "simulation"].includes(
    value.source as string,
  )
    ? (value.source as string)
    : "gps";

  const { rows } = await sql(
    `insert into vehicle_positions
       (company_id, vehicle_id, lat, lng, speed_kmh, heading, source)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id::text, lat::float8 as lat, lng::float8 as lng,
               speed_kmh::float8 as speed_kmh, heading, source, recorded_at`,
    [
      vehicle.rows[0].company_id,
      id,
      lat,
      lng,
      Number.isFinite(speed) ? speed : null,
      Number.isFinite(heading) ? heading : null,
      source,
    ],
  );

  await sql(
    `update vehicles
        set last_lat = $2, last_lng = $3, last_seen_at = now()
      where id = $1`,
    [id, lat, lng],
  );

  return Response.json({ position: rows[0] }, { status: 201 });
}
