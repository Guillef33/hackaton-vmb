import { io } from "next/cache";
import { pool, sql } from "@/lib/db";
import type { InventoryStatus } from "@/lib/inventory";

export type DistributionMode = "own" | "external" | "hybrid";

export type Company = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  description: string | null;
  distribution_mode: DistributionMode;
  distribution_provider: string | null;
  accent_color: string;
  plan_image_url: string | null;
  created_at: string;
};

export type CompanySummary = Company & {
  sites: number;
  vehicles: number;
  items: number;
  low: number;
  out: number;
};

export type CompanyStats = {
  sites: number;
  vehicles: number;
  locations: number;
  items: number;
  units: number;
  low: number;
  out: number;
};

const COMPANY_FIELDS = `id, slug, name, industry, description,
  distribution_mode, distribution_provider, accent_color, plan_image_url,
  created_at`;

function mapCompany(row: Company & { created_at: Date }): Company {
  return { ...row, created_at: row.created_at.toISOString() };
}

export async function listCompanies(): Promise<CompanySummary[]> {
  await io();
  const { rows } = await sql<CompanySummary & { created_at: Date }>(
    `select ${COMPANY_FIELDS},
            (select count(*) from sites s where s.company_id = c.id)::int as sites,
            (select count(*) from vehicles v where v.company_id = c.id)::int as vehicles,
            (select count(*) from items i where i.company_id = c.id)::int as items,
            (select count(*) from items i where i.company_id = c.id and i.stock <= 0)::int as out,
            (select count(*) from items i where i.company_id = c.id and i.stock > 0 and i.stock < i.min_stock)::int as low
       from companies c
      order by c.name`,
  );

  return rows.map((row) => ({
    ...mapCompany(row),
    sites: row.sites,
    vehicles: row.vehicles,
    items: row.items,
    low: row.low,
    out: row.out,
  }));
}

export async function getCompanyBySlug(
  slug: string,
): Promise<Company | null> {
  await io();
  const { rows } = await sql<Company & { created_at: Date }>(
    `select ${COMPANY_FIELDS} from companies c where c.slug = $1`,
    [slug],
  );

  return rows[0] ? mapCompany(rows[0]) : null;
}

export async function getCompanyStats(
  companyId: string,
): Promise<CompanyStats> {
  await io();
  const { rows } = await sql<CompanyStats>(
    `select
       (select count(*) from sites where company_id = $1)::int as sites,
       (select count(*) from vehicles where company_id = $1)::int as vehicles,
       (select count(*) from locations where company_id = $1)::int as locations,
       (select count(*) from items where company_id = $1)::int as items,
       (select coalesce(sum(stock), 0) from items where company_id = $1)::float8 as units,
       (select count(*) from items where company_id = $1 and stock > 0 and stock < min_stock)::int as low,
       (select count(*) from items where company_id = $1 and stock <= 0)::int as out`,
    [companyId],
  );

  return rows[0];
}

export async function listCompanyLocations(companyId: string) {
  await io();
  const { rows } = await sql<{
    code: string;
    name: string;
    kind: string;
    sector: string;
    item_count: number;
    units: number;
    status: InventoryStatus;
  }>(
    `select l.code, l.name, l.kind, l.sector,
            count(i.id)::int as item_count,
            coalesce(sum(i.stock), 0)::float8 as units,
            case
              when count(i.id) = 0 then 'ok'
              when bool_or(i.stock <= 0) then 'out'
              when bool_or(i.stock > 0 and i.stock < i.min_stock) then 'low'
              else 'ok'
            end as status
       from locations l
       left join items i on i.location_id = l.id
      where l.company_id = $1
      group by l.id
      order by l.sector, l.name`,
    [companyId],
  );
  return rows;
}

export type NewCompany = {
  slug: string;
  name: string;
  industry?: string;
  description?: string | null;
  distribution_mode?: DistributionMode;
  distribution_provider?: string | null;
  accent_color?: string;
  plan_image_url?: string | null;
};

const DEFAULT_LOCATIONS = [
  ["REP-01", "Depósito de repuestos", "depot", "repuestos"],
  ["REP-R1", "Estantería A · Repuestos", "rack", "repuestos"],
  ["REP-R2", "Estantería B · Repuestos", "rack", "repuestos"],
  ["INS-01", "Depósito de insumos", "depot", "insumos"],
  ["INS-R1", "Estantería de insumos", "shelf", "insumos"],
  ["HER-01", "Área de herramientas", "area", "herramientas"],
  ["MAQ-01", "Sector de maquinaria", "machine", "maquinaria"],
  ["REC-01", "Recepción de materiales", "area", "recepcion"],
  ["DES-01", "Área de despacho", "area", "despacho"],
  ["EQU-01", "Almacenamiento de equipos", "area", "equipos"],
] as const;

export async function createCompany(
  input: NewCompany,
  creator: { id: string; email: string },
): Promise<Company> {
  const client = await pool.connect();

  try {
    await client.query("begin");

    const companyResult = await client.query<Company & { created_at: Date }>(
      `insert into companies
         (slug, name, industry, description, distribution_mode,
          distribution_provider, accent_color, plan_image_url, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning ${COMPANY_FIELDS}`,
      [
        input.slug,
        input.name,
        input.industry ?? "Oil & Gas",
        input.description ?? null,
        input.distribution_mode ?? "own",
        input.distribution_provider ?? null,
        input.accent_color ?? "#f97316",
        input.plan_image_url ?? null,
        creator.email,
      ],
    );

    const company = companyResult.rows[0];

    const siteResult = await client.query<{ id: string }>(
      `insert into sites (company_id, name, kind, lat, lng)
       values ($1, 'Base principal', 'base', -38.354100, -68.787600)
       returning id`,
      [company.id],
    );

    const siteId = siteResult.rows[0].id;

    await client.query(
      `insert into company_members (company_id, user_id, email, role)
       values ($1, $2, $3, 'owner')`,
      [company.id, creator.id, creator.email],
    );

    for (const [code, name, kind, sector] of DEFAULT_LOCATIONS) {
      await client.query(
        `insert into locations (company_id, code, name, kind, sector, site_id)
         values ($1, $2, $3, $4, $5, $6)`,
        [company.id, code, name, kind, sector, siteId],
      );
    }

    await client.query("commit");
    return mapCompany(company);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateCompany(
  id: string,
  input: Partial<NewCompany>,
): Promise<Company | null> {
  const { rows } = await sql<Company & { created_at: Date }>(
    `update companies
        set name = coalesce($2, name),
            industry = coalesce($3, industry),
            description = coalesce($4, description),
            distribution_mode = coalesce($5, distribution_mode),
            distribution_provider = coalesce($6, distribution_provider),
            accent_color = coalesce($7, accent_color),
            plan_image_url = coalesce($8, plan_image_url)
      where id = $1
      returning ${COMPANY_FIELDS}`,
    [
      id,
      input.name ?? null,
      input.industry ?? null,
      input.description ?? null,
      input.distribution_mode ?? null,
      input.distribution_provider ?? null,
      input.accent_color ?? null,
      input.plan_image_url ?? null,
    ],
  );

  return rows[0] ? mapCompany(rows[0]) : null;
}
