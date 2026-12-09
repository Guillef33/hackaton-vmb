export type VoiceLine = {
  sku: string; producto: string; cantidad: number; disponible: number;
  backorder: number; preparado: number | null; ubicacion: string; ubicacion_voz: string;
  requiere_certificado: boolean; requiere_autoelevador: boolean; peso_kg: number;
};
export type VoiceStop = {
  parada: number; sku: string; producto: string; cantidad: number;
  ubicacion: string; ubicacion_voz: string; requiere_izaje: boolean; requiere_certificado: boolean;
};
export type VoiceOrder = {
  pedido_id: number; estado: string; estado_presentacion: string; confirmado_por_voz: boolean;
  destino: string | null; prioridad: string; actualizado: string;
  unidades: number; unidades_preparadas: number; peso_total_kg: number;
  lineas: VoiceLine[]; plan_preparacion: VoiceStop[]; mensaje_voz: string;
};
export type VoiceEvent = {
  id: number; at: string; pedido_id: number | null; estado: string; texto: string;
  mensaje_voz: string; canal: string;
  consulta_stock: { producto?: string; disponible?: number; ubicacion_voz?: string } | null;
};
export type VoicePresentationState = {
  ok: boolean; run_id: string; revision: number; productos: number; datos_simulados: boolean;
  pedidos: VoiceOrder[]; eventos: VoiceEvent[]; ultima_interaccion: VoiceEvent | null;
  stats: { pedidos: number; por_confirmar: number; confirmados: number; con_faltantes: number; unidades: number };
  guion: { pedido: string; confirmacion: string; plan: string; faltante: string };
};
