import { io } from "next/cache";
import { sql } from "@/lib/db";

export const ORDER_PRIORITIES = [1, 2, 3] as const;
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

export type Site = {
  id: string;
  name: string;
  kind: "base" | "yacimiento" | "planta" | "deposito";
};

export type Order = {
  id: string;
  code: string;
  customer: string;
  destination_site_id: string;
  destination_name: string;
  cargo: string;
  required_tons: number;
  priority: number;
  depends_on_activity: string | null;
  window_start: Date;
  window_end: Date;
  status: string;
  created_by: string | null;
  created_at: Date;
};

export type NewOrder = {
  customer: string;
  destination_site_id: string;
  cargo: string;
  required_tons: number;
  priority: OrderPriority;
  depends_on_activity?: string | null;
  window_start: string;
  window_end: string;
};

export async function listSites(companyId: string): Promise<Site[]> {
  await io();
  const { rows } = await sql<Site>(
    "select id, name, kind from sites where company_id = $1 order by name",
    [companyId],
  );
  return rows;
}

export async function listRecentOrders(
  companyId: string,
  limit = 20,
): Promise<Order[]> {
  await io();
  const { rows } = await sql<Order>(
    `select o.id, o.code, o.customer, o.destination_site_id,
            s.name as destination_name, o.cargo,
            o.required_tons::float8 as required_tons, o.priority,
            o.depends_on_activity, o.window_start, o.window_end,
            o.status, o.created_by, o.created_at
       from orders o
       join sites s on s.id = o.destination_site_id
      where o.company_id = $1
      order by o.created_at desc
      limit $2`,
    [companyId, limit],
  );
  return rows;
}

export async function createOrder(
  input: NewOrder,
  companyId: string,
  createdBy: string,
): Promise<Order> {
  const code = `PED-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const { rows } = await sql<Order>(
    `with inserted as (
       insert into orders (
         company_id, code, customer, destination_site_id, cargo, required_tons,
         priority, depends_on_activity, window_start, window_end, created_by
       )
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning *
     )
     select i.id, i.code, i.customer, i.destination_site_id,
            s.name as destination_name, i.cargo,
            i.required_tons::float8 as required_tons, i.priority,
            i.depends_on_activity, i.window_start, i.window_end,
            i.status, i.created_by, i.created_at
       from inserted i
       join sites s on s.id = i.destination_site_id`,
    [
      companyId,
      code,
      input.customer,
      input.destination_site_id,
      input.cargo,
      input.required_tons,
      input.priority,
      input.depends_on_activity ?? null,
      input.window_start,
      input.window_end,
      createdBy,
    ],
  );

  return rows[0];
}
