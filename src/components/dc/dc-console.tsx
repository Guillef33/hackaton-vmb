"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  DcChannel,
  DcMessage,
  DcOrder,
  DcPallet,
  DcState,
} from "@/lib/distribution-center";
import PlantViewer from "@/components/plant/plant-viewer";
import { overlayFromOrder, type PlantOverlay } from "@/lib/plant-layout";

const CHANNEL_STYLES: Record<
  DcChannel,
  { label: string; badge: string }
> = {
  email: {
    label: "Mail",
    badge:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  whatsapp: {
    label: "WhatsApp",
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  portal: {
    label: "Portal",
    badge:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  phone: {
    label: "Teléfono",
    badge:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  csv: {
    label: "Planilla",
    badge:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
};

const PRIORITY_LABEL: Record<number, string> = {
  1: "Alta",
  2: "Media",
  3: "Baja",
};

const PRIORITY_STYLE: Record<number, string> = {
  1: "text-red-600 dark:text-red-400",
  2: "text-amber-600 dark:text-amber-400",
  3: "text-zinc-500 dark:text-zinc-400",
};

const STEP_NAMES = [
  "Recepción",
  "Normalización",
  "Consolidación",
  "Stock y prioridad",
  "Packing y handoff",
];

function num(value: number): string {
  return value.toLocaleString("es-AR", { maximumFractionDigits: 1 });
}

export default function DcConsole({
  initialState,
}: {
  initialState: DcState;
}) {
  const [state, setState] = useState<DcState>(initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleSteps, setVisibleSteps] = useState(
    initialState.run?.steps.length ?? 0,
  );
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const order = state.order;
  const run = state.run;
  const pending = state.stats.pending;
  const canRun = pending > 0 && !busy;

  const duplicates = useMemo(() => {
    const rawLines = state.messages.reduce(
      (total, message) => total + message.lines.length,
      0,
    );
    return order ? Math.max(0, rawLines - order.lineCount) : 0;
  }, [state.messages, order]);

  const overlay = useMemo(() => overlayFromOrder(order), [order]);

  function revealSteps(total: number) {
    timers.current.forEach(clearTimeout);
    timers.current = [];

    if (total === 0) {
      setVisibleSteps(0);
      return;
    }

    for (let index = 1; index <= total; index += 1) {
      timers.current.push(
        setTimeout(() => setVisibleSteps(index), index * 380),
      );
    }
  }

  async function post(path: string) {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
      });
      const data = (await response.json()) as {
        state?: DcState;
        error?: string;
      };

      if (!response.ok || !data.state) {
        throw new Error(data.error ?? "Error inesperado");
      }

      setState(data.state);
      revealSteps(data.state.run?.steps.length ?? 0);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Error inesperado",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <section className="industrial-grid border-b border-black/[.08] dark:border-white/[.1]">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-start">
            <div className="flex max-w-3xl flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
                  TrazaX · Gemelo digital · {state.center}
                </p>
                <Link
                  href="/logistica"
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 underline-offset-4 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  Plataforma logística →
                </Link>
                <a
                  href="#voz-en-vivo"
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                >
                  Pedidos por voz en vivo ↓
                </a>
              </div>
              <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
                Tu centro de distribución{" "}
                <span className="text-orange-600 dark:text-orange-400">
                  puede ser inteligente
                </span>
                . Cada pedido, cada producto, trazado y a la vista.
              </h1>
              <p className="max-w-2xl text-pretty text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                Los pedidos entran por mail, WhatsApp, portal, teléfono y
                planilla. TrazaX los consolida, reserva stock real y muestra en
                la planta 3D dónde está cada pieza, qué pallet se arma y qué sube
                al camión. Menos stock fantasma, menos viajes incompletos, menos
                pozos parados.
              </p>
            </div>

            <div className="flex w-full max-w-xs flex-col gap-3">
              <button
                type="button"
                onClick={() => post("/api/dc/run")}
                disabled={!canRun}
                className="rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
              >
                {busy
                  ? "Procesando lote…"
                  : pending > 0
                    ? `Procesar lote (${pending})`
                    : "Lote procesado"}
              </button>
              <button
                type="button"
                onClick={() => post("/api/dc/reset")}
                disabled={busy}
                className="rounded-lg border border-black/[.12] px-5 py-2.5 text-sm font-medium transition-colors hover:border-black/[.3] disabled:opacity-50 dark:border-white/[.16] dark:hover:border-white/[.35]"
              >
                Reiniciar demo
              </button>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                {pending > 0
                  ? `${pending} mensajes pendientes`
                  : "Sin mensajes pendientes"}
              </p>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Mensajes recibidos" value={state.stats.messages} />
            <Stat label="Canales" value={state.stats.channels} />
            <Stat label="SKU distintos" value={state.stats.skus} />
            <Stat
              label="Pallets armados"
              value={order ? order.pallets.length : 0}
              tone={order ? "accent" : "default"}
            />
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-6 py-8">
        <Pipeline
          busy={busy}
          run={run}
          visibleSteps={visibleSteps}
        />
      </section>

      <PlantSection overlay={overlay} site={state.site} />

      <section className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-6 pb-14 lg:grid-cols-[1.05fr_1fr]">
        <Inbox messages={state.messages} />

        <div className="flex flex-col gap-4">
          {order ? (
            <OrderPanel order={order} duplicates={duplicates} />
          ) : (
            <EmptyResult />
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: "default" | "accent";
}) {
  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p
        className={`mt-1 text-3xl font-semibold tracking-tight ${
          tone === "accent" ? "text-orange-600 dark:text-orange-400" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function Pipeline({
  busy,
  run,
  visibleSteps,
}: {
  busy: boolean;
  run: DcState["run"];
  visibleSteps: number;
}) {
  const steps = run?.steps ?? [];

  return (
    <section className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
          Pipeline del bot
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
          {run ? `run ${run.id.slice(0, 8)} · ${run.startedLabel}` : "en espera"}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {STEP_NAMES.map((fallback, index) => {
          const step = steps[index];
          const done = Boolean(run) && index < visibleSteps;
          const active = busy && index === 0;

          return (
            <div
              key={fallback}
              className={`flex flex-col gap-1 rounded-lg border px-3 py-2.5 transition-colors ${
                done
                  ? "border-orange-500/30 bg-orange-500/[.06]"
                  : "border-black/[.06] bg-black/[.02] dark:border-white/[.08] dark:bg-white/[.03]"
              } ${active ? "animate-pulse" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] ${
                    done
                      ? "bg-orange-600 text-white"
                      : "border border-black/[.12] text-zinc-500 dark:border-white/[.16] dark:text-zinc-400"
                  }`}
                >
                  {done ? "✓" : index + 1}
                </span>
                <p className="text-xs font-semibold tracking-tight">
                  {step?.name ?? fallback}
                </p>
              </div>
              <p className="min-h-8 font-mono text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                {done ? step?.detail : "—"}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Inbox({ messages }: { messages: DcMessage[] }) {
  const channels = new Set(messages.map((message) => message.channel)).size;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Bandeja de entrada
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          {messages.length} mensajes · {channels} canales
        </span>
      </div>

      {messages.map((message) => {
        const channel = CHANNEL_STYLES[message.channel];

        return (
          <article
            key={message.id}
            className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${channel.badge}`}
                >
                  {channel.label}
                </span>
                <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                  {message.externalRef}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {message.receivedLabel}
              </span>
            </div>

            <p className="mt-2 text-sm font-semibold tracking-tight">
              {message.sender}
            </p>
            <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {message.rawText}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {message.lines.map((line) => (
                <span
                  key={`${message.id}-${line.sku}`}
                  className="rounded-md bg-black/[.04] px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-white/[.06] dark:text-zinc-300"
                >
                  {num(Number(line.qty))} × {line.sku}
                </span>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 border-t border-black/[.06] pt-2 dark:border-white/[.08]">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {message.destination}
              </span>
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                  PRIORITY_STYLE[message.priorityHint] ?? PRIORITY_STYLE[3]
                }`}
              >
                {PRIORITY_LABEL[message.priorityHint] ?? "Baja"} ·{" "}
                {message.status === "processed" ? "consolidado" : "pendiente"}
              </span>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function PlantSection({
  overlay,
  site,
}: {
  overlay: PlantOverlay | null;
  site: DcState["site"];
}) {
  const stops = overlay?.stops ?? [];
  return (
    <section className="mx-auto w-full max-w-7xl px-6 pb-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Planta del centro · PIC, sector 1, lote industrial 12
          </p>
          <h2 className="text-lg font-semibold tracking-tight">
            Dónde reserva el bot y por dónde sale el pedido
          </h2>
        </div>
        <Link
          href="/plantas/supply-petrolero"
          className="text-sm font-medium underline underline-offset-4"
        >
          Ver la planta completa
          {site ? ` · ${site.lat.toFixed(4)}; ${site.lng.toFixed(4)}` : ""}
        </Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="h-[520px]">
          <PlantViewer overlay={overlay} autoInterior />
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Picking por ubicación
          </p>
          {stops.length === 0 ? (
            <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Al procesar el lote, cada reserva se marca en su rack y se dibuja
              el recorrido hasta la playa de preparación.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {stops.map((stop) => (
                <li key={stop.code} className="rounded-lg border border-orange-500/30 bg-orange-500/5 px-3 py-2">
                  <p className="font-semibold">
                    {stop.code} · {num(stop.units)} u
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{stop.name}</p>
                  <p className="font-mono text-[11px] text-zinc-500">{stop.skus.join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
          {overlay && overlay.pallets.length > 0 && (
            <p className="mt-auto border-t border-black/[.08] pt-2 text-xs text-zinc-600 dark:border-white/[.1] dark:text-zinc-400">
              {overlay.pallets.length} pallets en la playa, frente al portón 1 →{" "}
              {overlay.carrier ?? "transportista a asignar"}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function EmptyResult() {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-black/[.12] px-6 py-10 text-center dark:border-white/[.16]">
      <p className="text-sm font-semibold tracking-tight">
        El bot todavía no procesó el lote.
      </p>
      <p className="max-w-sm text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
        Los cinco mensajes están en la bandeja. Al procesar, se consolidan en
        una orden, se reserva el stock y se arman los pallets.
      </p>
    </div>
  );
}

function OrderPanel({
  order,
  duplicates,
}: {
  order: DcOrder;
  duplicates: number;
}) {
  return (
    <>
      <section className="rounded-xl border border-black/[.08] bg-white dark:border-white/[.1] dark:bg-zinc-950">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400">
              Orden consolidada
            </p>
            <h2 className="text-2xl font-semibold tracking-tight">
              {order.code}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {order.customer} → {order.destination}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
              Lista para despacho
            </span>
            <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
              vence {order.dueLabel}
            </span>
            <span
              className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                PRIORITY_STYLE[order.priority] ?? PRIORITY_STYLE[3]
              }`}
            >
              Prioridad {PRIORITY_LABEL[order.priority] ?? "Baja"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-black/[.06] px-5 py-3 dark:border-white/[.08] sm:grid-cols-4">
          <MiniStat label="Fuentes" value={String(order.sourceCount)} />
          <MiniStat label="Líneas" value={String(order.lineCount)} />
          <MiniStat label="Unidades" value={num(order.totalUnits)} />
          <MiniStat label="Peso" value={`${num(order.totalWeightKg)} kg`} />
        </div>

        <p className="border-t border-black/[.06] px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:border-white/[.08] dark:text-zinc-400">
          {duplicates} líneas duplicadas eliminadas · {order.sourceCount}{" "}
          mensajes consolidados
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-black/[.08] bg-white dark:border-white/[.1] dark:bg-zinc-950">
        <table className="w-full text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">SKU</th>
              <th className="px-4 py-2.5 font-medium">Producto</th>
              <th className="px-4 py-2.5 text-right font-medium">Cant.</th>
              <th className="px-4 py-2.5 text-right font-medium">Peso</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
            {order.lines.map((line) => (
              <tr key={line.sku}>
                <td className="px-4 py-2.5 font-mono text-xs">{line.sku}</td>
                <td className="px-4 py-2.5">
                  {line.name}
                  {line.shortQty > 0 && (
                    <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 font-mono text-[9px] uppercase text-red-700 dark:bg-red-500/15 dark:text-red-300">
                      faltan {num(line.shortQty)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs">
                  {num(line.qty)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {num(line.weightKg)} kg
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Pallets armados
          </h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
            {order.pallets.length} unidades de carga
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {order.pallets.map((pallet) => (
            <PalletCard key={pallet.code} pallet={pallet} />
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-foreground px-5 py-4 text-background">
        <div className="flex flex-col gap-0.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] opacity-60">
            Handoff al transportista
          </p>
          <p className="text-lg font-semibold tracking-tight">
            {order.carrier ?? "Transportista asignado"}
          </p>
          <p className="text-sm opacity-70">
            Manifiesto {order.code} · {order.pallets.length} pallets
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-2xl font-semibold">
            {num(order.totalUnits)} u.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-60">
            Listo para carga
          </p>
        </div>
      </section>
    </>
  );
}

function PalletCard({ pallet }: { pallet: DcPallet }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-xs font-semibold">{pallet.code}</p>
        <span className="rounded-md bg-black/[.04] px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-white/[.06] dark:text-zinc-300">
          {num(pallet.weightKg)} kg
        </span>
      </div>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
        {num(pallet.units)} unidades · {pallet.carrier ?? "sin transportista"}
      </p>
      <ul className="flex flex-col gap-1 border-t border-black/[.06] pt-2 dark:border-white/[.08]">
        {pallet.lines.map((line) => (
          <li
            key={`${pallet.code}-${line.sku}`}
            className="flex items-center justify-between gap-2 text-[11px]"
          >
            <span className="truncate text-zinc-600 dark:text-zinc-300">
              {line.name}
            </span>
            <span className="shrink-0 font-mono text-zinc-500 dark:text-zinc-400">
              {num(line.qty)}
            </span>
          </li>
        ))}
      </ul>
      <span className="mt-1 w-fit rounded-full bg-orange-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-orange-700 dark:text-orange-300">
        {pallet.status === "packed" ? "Armado" : pallet.status}
      </span>
    </article>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-base font-semibold tracking-tight">{value}</p>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
    </div>
  );
}
