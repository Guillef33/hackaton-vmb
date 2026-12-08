"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { GateReason, GateResult } from "@/lib/compliance";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

const GATE_STYLE: Record<string, string> = {
  ready:
    "border-emerald-500/40 bg-emerald-500/[.08] text-emerald-900 dark:text-emerald-200",
  warning:
    "border-amber-500/40 bg-amber-500/[.08] text-amber-900 dark:text-amber-200",
  blocked:
    "border-red-500/40 bg-red-500/[.08] text-red-900 dark:text-red-200",
};

const GATE_LABEL: Record<string, string> = {
  ready: "HABILITADO",
  warning: "CON ADVERTENCIA",
  blocked: "BLOQUEADO",
};

const SEVERITY_STYLE: Record<string, string> = {
  B: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  W: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  I: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
};

export default function BarrierScreen({
  slug,
  companyId,
  vehicles,
  sites,
  editable,
}: {
  slug: string;
  companyId: string;
  vehicles: { id: string; plate: string }[];
  sites: { id: string; name: string }[];
  editable: boolean;
}) {
  const router = useRouter();
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "");
  const [driverName, setDriverName] = useState("");
  const [driverDoc, setDriverDoc] = useState("");
  const [operatorName, setOperatorName] = useState("YPF");
  const [cargoType, setCargoType] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState("unidad");
  const [originId, setOriginId] = useState(sites[0]?.id ?? "");
  const [destinationId, setDestinationId] = useState(
    sites[1]?.id ?? sites[0]?.id ?? "",
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GateResult | null>(null);
  const [overridden, setOverridden] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const effective = overridden
    ? "warning"
    : result?.result ?? null;

  async function evaluate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setOverridden(false);
    setBusy("gate");

    const response = await fetch("/api/compliance/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        vehicle_id: vehicleId || null,
        driver_name: driverName,
        driver_document: driverDoc,
        operator_name: operatorName,
        cargo_type: cargoType,
        origin_site_id: originId || null,
        destination_site_id: destinationId || null,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { check?: GateResult; error?: string }
      | null;
    setBusy(null);

    if (!response.ok || !payload?.check) {
      setError(payload?.error ?? "No se pudo evaluar el despacho.");
      return;
    }
    setResult(payload.check);
  }

  async function override() {
    if (!result) return;
    setError(null);
    setBusy("override");

    const response = await fetch(`/api/compliance/gate/${result.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_id: companyId, reason: overrideReason }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo registrar la excepción.");
      return;
    }
    setOverridden(true);
  }

  async function createTrip() {
    if (!result) return;
    setError(null);
    setBusy("trip");

    const response = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        check_id: result.id,
        operator_name: operatorName,
        service_type: serviceType,
        cargo_description: cargoType,
        qty: qty ? Number(qty) : null,
        unit,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { trip?: { id: string }; error?: string }
      | null;
    setBusy(null);

    if (!response.ok || !payload?.trip) {
      setError(payload?.error ?? "No se pudo registrar el viaje.");
      return;
    }
    router.push(`/empresas/${slug}/viajes/${payload.trip.id}`);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
      <form onSubmit={evaluate} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Patente</span>
            <select
              className={inputClass}
              value={vehicleId}
              onChange={(event) => setVehicleId(event.target.value)}
              required
            >
              <option value="">Seleccionar</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.plate}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Operadora</span>
            <input
              className={inputClass}
              value={operatorName}
              onChange={(event) => setOperatorName(event.target.value)}
              placeholder="YPF, PAE, Vista, Tecpetrol"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Chofer</span>
            <input
              className={inputClass}
              value={driverName}
              onChange={(event) => setDriverName(event.target.value)}
              required
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">DNI</span>
            <input
              className={inputClass}
              value={driverDoc}
              onChange={(event) => setDriverDoc(event.target.value)}
              required
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Tipo de carga</span>
            <input
              className={inputClass}
              value={cargoType}
              onChange={(event) => setCargoType(event.target.value)}
              placeholder="OCTG, áridos, peligrosas"
              required
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Servicio</span>
            <input
              className={inputClass}
              value={serviceType}
              onChange={(event) => setServiceType(event.target.value)}
              placeholder="Transporte, alquiler..."
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Origen</span>
            <select
              className={inputClass}
              value={originId}
              onChange={(event) => setOriginId(event.target.value)}
            >
              <option value="">Sin sitio</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Destino</span>
            <select
              className={inputClass}
              value={destinationId}
              onChange={(event) => setDestinationId(event.target.value)}
            >
              <option value="">Sin sitio</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Cantidad</span>
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.001"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
              placeholder="Opcional"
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

        {error && (
          <p className="rounded-md border border-red-500/30 bg-red-500/[.06] px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy !== null}
          className="rounded-md bg-foreground px-4 py-3 font-mono text-xs uppercase tracking-[0.16em] text-background disabled:opacity-50"
        >
          {busy === "gate" ? "Evaluando..." : "Escanear despacho"}
        </button>
      </form>

      <div className="flex flex-col gap-4">
        <div
          className={`flex min-h-[320px] flex-col justify-between rounded-2xl border-2 p-8 ${
            effective
              ? GATE_STYLE[effective]
              : "border-black/[.08] bg-black/[.02] text-zinc-500 dark:border-white/[.1] dark:bg-white/[.03]"
          }`}
        >
          {!result ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] opacity-70">
                Semáforo de despacho
              </p>
              <p className="text-5xl font-semibold tracking-tight">—</p>
              <p className="max-w-xs text-sm opacity-70">
                Cargá la patente y el chofer. El gate decide en segundos.
              </p>
            </div>
          ) : (
            <>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] opacity-70">
                  Semáforo de despacho
                </p>
                <p className="mt-2 text-5xl font-black tracking-tight">
                  {overridden ? "EXCEPCIÓN" : GATE_LABEL[result.result]}
                </p>
                <p className="mt-2 text-sm opacity-80">
                  {driverName} · {cargoType} ·{" "}
                  {sites.find((site) => site.id === destinationId)?.name ?? "—"}
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                {result.reasons.slice(0, 8).map((reason: GateReason) => (
                  <div
                    key={`${reason.requirement_id}-${reason.document_type_code}`}
                    className="flex items-start gap-2 rounded-md border border-black/[.08] bg-white/70 px-3 py-2 text-xs dark:border-white/[.12] dark:bg-black/20"
                  >
                    <span
                      className={`mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold ${SEVERITY_STYLE[reason.severity] ?? SEVERITY_STYLE.I}`}
                    >
                      {reason.severity}
                    </span>
                    <span>{reason.message}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {result && editable && (
          <div className="flex flex-col gap-3 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
            {result.result === "blocked" && !overridden && (
              <>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  Excepción auditada
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Podés autorizar la salida dejando el motivo. Queda registrado
                  con tu usuario y la hora.
                </p>
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={overrideReason}
                  onChange={(event) => setOverrideReason(event.target.value)}
                  placeholder="Motivo de la excepción (mínimo 10 caracteres)"
                />
                <button
                  type="button"
                  onClick={override}
                  disabled={busy !== null || overrideReason.trim().length < 10}
                  className="self-start rounded-md border border-amber-500/50 px-4 py-2 text-sm font-medium text-amber-700 disabled:opacity-50 dark:text-amber-400"
                >
                  {busy === "override" ? "Registrando..." : "Autorizar excepción"}
                </button>
              </>
            )}

            {(result.result !== "blocked" || overridden) && (
              <button
                type="button"
                onClick={createTrip}
                disabled={busy !== null}
                className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
              >
                {busy === "trip" ? "Registrando..." : "Registrar viaje"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
