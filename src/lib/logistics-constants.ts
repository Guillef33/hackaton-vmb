/**
 * Pure types and labels for the trip / field ticket domain.
 * Safe for client components.
 */

export const TRIP_STATUSES = [
  "draft",
  "docs_pending",
  "ready",
  "dispatched",
  "received",
  "closed",
  "disputed",
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  draft: "Borrador",
  docs_pending: "Documentación pendiente",
  ready: "Listo para despachar",
  dispatched: "Despachado",
  received: "Recibido en destino",
  closed: "Cerrado",
  disputed: "En disputa",
};

export const TRIP_STATUS_STYLE: Record<TripStatus, string> = {
  draft: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
  docs_pending: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  ready: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  dispatched: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  received: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300",
  closed: "bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-400",
  disputed: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
};

export const FIELD_TICKET_STATUSES = [
  "draft",
  "submitted",
  "accepted",
  "disputed",
  "invoiced",
] as const;
export type FieldTicketStatus = (typeof FIELD_TICKET_STATUSES)[number];

export const FIELD_TICKET_STATUS_LABELS: Record<FieldTicketStatus, string> = {
  draft: "Borrador",
  submitted: "Presentado",
  accepted: "Conformado",
  disputed: "Observado",
  invoiced: "Facturado",
};

export type FieldTicketLine = {
  id: string;
  description: string;
  qty: number;
  unit: string;
  unit_price: number;
  amount: number;
};

export type StandbyInterval = {
  id: string;
  started_at: string;
  ended_at: string;
  minutes: number;
  reason: string | null;
  rate: number;
  amount: number;
};

export type FieldTicket = {
  id: string;
  code: string;
  status: FieldTicketStatus;
  service_type: string | null;
  started_at: string | null;
  ended_at: string | null;
  receiver_name: string | null;
  receiver_doc: string | null;
  receiver_role: string | null;
  photo_data_url: string | null;
  signature_data_url: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  hash: string | null;
  notes: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  lines: FieldTicketLine[];
  standby: StandbyInterval[];
  lines_total: number;
  standby_total: number;
  total: number;
};

export type TripSummary = {
  id: string;
  code: string;
  status: TripStatus;
  operator_name: string | null;
  service_type: string | null;
  driver_name: string | null;
  vehicle_plate: string | null;
  cargo_type: string | null;
  destination_name: string | null;
  scheduled_for: string | null;
  created_at: string;
  remito_code: string | null;
  remito_id: string | null;
  ticket_code: string | null;
  ticket_status: FieldTicketStatus | null;
  check_result: string | null;
  check_overridden: boolean;
};

export type TripCheck = {
  id: string;
  result: "ready" | "warning" | "blocked";
  reasons: {
    requirement_id: string;
    document_type_code: string;
    name: string;
    severity: string;
    status: string;
    message: string;
    valid_to: string | null;
  }[];
  override_reason: string | null;
  overridden_by: string | null;
  overridden_at: string | null;
  checked_by: string | null;
  created_at: string;
};

export type TripCustody = {
  id: string;
  code: string;
  status: string;
  driver_name: string;
  events: number;
  received_at: string | null;
};

export type TripTimelineEntry = {
  at: string;
  kind: "trip" | "gate" | "override" | "remito" | "custody" | "ticket" | "status";
  title: string;
  detail: string;
};

export type TripDetail = TripSummary & {
  driver_document: string | null;
  cargo_description: string | null;
  qty: number | null;
  unit: string;
  origin_name: string | null;
  notes: string | null;
  dispatch_check_id: string | null;
  dispatched_at: string | null;
  received_at: string | null;
  closed_at: string | null;
  check: TripCheck | null;
  custody: TripCustody[];
  tickets: FieldTicket[];
  timeline: TripTimelineEntry[];
};
