// Disposición de la planta 3D del centro de distribución (lote industrial 12
// del PIC) y su vínculo con las ubicaciones de inventario.
//
// Las coordenadas están en metros en el marco del modelo de Blender
// (Supply Petrolero/04 Blender/generar_planta.py): X a lo ancho del frente,
// Y en profundidad, con el frente de la nave hacia -Y (sur del lote). Salen
// de los puntos de simulación SIM_* del modelo.

import type { DcOrder } from "@/lib/distribution-center";

export type PlanPoint = { x: number; y: number };

const RACK_A = { x: -24.0, y: 10.0 }; // lateral sur de la nave
const RACK_B = { x: 7.0, y: 10.0 }; // lateral norte
const RACK_C = { x: -10.0, y: 29.0 }; // fondo
const RECEPCION = { x: -18.0, y: -15.0 };
const DESPACHO = { x: 2.0, y: -14.0 };

/** Puntos por código de ubicación (locations.code). */
const BY_LOCATION: Record<string, PlanPoint> = {
  "REP-R1": RACK_A,
  "REP-R2": RACK_B,
  "INS-R1": RACK_C,
  "REP-01": { x: -24.0, y: 0.0 },
  "INS-01": { x: -18.0, y: 29.0 },
  "HER-01": { x: 2.0, y: 22.0 },
  "MAQ-01": { x: -20.0, y: -13.2 },
  "EQU-01": { x: -8.6, y: 20.0 },
  "REC-01": RECEPCION,
  "DES-01": DESPACHO,
  "SIN-UBIC": RECEPCION,
};

/** Respaldo por sector (locations.sector) para ubicaciones nuevas. */
const BY_SECTOR: Record<string, PlanPoint> = {
  repuestos: RACK_A,
  insumos: RACK_C,
  herramientas: { x: 2.0, y: 22.0 },
  maquinaria: { x: -20.0, y: -13.2 },
  equipos: { x: -8.6, y: 20.0 },
  recepcion: RECEPCION,
  despacho: DESPACHO,
};

export const PLAN = {
  /** Portón 1 del frente de la nave, por donde sale el picking. */
  porton: { x: -11.6, y: -19.8 },
  /** Pasillo transversal delante de los racks. */
  pasilloY: -6.0,
  /** Playa de preparación de pallets, frente al portón 1. */
  preparacion: { x: -16.0, y: -28.0 },
  /** Semirremolque del transportista en la playa. */
  camion: { x: -22.0, y: -50.0 },
};

export function locationPoint(code: string, sector: string): PlanPoint {
  return BY_LOCATION[code] ?? BY_SECTOR[sector] ?? RECEPCION;
}

/** Recorrido de picking: ubicación → pasillo → portón 1 → preparación. */
export function pickRoute(from: PlanPoint): PlanPoint[] {
  return [
    from,
    { x: from.x, y: PLAN.pasilloY },
    { x: PLAN.porton.x, y: PLAN.pasilloY },
    { x: PLAN.porton.x, y: PLAN.porton.y - 2 },
    PLAN.preparacion,
  ];
}

export type OverlayStop = {
  code: string;
  name: string;
  point: PlanPoint;
  units: number;
  skus: string[];
};

export type PlantOverlay = {
  orderCode: string;
  stops: OverlayStop[];
  pallets: Array<{ code: string; units: number; weightKg: number }>;
  carrier: string | null;
};

/** Pasa la orden del bot a lo que se dibuja sobre la planta. */
export function overlayFromOrder(order: DcOrder | null): PlantOverlay | null {
  if (!order) return null;
  const stops = new Map<string, OverlayStop>();
  for (const line of order.lines) {
    for (const pick of line.picks ?? []) {
      let stop = stops.get(pick.locationCode);
      if (!stop) {
        stop = {
          code: pick.locationCode,
          name: pick.locationName,
          point: locationPoint(pick.locationCode, pick.sector),
          units: 0,
          skus: [],
        };
        stops.set(pick.locationCode, stop);
      }
      stop.units += pick.qty;
      if (!stop.skus.includes(line.sku)) stop.skus.push(line.sku);
    }
  }
  return {
    orderCode: order.code,
    stops: Array.from(stops.values()),
    pallets: order.pallets.map((p) => ({ code: p.code, units: p.units, weightKg: p.weightKg })),
    carrier: order.carrier,
  };
}
