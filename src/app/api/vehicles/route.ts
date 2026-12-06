import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";

const VEHICLE_STATUSES = ["available", "on_route", "maintenance"] as const;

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
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  if (!companyId) {
    return Response.json({ error: "`company_id` is required" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const plate = typeof value.plate === "string" ? value.plate.trim() : "";
  if (!plate) {
    return Response.json({ error: "`plate` is required" }, { status: 400 });
  }

  const capacity = Number(value.capacity_tons);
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
    : "available";

  const lat = value.lat == null ? null : Number(value.lat);
  const lng = value.lng == null ? null : Number(value.lng);
  const siteId =
    typeof value.current_site_id === "string" && value.current_site_id !== ""
      ? value.current_site_id
      : null;

  if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
    return Response.json({ error: "`lat` is invalid" }, { status: 400 });
  }
  if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
    return Response.json({ error: "`lng` is invalid" }, { status: 400 });
  }

  const { rows } = await sql(
    `insert into vehicles
       (company_id, plate, capacity_tons, status, current_site_id,
        last_lat, last_lng, last_seen_at)
     values ($1, $2, $3, $4, $5, $6, $7, now())
     returning id, plate, capacity_tons::float8 as capacity_tons, status,
               current_site_id,
               last_lat::float8 as lat, last_lng::float8 as lng`,
    [companyId, plate, capacity, status, siteId, lat, lng],
  );

  return Response.json({ vehicle: rows[0] }, { status: 201 });
}
