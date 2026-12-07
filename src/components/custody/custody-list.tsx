"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { InventoryItem, InventoryLocation } from "@/lib/inventory";
import {
  CUSTODY_STATUS_LABELS,
  type CustodyTransfer,
} from "@/lib/custody-constants";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

type VehicleOption = { id: string; plate: string };
type LineDraft = { itemId: string; qty: string };

export default function CustodyList({
  slug,
  companyId,
  locations,
  items,
  vehicles,
  transfers,
  editable,
}: {
  slug: string;
  companyId: string;
  locations: InventoryLocation[];
  items: InventoryItem[];
  vehicles: VehicleOption[];
  transfers: CustodyTransfer[];
  editable: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [fromLocation, setFromLocation] = useState(locations[0]?.id ?? "");
  const [toLocation, setToLocation] = useState(locations[1]?.id ?? "");
  const [driverName, setDriverName] = useState("");
  const [reference, setReference] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [seal, setSeal] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([
    { itemId: items[0]?.id ?? "", qty: "1" },
  ]);

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const response = await fetch("/api/custody/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        from_location_id: fromLocation,
        to_location_id: toLocation,
        driver_name: driverName,
        reference,
        vehicle_id: vehicleId || null,
        seal,
        lines: lines
          .filter((line) => line.itemId && Number(line.qty) > 0)
          .map((line) => ({ item_id: line.itemId, qty: Number(line.qty) })),
      }),
    });

    const payload = (await response.json()) as { id?: string; error?: string };
    setBusy(false);

    if (!response.ok || !payload.id) {
      setError(payload.error ?? "No se pudo crear la transferencia.");
      return;
    }

    router.push(`/empresas/${slug}/custodia/${payload.id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      {editable && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            {open ? "Cerrar" : "+ Nueva transferencia"}
          </button>

          {open && (
            <form
              onSubmit={submit}
              className="flex flex-col gap-4 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
            >
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
                Documento de transferencia
              </h3>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Origen</span>
                  <select
                    className={inputClass}
                    value={fromLocation}
                    onChange={(event) => setFromLocation(event.target.value)}
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Destino</span>
                  <select
                    className={inputClass}
                    value={toLocation}
                    onChange={(event) => setToLocation(event.target.value)}
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Responsable del transporte</span>
                  <input
                    className={inputClass}
                    value={driverName}
                    onChange={(event) => setDriverName(event.target.value)}
                    placeholder="Nombre y apellido"
                    required
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Vehículo</span>
                  <select
                    className={inputClass}
                    value={vehicleId}
                    onChange={(event) => setVehicleId(event.target.value)}
                  >
                    <option value="">Sin vehículo</option>
                    {vehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.plate}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Remito / referencia</span>
                  <input
                    className={inputClass}
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Precinto</span>
                  <input
                    className={inputClass}
                    value={seal}
                    onChange={(event) => setSeal(event.target.value)}
                  />
                </label>
              </div>

              <div className="flex flex-col gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                  Bultos
                </p>
                {lines.map((line, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-1 flex-col gap-1 text-xs">
                      <span className="font-medium">Producto</span>
                      <select
                        className={inputClass}
                        value={line.itemId}
                        onChange={(event) =>
                          updateLine(index, { itemId: event.target.value })
                        }
                      >
                        {items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.sku} · {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex w-28 flex-col gap-1 text-xs">
                      <span className="font-medium">Cantidad</span>
                      <input
                        className={inputClass}
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={line.qty}
                        onChange={(event) =>
                          updateLine(index, { qty: event.target.value })
                        }
                      />
                    </label>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                        className="pb-2 text-xs text-red-600 hover:underline dark:text-red-400"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setLines((current) => [
                      ...current,
                      { itemId: items[0]?.id ?? "", qty: "1" },
                    ])
                  }
                  className="self-start text-xs text-orange-600 hover:underline dark:text-orange-400"
                >
                  + Agregar bulto
                </button>
              </div>

              <button
                type="submit"
                disabled={busy || !fromLocation || !toLocation || !driverName}
                className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
              >
                Crear transferencia
              </button>
            </form>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Código</th>
              <th className="px-4 py-3 font-medium">Recorrido</th>
              <th className="px-4 py-3 font-medium">Responsable actual</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Bultos</th>
            </tr>
          </thead>
          <tbody>
            {transfers.map((transfer) => (
              <tr
                key={transfer.id}
                className="border-t border-black/[.06] hover:bg-black/[.02] dark:border-white/[.08] dark:hover:bg-white/[.04]"
              >
                <td className="px-4 py-2">
                  <Link
                    href={`/empresas/${slug}/custodia/${transfer.id}`}
                    className="font-mono text-[11px] text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                  >
                    {transfer.code}
                  </Link>
                  {transfer.reference && (
                    <p className="text-[11px] text-zinc-500">
                      {transfer.reference}
                    </p>
                  )}
                </td>
                <td className="px-4 py-2 text-xs">
                  {transfer.from_location_code} → {transfer.to_location_code}
                </td>
                <td className="px-4 py-2">
                  {transfer.custodian_name ?? transfer.driver_name}
                </td>
                <td className="px-4 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] ${
                      transfer.status === "disputed"
                        ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                        : transfer.status === "received"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : transfer.status === "in_transit"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                            : "bg-zinc-100 text-zinc-600 dark:bg-white/[.06] dark:text-zinc-300"
                    }`}
                  >
                    {CUSTODY_STATUS_LABELS[transfer.status]}
                  </span>
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {transfer.lines_total}
                </td>
              </tr>
            ))}
            {transfers.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-zinc-500" colSpan={5}>
                  Sin transferencias. Creá una y registrá la carga con foto,
                  firma y escaneo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
