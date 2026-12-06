"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MapSite, MapVehicle } from "@/lib/map";

export type MapTarget = { type: "site" | "vehicle"; id: string | null };

const inputClass =
  "w-full rounded-md border border-black/[.12] bg-transparent px-2.5 py-1.5 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function MapEditor({
  target,
  site,
  vehicle,
  sites,
  companyId,
  onCancel,
  onDelete,
}: {
  target: MapTarget;
  site: MapSite | null;
  vehicle: MapVehicle | null;
  sites: MapSite[];
  companyId: string;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const router = useRouter();
  const isNew = target.id === null;

  const [siteName, setSiteName] = useState(site?.name ?? "");
  const [siteKind, setSiteKind] = useState<MapSite["kind"]>(
    site?.kind ?? "base",
  );
  const [siteLat, setSiteLat] = useState(String(site?.lat ?? -38.3541));
  const [siteLng, setSiteLng] = useState(String(site?.lng ?? -68.7876));

  const [plate, setPlate] = useState(vehicle?.plate ?? "");
  const [capacity, setCapacity] = useState(
    String(vehicle?.capacity_tons ?? 20),
  );
  const [status, setStatus] = useState<MapVehicle["status"]>(
    vehicle?.status ?? "available",
  );
  const [currentSite, setCurrentSite] = useState(vehicle?.site_id ?? "");
  const [vehicleLat, setVehicleLat] = useState(
    vehicle?.lat !== null && vehicle?.lat !== undefined
      ? String(vehicle.lat)
      : "",
  );
  const [vehicleLng, setVehicleLng] = useState(
    vehicle?.lng !== null && vehicle?.lng !== undefined
      ? String(vehicle.lng)
      : "",
  );

  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const isSite = target.type === "site";
    const url = isSite
      ? `/api/sites${isNew ? "" : `/${target.id}`}`
      : `/api/vehicles${isNew ? "" : `/${target.id}`}`;

    const body = isSite
      ? {
          ...(isNew ? { company_id: companyId } : {}),
          name: siteName,
          kind: siteKind,
          lat: Number(siteLat),
          lng: Number(siteLng),
        }
      : {
          ...(isNew ? { company_id: companyId } : {}),
          plate,
          capacity_tons: Number(capacity),
          status,
          current_site_id: currentSite,
          lat: vehicleLat === "" ? null : Number(vehicleLat),
          lng: vehicleLng === "" ? null : Number(vehicleLng),
        };

    const response = await fetch(url, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const payload = (await response.json()) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo guardar.");
      setPending(false);
      return;
    }

    setPending(false);
    onCancel();
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-lg border border-orange-500/30 bg-orange-500/[.04] p-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          {isNew ? "Nuevo" : "Editar"}{" "}
          {target.type === "site" ? "sitio" : "camión"}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-zinc-500 hover:text-foreground"
        >
          Cerrar
        </button>
      </div>

      {target.type === "site" ? (
        <>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Nombre</span>
            <input
              className={inputClass}
              value={siteName}
              onChange={(event) => setSiteName(event.target.value)}
              required
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Tipo</span>
            <select
              className={inputClass}
              value={siteKind}
              onChange={(event) =>
                setSiteKind(event.target.value as MapSite["kind"])
              }
            >
              <option value="base">Base / depósito</option>
              <option value="yacimiento">Yacimiento</option>
              <option value="planta">Planta</option>
              <option value="deposito">Depósito</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Latitud</span>
              <input
                className={inputClass}
                value={siteLat}
                onChange={(event) => setSiteLat(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Longitud</span>
              <input
                className={inputClass}
                value={siteLng}
                onChange={(event) => setSiteLng(event.target.value)}
                required
              />
            </label>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Patente</span>
              <input
                className={inputClass}
                value={plate}
                onChange={(event) => setPlate(event.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Capacidad (t)</span>
              <input
                type="number"
                min="0.1"
                step="0.1"
                className={inputClass}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Estado</span>
              <select
                className={inputClass}
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as MapVehicle["status"])
                }
              >
                <option value="available">Disponible</option>
                <option value="on_route">En ruta</option>
                <option value="maintenance">Mantenimiento</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Sitio actual</span>
              <select
                className={inputClass}
                value={currentSite}
                onChange={(event) => setCurrentSite(event.target.value)}
              >
                <option value="">Sin asignar</option>
                {sites.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Latitud</span>
              <input
                className={inputClass}
                value={vehicleLat}
                onChange={(event) => setVehicleLat(event.target.value)}
                placeholder="Arrastrá el marcador"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Longitud</span>
              <input
                className={inputClass}
                value={vehicleLng}
                onChange={(event) => setVehicleLng(event.target.value)}
                placeholder="Arrastrá el marcador"
              />
            </label>
          </div>
        </>
      )}

      {error && (
        <p className="rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-8 flex-1 rounded-md bg-orange-600 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Guardando..." : "Guardar"}
        </button>

        {!isNew && onDelete && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("¿Eliminar este elemento?")) onDelete();
            }}
            className="h-8 rounded-md border border-red-500/30 px-3 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
          >
            Eliminar
          </button>
        )}
      </div>
    </form>
  );
}
