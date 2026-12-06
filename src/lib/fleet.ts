import { io } from "next/cache";
import { sql } from "@/lib/db";

export type VehicleLocation = {
  id: string;
  plate: string;
  capacity_tons: number;
  status: "available" | "on_route" | "maintenance";
  site_name: string | null;
  lat: number | null;
  lng: number | null;
  last_seen_at: Date | null;
};

export async function listVehicleLocations(): Promise<VehicleLocation[]> {
  await io();
  const { rows } = await sql<VehicleLocation>(
    `select v.id, v.plate, v.capacity_tons::float8 as capacity_tons, v.status,
            s.name as site_name,
            coalesce(v.last_lat, s.lat)::float8 as lat,
            coalesce(v.last_lng, s.lng)::float8 as lng,
            v.last_seen_at
       from vehicles v
       left join sites s on s.id = v.current_site_id
      order by v.plate`,
  );
  return rows;
}
