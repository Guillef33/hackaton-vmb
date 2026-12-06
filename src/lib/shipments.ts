import { io } from "next/cache";
import { sql } from "@/lib/db";

export const SHIPMENT_STATUSES = [
  "pending",
  "in_transit",
  "delivered",
  "cancelled",
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export type Shipment = {
  id: string;
  tracking_code: string;
  origin: string;
  destination: string;
  status: ShipmentStatus;
  cargo: string | null;
  created_at: Date;
};

export type NewShipment = {
  origin: string;
  destination: string;
  cargo?: string | null;
  status?: ShipmentStatus;
};

export async function listShipments(): Promise<Shipment[]> {
  // `pg` reads the clock while building the query, which would otherwise make
  // prerendering fail. `io()` keeps this read at request time.
  await io();

  const { rows } = await sql<Shipment>(
    `select id, tracking_code, origin, destination, status, cargo, created_at
       from shipments
      order by created_at desc
      limit 50`,
  );

  return rows;
}

export async function createShipment(input: NewShipment): Promise<Shipment> {
  const trackingCode = `VMB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const { rows } = await sql<Shipment>(
    `insert into shipments (tracking_code, origin, destination, cargo, status)
     values ($1, $2, $3, $4, $5)
     returning id, tracking_code, origin, destination, status, cargo, created_at`,
    [
      trackingCode,
      input.origin,
      input.destination,
      input.cargo ?? null,
      input.status ?? "pending",
    ],
  );

  return rows[0];
}

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
  return (
    typeof value === "string" &&
    (SHIPMENT_STATUSES as readonly string[]).includes(value)
  );
}
