/**
 * Pure constants and types for the stock-control domain.
 *
 * This module is safe to import from client components: it has no database or
 * Node-only dependencies. Server helpers live in `stock-control.ts`.
 */

export const STOCK_STATUSES = [
  "available",
  "reserved",
  "in_transit",
  "in_custody",
  "blocked",
] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  available: "Disponible",
  reserved: "Reservado",
  in_transit: "En tránsito",
  in_custody: "En custodia",
  blocked: "Bloqueado",
};

export const COUNT_REASONS = [
  "recepcion",
  "picking",
  "dano",
  "robo",
  "transferencia_no_registrada",
  "unidad_de_medida",
  "otro",
] as const;
export type CountReason = (typeof COUNT_REASONS)[number];

export const COUNT_REASON_LABELS: Record<CountReason, string> = {
  recepcion: "Error de recepción",
  picking: "Error de picking",
  dano: "Daño",
  robo: "Robo / faltante",
  transferencia_no_registrada: "Transferencia no registrada",
  unidad_de_medida: "Unidad de medida",
  otro: "Otro",
};

export const UNIT_STATUSES = [
  "in_stock",
  "in_transit",
  "consumed",
  "lost",
  "maintenance",
] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  in_stock: "En stock",
  in_transit: "En tránsito",
  consumed: "Consumida",
  lost: "Perdida",
  maintenance: "Mantenimiento",
};

export type StockBalance = {
  company_id: string;
  item_id: string;
  sku: string;
  name: string;
  unit: string;
  location_id: string;
  location_code: string;
  location_name: string;
  sector: string;
  status: StockStatus;
  qty: number;
};

export type LedgerEntry = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  qty: number;
  from_location_name: string | null;
  from_status: string | null;
  to_location_name: string | null;
  to_status: string | null;
  reason: string | null;
  ref_type: string | null;
  created_by: string | null;
  created_at: string;
};

export type CountSession = {
  id: string;
  status: "open" | "closed";
  location_id: string | null;
  location_name: string | null;
  started_by: string | null;
  started_at: string;
  closed_at: string | null;
  lines_total: number;
  lines_counted: number;
  lines_with_variance: number;
};

export type CountLine = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  unit: string;
  location_id: string;
  location_code: string;
  location_name: string;
  expected_qty: number;
  counted_qty: number | null;
  variance: number | null;
  reason: CountReason | null;
};

export type StockUnit = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  serial: string;
  location_id: string | null;
  location_code: string | null;
  status: UnitStatus;
  notes: string | null;
  last_seen_at: string;
};
