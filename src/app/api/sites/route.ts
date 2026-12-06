import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";

const SITE_KINDS = ["base", "yacimiento", "planta", "deposito"] as const;

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseSite(body);
  if (typeof parsed === "string") {
    return Response.json({ error: parsed }, { status: 400 });
  }

  if (!(await canEditCompany(parsed.company_id, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const { rows } = await sql(
    `insert into sites (company_id, name, kind, lat, lng)
     values ($1, $2, $3, $4, $5)
     returning id, name, kind, lat::float8 as lat, lng::float8 as lng`,
    [
      parsed.company_id,
      parsed.name,
      parsed.kind,
      parsed.lat,
      parsed.lng,
    ],
  );

  return Response.json({ site: rows[0] }, { status: 201 });
}

function parseSite(body: unknown):
  | {
      company_id: string;
      name: string;
      kind: (typeof SITE_KINDS)[number];
      lat: number;
      lng: number;
    }
  | string {
  if (typeof body !== "object" || body === null) {
    return "Body must be a JSON object";
  }

  const value = body as Record<string, unknown>;
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  if (!companyId) return "`company_id` is required";

  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) return "`name` is required";

  if (!SITE_KINDS.includes(value.kind as (typeof SITE_KINDS)[number])) {
    return "`kind` must be base, yacimiento, planta or deposito";
  }

  const lat = Number(value.lat);
  const lng = Number(value.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return "`lat` must be between -90 and 90";
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return "`lng` must be between -180 and 180";
  }

  return {
    company_id: companyId,
    name,
    kind: value.kind as (typeof SITE_KINDS)[number],
    lat,
    lng,
  };
}
