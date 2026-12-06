import { io } from "next/cache";
import { sql } from "@/lib/db";

export type MapSite = {
  id: string;
  name: string;
  kind: "base" | "yacimiento" | "planta" | "deposito";
  lat: number;
  lng: number;
  vehicle_count: number;
};

export type MapVehicle = {
  id: string;
  plate: string;
  capacity_tons: number;
  status: "available" | "on_route" | "maintenance";
  site_name: string | null;
  site_id: string | null;
  lat: number | null;
  lng: number | null;
  last_seen_at: Date | null;
};

export async function listCompanySites(
  companyId: string,
): Promise<MapSite[]> {
  await io();
  const { rows } = await sql<MapSite>(
    `select s.id, s.name, s.kind,
            s.lat::float8 as lat, s.lng::float8 as lng,
            (select count(*) from vehicles v where v.current_site_id = s.id)::int as vehicle_count
       from sites s
      where s.company_id = $1 and s.lat is not null and s.lng is not null
      order by s.name`,
    [companyId],
  );
  return rows;
}

export async function listCompanyVehicles(
  companyId: string,
): Promise<MapVehicle[]> {
  await io();
  const { rows } = await sql<MapVehicle>(
    `select v.id, v.plate, v.capacity_tons::float8 as capacity_tons, v.status,
            s.name as site_name, s.id as site_id,
            coalesce(v.last_lat, s.lat)::float8 as lat,
            coalesce(v.last_lng, s.lng)::float8 as lng,
            v.last_seen_at
       from vehicles v
       left join sites s on s.id = v.current_site_id
      where v.company_id = $1
      order by v.plate`,
    [companyId],
  );
  return rows;
}

export async function getCompanyMapData(companyId: string) {
  const [sites, vehicles] = await Promise.all([
    listCompanySites(companyId),
    listCompanyVehicles(companyId),
  ]);
  return { sites, vehicles };
}
