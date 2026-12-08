"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CaiRangeRow } from "@/lib/compliance";
import type { TripStatus } from "@/lib/logistics-constants";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

const ACTIONS: Record<
  string,
  { label: string; action: string; from: TripStatus[]; tone: string }
> = {
  dispatch: {
    label: "Despachar viaje",
    action: "dispatch",
    from: ["ready"],
    tone: "bg-foreground text-background",
  },
  receive: {
    label: "Confirmar recepción",
    action: "receive",
    from: ["dispatched"],
    tone: "bg-foreground text-background",
  },
  close: {
    label: "Cerrar viaje",
    action: "close",
    from: ["received"],
    tone: "bg-foreground text-background",
  },
  dispute: {
    label: "Disputar",
    action: "dispute",
    from: ["ready", "dispatched", "received"],
    tone: "border border-amber-500/50 text-amber-700 dark:text-amber-400",
  },
  reopen: {
    label: "Reabrir",
    action: "reopen",
    from: ["disputed"],
    tone: "border border-black/[.12] text-zinc-600 dark:border-white/[.18] dark:text-zinc-300",
  },
};

export default function TripActions({
  slug,
  companyId,
  tripId,
  status,
  remitoId,
  remitoCode,
  caiRanges,
  defaults,
  editable,
}: {
  slug: string;
  companyId: string;
  tripId: string;
  status: TripStatus;
  remitoId: string | null;
  remitoCode: string | null;
  caiRanges: CaiRangeRow[];
  defaults: {
    receiverName: string;
    origin: string;
    destination: string;
    cargo: string;
    qty: string;
    unit: string;
    vehiclePlate: string;
    driverName: string;
  };
  editable: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRemito, setShowRemito] = useState(false);

  const activeCai = caiRanges.filter((range) => range.status === "active");
  const [caiRangeId, setCaiRangeId] = useState(activeCai[0]?.id ?? "");
  const [receiverName, setReceiverName] = useState(defaults.receiverName);
  const [receiverDoc, setReceiverDoc] = useState("");
  const [origin, setOrigin] = useState(defaults.origin);
  const [destination, setDestination] = useState(defaults.destination);
  const [cargo, setCargo] = useState(defaults.cargo);
  const [qty, setQty] = useState(defaults.qty || "1");
  const [unit, setUnit] = useState(defaults.unit || "unidad");

  async function runAction(action: string) {
    setBusy(action);
    setError(null);
    const response = await fetch(`/api/trips/${tripId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_id: companyId, action }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);
    if (!response.ok) {
      setError(payload?.error ?? "No se pudo actualizar el viaje.");
      return;
    }
    router.refresh();
  }

  async function issueRemito(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!caiRangeId) {
      setError("No hay un rango de CAI activo.");
      return;
    }

    setBusy("remito");
    const response = await fetch("/api/remitos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        cai_range_id: caiRangeId,
        trip_id: tripId,
        receiver_name: receiverName,
        receiver_doc: receiverDoc,
        origin,
        destination,
        cargo,
        qty: Number(qty),
        unit,
        vehicle_plate: defaults.vehiclePlate,
        driver_name: defaults.driverName,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { remito?: { id: string }; error?: string }
      | null;
    setBusy(null);

    if (!response.ok || !payload?.remito) {
      setError(payload?.error ?? "No se pudo emitir el remito.");
      return;
    }

    router.push(`/empresas/${slug}/remitos/${payload.remito.id}`);
  }

  if (!editable) return null;

  const available = Object.values(ACTIONS).filter((entry) =>
    entry.from.includes(status),
  );

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <div className="flex flex-wrap items-center gap-2">
        {remitoId ? (
          <Link
            href={`/empresas/${slug}/remitos/${remitoId}`}
            className="rounded-md border border-black/[.12] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
          >
            Ver {remitoCode ?? "remito"}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setShowRemito((value) => !value)}
            className="rounded-md border border-orange-500/40 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-orange-600 transition-colors hover:bg-orange-500/[.06] dark:text-orange-400"
          >
            {showRemito ? "Cerrar" : "Emitir remito"}
          </button>
        )}

        {available.map((entry) => (
          <button
            key={entry.action}
            type="button"
            onClick={() => runAction(entry.action)}
            disabled={busy !== null}
            className={`rounded-md px-3 py-2 text-sm font-medium disabled:opacity-50 ${entry.tone}`}
          >
            {busy === entry.action ? "Guardando..." : entry.label}
          </button>
        ))}

        {status === "ready" && !remitoId && (
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
            Sin remito no se despacha
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/[.06] px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {showRemito && !remitoId && (
        <form onSubmit={issueRemito} className="flex flex-col gap-3 border-t border-black/[.06] pt-4 dark:border-white/[.08]">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            Remito digital · CAI del tenant
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs sm:col-span-2">
              <span className="font-medium">Rango de CAI</span>
              <select
                className={inputClass}
                value={caiRangeId}
                onChange={(event) => setCaiRangeId(event.target.value)}
                required
              >
                <option value="">Seleccionar</option>
                {activeCai.map((range) => (
                  <option key={range.id} value={range.id}>
                    PV {range.point_of_sale} · CAI {range.cai} ·{" "}
                    {range.next_number}/{range.end_number}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Destinatario</span>
              <input
                className={inputClass}
                value={receiverName}
                onChange={(event) => setReceiverName(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">CUIT / DNI</span>
              <input
                className={inputClass}
                value={receiverDoc}
                onChange={(event) => setReceiverDoc(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Origen</span>
              <input
                className={inputClass}
                value={origin}
                onChange={(event) => setOrigin(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Destino</span>
              <input
                className={inputClass}
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs sm:col-span-2">
              <span className="font-medium">Carga</span>
              <input
                className={inputClass}
                value={cargo}
                onChange={(event) => setCargo(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Cantidad</span>
              <input
                className={inputClass}
                type="number"
                min="0.001"
                step="0.001"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Unidad</span>
              <input
                className={inputClass}
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy === "remito"}
            className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy === "remito" ? "Emitiendo..." : "Emitir remito"}
          </button>
        </form>
      )}
    </div>
  );
}
