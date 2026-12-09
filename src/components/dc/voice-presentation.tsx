"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { VoiceOrder, VoicePresentationState } from "@/lib/voice-presentation";

const REQUEST = "OK TrazaX, requiero cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente.";
const CONFIRM = "Sí, confirmo el pedido.";
const STATUS: Record<string, { label: string; color: string }> = {
  esperando_confirmacion: { label: "Stock validado · esperando tu voz", color: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  confirmado: { label: "Confirmado y reservado", color: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  completado: { label: "Preparación completada", color: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  requiere_aclaracion: { label: "Requiere aclaración", color: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300" },
  cancelado: { label: "Cancelado", color: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400" },
};

function Badge({ order }: { order: VoiceOrder }) {
  const status = STATUS[order.estado_presentacion] ?? STATUS.esperando_confirmacion;
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span>;
}

export default function VoicePresentation() {
  const [data, setData] = useState<VoicePresentationState | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const revision = useRef("");
  const generation = useRef(0);

  useEffect(() => {
    let disposed = false;
    let running = false;
    const controller = new AbortController();
    async function refresh() {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      const current = generation.current;
      try {
        const response = await fetch(`/voz/api/presentation?poll=${Date.now()}`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]) });
        if (!response.ok) throw new Error("Sin conexión con el depósito");
        const next = await response.json() as VoicePresentationState;
        if (!next.ok) throw new Error("Sin datos del depósito");
        if (!disposed && current === generation.current) {
          const key = `${next.run_id}:${next.revision}`;
          if (key !== revision.current) { revision.current = key; setData(next); }
          setConnected(true); setError("");
        }
      } catch {
        if (!disposed) setConnected(false);
      } finally { running = false; }
    }
    void refresh();
    const interval = setInterval(refresh, 1200);
    document.addEventListener("visibilitychange", refresh);
    return () => { disposed = true; controller.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", refresh); };
  }, []);

  useEffect(() => {
    let disposed = false;
    async function createQr() {
      const { toDataURL } = await import("qrcode");
      const url = await toDataURL(`${window.location.origin}/voz/`, { width: 160, margin: 1, color: { dark: "#121212", light: "#ffffff" } });
      if (!disposed) setQr(url);
    }
    void createQr().catch(() => {});
    return () => { disposed = true; };
  }, []);

  async function newPresentation() {
    setBusy(true); setError(""); generation.current += 1;
    try {
      const session = await fetch("/voz/api/session", { method: "POST", credentials: "same-origin" });
      if (!session.ok) throw new Error("No se pudo iniciar la sesión de presentación");
      const response = await fetch("/voz/api/presentation/start", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error("No se pudo iniciar el ensayo");
      const next = await response.json() as VoicePresentationState;
      revision.current = `${next.run_id}:${next.revision}`; setData(next); setConnected(true);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo iniciar el ensayo"); }
    finally { setBusy(false); }
  }

  const order = data?.pedidos[0];
  const latest = data?.ultima_interaccion;
  const reserved = order && ["confirmado", "completado"].includes(order.estado_presentacion);
  const steps = ["Pedido recibido", "Stock y ubicación", "Confirmación por voz", "Preparación"];
  const reached = !order ? 0 : order.estado_presentacion === "completado" ? 4 : reserved ? 3 : order.estado_presentacion === "esperando_confirmacion" ? 2 : 1;

  return <section className="industrial-grid border-b border-black/[.08] dark:border-white/[.1]" id="voz-en-vivo">
    <div className="mx-auto max-w-7xl px-6 py-8 sm:py-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <div className="mb-4 flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[.16em]">
            <span className="text-orange-600 dark:text-orange-400">TrazaX · Presentación en vivo</span>
            <span className={`inline-flex items-center gap-2 ${connected ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}><span className={`size-2 rounded-full ${connected ? "bg-emerald-500" : "animate-pulse bg-amber-500"}`} />{connected ? "Depósito conectado" : "Conectando con el depósito"}</span>
          </div>
          <h2 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">Decís <span className="text-orange-600 dark:text-orange-400">«OK TrazaX».</span><br />El pedido aparece acá.</h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">El operario pide desde el teléfono. El depósito consulta disponibilidad, muestra las ubicaciones y registra la confirmación por voz. Esta pantalla se actualiza sola.</p>
        </div>
        <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-black/[.1] bg-white/60 p-4 dark:border-white/[.12] dark:bg-white/[.03]">
          {qr && <Image src={qr} alt="Abrir la terminal de voz en el teléfono" width={104} height={104} unoptimized className="rounded-lg bg-white p-1" />}
          <div className="max-w-44 text-sm"><b>Teléfono del operario</b><p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">Activá el micrófono una vez antes de colocarte los guantes.</p><a href="/voz/" className="mt-3 inline-flex rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700">Abrir terminal de voz →</a></div>
        </div>
      </div>

      <div className="my-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[ ["Pedidos del ensayo", data?.stats.pedidos ?? 0], ["Por confirmar", data?.stats.por_confirmar ?? 0], ["Confirmados", data?.stats.confirmados ?? 0], ["Requieren aclaración", data?.stats.con_faltantes ?? 0] ].map(([label, value]) => <div key={label} className="rounded-xl border border-black/[.08] bg-white/70 px-4 py-3 dark:border-white/[.1] dark:bg-white/[.03]"><p className="font-mono text-[10px] uppercase tracking-[.13em] text-zinc-500">{label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p></div>)}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-2 lg:grid-cols-4">{steps.map((step, i) => <div key={step} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${i < reached ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-black/[.08] text-zinc-400 dark:border-white/[.1] dark:text-zinc-600"}`}>{i + 1}. {step}</div>)}</div>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className="min-w-0 rounded-2xl border border-black/[.1] bg-white/75 p-5 dark:border-white/[.12] dark:bg-[#101113]">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{order ? `Pedido ${order.pedido_id}` : "Pedidos recibidos por voz"}</h2>{order && <Badge order={order} />}</div>
          {order ? <>
            <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">{order.destino || "Destino por indicar"} · prioridad {order.prioridad} · {order.unidades} unidades · {order.peso_total_kg} kg</p>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-black/[.1] text-xs text-zinc-500 dark:border-white/[.1]"><th className="py-3 pr-4 font-medium">Producto</th><th className="px-3 py-3 font-medium">Pedido</th><th className="px-3 py-3 font-medium">Disponibilidad</th><th className="py-3 pl-3 font-medium">Ubicación</th></tr></thead><tbody>{order.lineas.map((line) => <tr key={line.sku} className="border-b border-black/[.06] last:border-0 dark:border-white/[.07]"><td className="py-4 pr-4"><b className="font-medium">{line.producto}</b><div className="mt-1 font-mono text-[10px] text-zinc-400">{line.sku}</div></td><td className="px-3 py-4 text-lg font-semibold tabular-nums">{line.cantidad}</td><td className="px-3 py-4">{reserved ? <span className="font-semibold text-emerald-700 dark:text-emerald-400">{order.estado_presentacion === "completado" ? `${line.preparado ?? 0} preparadas` : `${line.cantidad} reservadas`}</span> : <span className={line.disponible >= line.cantidad ? "text-emerald-700 dark:text-emerald-400" : "font-semibold text-orange-600"}>{line.disponible >= line.cantidad ? "Disponible" : `Faltan ${line.cantidad - line.disponible}`}</span>}<div className="mt-1 text-xs text-zinc-500">Stock libre: {line.disponible}</div>{line.backorder > 0 && <div className="text-xs text-orange-600">{line.backorder} pendientes</div>}</td><td className="py-4 pl-3"><span className="font-medium">{line.ubicacion_voz}</span><div className="mt-1 font-mono text-[10px] text-zinc-400">{line.ubicacion}</div></td></tr>)}</tbody></table></div>
            {order.confirmado_por_voz && <p className="mt-4 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">Confirmación recibida por voz desde el teléfono. Operación registrada.</p>}
            {order.plan_preparacion.length > 0 && <div className="mt-6"><h3 className="mb-3 font-mono text-[10px] uppercase tracking-[.15em] text-zinc-500">Recorrido de preparación</h3><ol className="grid gap-2 sm:grid-cols-2">{order.plan_preparacion.map((stop) => <li key={stop.sku} className="rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-3"><b className="text-sm">{stop.parada}. {stop.ubicacion_voz}</b><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{stop.cantidad} de {stop.producto}</p>{stop.requiere_certificado && <p className="mt-1 text-[11px] text-orange-600 dark:text-orange-400">Requiere certificado</p>}{stop.requiere_izaje && <p className="mt-1 text-[11px] text-orange-600 dark:text-orange-400">Requiere equipo de izaje</p>}</li>)}</ol></div>}
          </> : <div className="flex min-h-60 flex-col justify-center rounded-xl border border-dashed border-black/[.14] px-6 py-8 text-center dark:border-white/[.15]"><p className="text-lg font-semibold">Esperando la primera petición</p><p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">Decí «OK TrazaX» y solicitá los productos desde el teléfono. La lista, el stock y las ubicaciones aparecerán acá.</p></div>}
        </div>

        <aside className="flex flex-col gap-5">
          <div className="rounded-2xl border border-black/[.1] bg-white/75 p-5 dark:border-white/[.12] dark:bg-white/[.03]"><p className="font-mono text-[10px] uppercase tracking-[.15em] text-orange-600 dark:text-orange-400">Lo que llega del teléfono</p><p className="mt-3 text-lg font-medium leading-relaxed">{latest?.texto ? `«${latest.texto}»` : "La conversación se muestra en vivo."}</p>{latest && <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500"><span className="rounded-full border border-black/[.1] px-2 py-1 dark:border-white/[.15]">{latest.canal === "voz" ? "Entrada por voz" : "Prueba de demostración"}</span><span>{new Date(latest.at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span></div>}<div className="mt-5 border-t border-black/[.08] pt-4 dark:border-white/[.1]"><p className="font-mono text-[10px] uppercase tracking-[.13em] text-zinc-500">TrazaX responde</p><p className="mt-2 text-sm leading-relaxed">{latest?.mensaje_voz || "Verifico el inventario y espero tu confirmación antes de reservar."}</p></div></div>
          <div className="rounded-2xl border border-orange-500/25 bg-orange-500/5 p-5"><h2 className="text-sm font-semibold">Guion para la presentación</h2><p className="mt-3 text-sm leading-relaxed">1. «{data?.guion.pedido || REQUEST}»</p><p className="mt-3 text-sm leading-relaxed">2. Cuando TrazaX pregunte, respondé: <b>«{data?.guion.confirmacion || CONFIRM}»</b></p><p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">Durante el diálogo no hace falta tocar ni el teléfono ni esta pantalla. Usá Chrome abierto y el micrófono activado.</p></div>
        </aside>
      </div>

      {data && data.pedidos.length > 1 && <div className="mt-6 rounded-xl border border-black/[.08] px-5 py-4 dark:border-white/[.1]"><h2 className="mb-3 text-sm font-semibold">Pedidos de este ensayo</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.pedidos.slice(1, 10).map((previous) => <div key={previous.pedido_id} className="rounded-lg bg-black/[.025] p-3 dark:bg-white/[.025]"><div className="mb-2 flex justify-between text-sm"><b>Pedido {previous.pedido_id}</b><span>{previous.unidades} u.</span></div><p className="mb-2 text-xs text-zinc-500">{previous.destino || "Sin destino"}</p><Badge order={previous} /></div>)}</div></div>}
      <div className="mt-6 flex flex-col justify-between gap-3 border-t border-black/[.08] pt-4 sm:flex-row sm:items-center dark:border-white/[.1]"><p className="max-w-2xl text-xs leading-relaxed text-zinc-500">Escenario de presentación · un operario · datos simulados · {data?.productos ?? 220} productos. Nueva presentación oculta los ensayos previos y libera reservas abiertas; conserva el historial.</p><button type="button" onClick={newPresentation} disabled={busy} className="shrink-0 rounded-lg border border-black/[.12] px-4 py-2 text-xs font-semibold disabled:opacity-50 dark:border-white/[.16]">{busy ? "Preparando…" : "Nueva presentación"}</button></div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  </section>;
}
