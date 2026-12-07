/**
 * Pure types and labels for the custody domain. Safe for client components.
 */

export const CUSTODY_STATUSES = [
  "draft",
  "in_transit",
  "received",
  "disputed",
] as const;
export type CustodyStatus = (typeof CUSTODY_STATUSES)[number];

export const CUSTODY_STATUS_LABELS: Record<CustodyStatus, string> = {
  draft: "Borrador",
  in_transit: "En tránsito",
  received: "Recibido",
  disputed: "En disputa",
};

export const CUSTODY_ACTIONS = ["load", "receive", "dispute"] as const;
export type CustodyAction = (typeof CUSTODY_ACTIONS)[number];

export const CUSTODY_ACTION_LABELS: Record<CustodyAction, string> = {
  load: "Carga",
  receive: "Recepción",
  dispute: "Disputa",
};

export type CustodyTransfer = {
  id: string;
  code: string;
  reference: string | null;
  status: CustodyStatus;
  driver_name: string;
  custodian_name: string | null;
  from_location_id: string;
  from_location_code: string;
  from_location_name: string;
  to_location_id: string;
  to_location_code: string;
  to_location_name: string;
  vehicle_plate: string | null;
  seal: string | null;
  lines_total: number;
  units_total: number;
  created_at: string;
  dispatched_at: string | null;
  received_at: string | null;
  dispute_reason: string | null;
};

export type CustodyLine = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  unit: string;
  scan_code: string;
  qty: number;
  loaded_qty: number | null;
  received_qty: number | null;
  variance: number | null;
};

export type CustodyEvent = {
  id: string;
  action: CustodyAction;
  actor_name: string | null;
  actor_role: string | null;
  counterpart_name: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  distance_m: number | null;
  geofence_ok: boolean | null;
  geofence_override_reason: string | null;
  photo_data_url: string | null;
  signature_data_url: string | null;
  notes: string | null;
  hash: string;
  created_at: string;
};

export type CustodyDetail = {
  transfer: CustodyTransfer;
  lines: CustodyLine[];
  events: CustodyEvent[];
};
