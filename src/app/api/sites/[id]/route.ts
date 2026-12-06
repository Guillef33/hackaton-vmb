import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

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
  }>(
    "select name, kind, lat::float8 as lat, lng::float8 as lng from sites where id = $1",
    [id],
  );

  if (current.rows[0] === undefined) {
    return Response.json({ error: "Site not found" }, { status: 404 });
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
