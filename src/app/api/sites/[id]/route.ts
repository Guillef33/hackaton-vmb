import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
import { isUuid } from "@/lib/validation";

const SITE_KINDS = ["base", "yacimiento", "planta", "deposito"] as const;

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
    name: string;
    kind: string;
    lat: number | null;
    lng: number | null;
    company_id: string;
  }>(
    "select name, kind, lat::float8 as lat, lng::float8 as lng, company_id from sites where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Site not found" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const name =
    typeof value.name === "string" && value.name.trim() !== ""
      ? value.name.trim()
      : current.rows[0].name;

  const kind = SITE_KINDS.includes(value.kind as (typeof SITE_KINDS)[number])
    ? (value.kind as (typeof SITE_KINDS)[number])
    : (current.rows[0].kind as (typeof SITE_KINDS)[number]);

  const lat = value.lat === undefined ? current.rows[0].lat : Number(value.lat);
  const lng = value.lng === undefined ? current.rows[0].lng : Number(value.lng);

  if (!Number.isFinite(lat) || lat === null || lat < -90 || lat > 90) {
    return Response.json({ error: "`lat` must be between -90 and 90" }, { status: 400 });
  }
  if (!Number.isFinite(lng) || lng === null || lng < -180 || lng > 180) {
    return Response.json({ error: "`lng` must be between -180 and 180" }, { status: 400 });
  }

  const { rows } = await sql(
    `update sites
        set name = $2, kind = $3, lat = $4, lng = $5
      where id = $1
      returning id, name, kind, lat::float8 as lat, lng::float8 as lng`,
    [id, name, kind, lat, lng],
  );

  return Response.json({ site: rows[0] });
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
    "select company_id from sites where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Sitio no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(current.rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const refs = await sql<{ n: number }>(
    `select (
       (select count(*) from vehicles where current_site_id = $1) +
       (select count(*) from orders where destination_site_id = $1) +
       (select count(*) from workers where home_site_id = $1) +
       (select count(*) from shifts where site_id = $1) +
       (select count(*) from transfers where from_site_id = $1 or to_site_id = $1) +
       (select count(*) from locations where site_id = $1)
     )::int as n`,
    [id],
  );

  if (refs.rows[0].n > 0) {
    return Response.json(
      { error: "El sitio tiene vehículos, pedidos, turnos o ubicaciones asociadas" },
      { status: 409 },
    );
  }

  await sql("delete from sites where id = $1", [id]);
  return Response.json({ ok: true });
}
