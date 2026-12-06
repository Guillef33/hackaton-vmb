"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import type { MapSite, MapVehicle } from "@/lib/map";
import MapEditor, { type MapTarget } from "./map-editor";

const FleetMap = dynamic(() => import("./fleet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center rounded-xl border border-black/[.08] bg-black/[.03] text-sm text-zinc-500 dark:border-white/[.12] dark:bg-white/[.04]">
      Cargando mapa...
    </div>
  ),
});

const KIND_LABEL: Record<MapSite["kind"], string> = {
  base: "Base",
  yacimiento: "Yacimiento",
  planta: "Planta",
  deposito: "Depósito",
};

const KIND_COLOR: Record<MapSite["kind"], string> = {
  base: "#3b82f6",
  yacimiento: "#22c55e",
  planta: "#a855f7",
  deposito: "#eab308",
};

const STATUS_COLOR: Record<MapVehicle["status"], string> = {
  available: "#22c55e",
  on_route: "#f97316",
  maintenance: "#eab308",
};

export default function MapWorkspace({
  companyId,
  companyName,
  sites,
  vehicles,
}: {
  companyId: string;
  companyName: string;
  sites: MapSite[];
  vehicles: MapVehicle[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<MapTarget | null>(null);
  const [trail, setTrail] = useState<Array<[number, number]>>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedSite =
    target?.type === "site" && target.id
      ? (sites.find((site) => site.id === target.id) ?? null)
      : null;

  const selectedVehicle =
    target?.type === "vehicle" && target.id
      ? (vehicles.find((vehicle) => vehicle.id === target.id) ?? null)
      : null;

  async function loadTrail(vehicleId: string) {
    setError(null);
    const response = await fetch(
      `/api/vehicles/${vehicleId}/position?limit=200`,
    );

    if (!response.ok) {
      setError("No se pudo cargar el recorrido.");
      return;
    }

    const payload = (await response.json()) as {
      positions: Array<{ lat: number; lng: number }>;
    };

    if (payload.positions.length === 0) {
      setError("El vehículo no tiene posiciones registradas.");
      setTrail([]);
      return;
    }

    setTrail(
      payload.positions.map((position) => [position.lat, position.lng]),
    );
  }

  async function remove(type: "site" | "vehicle", id: string) {
    setError(null);
    const response = await fetch(`/api/${type}s/${id}`, { method: "DELETE" });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      setError(payload.error ?? "No se pudo eliminar.");
      return;
    }

    setTarget(null);
    router.refresh();
  }

  async function move(
    type: "site" | "vehicle",
    id: string,
    lat: number,
    lng: number,
  ) {
    setError(null);
    const response = await fetch(`/api/${type}s/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
    });

    if (!response.ok) {
      setError("No se pudo guardar la nueva posición.");
      return;
    }

    router.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="flex max-h-[70vh] min-h-[540px] flex-col gap-4 overflow-y-auto rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
              Mapa operativo
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">
              {companyName}
            </h2>
          </div>

          {isPending ? null : session?.user ? (
            <button
              type="button"
              onClick={() => {
                setEditing((value) => !value);
                setTarget(null);
              }}
              className={`rounded-md px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                editing
                  ? "bg-orange-600 text-white"
                  : "border border-black/[.12] text-zinc-600 hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
              }`}
            >
              {editing ? "Editando" : "Editar"}
            </button>
          ) : (
            <Link
              href={`/login?next=${pathname}`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600 dark:border-white/[.18] dark:text-zinc-300"
            >
              Ingresar
            </Link>
          )}
        </div>

        {editing && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTarget({ type: "site", id: null })}
              className="flex-1 rounded-md border border-black/[.12] px-2 py-1.5 text-xs font-medium transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
            >
              + Sitio
            </button>
            <button
              type="button"
              onClick={() => setTarget({ type: "vehicle", id: null })}
              className="flex-1 rounded-md border border-black/[.12] px-2 py-1.5 text-xs font-medium transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
            >
              + Camión
            </button>
          </div>
        )}

        {error && (
          <p className="rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Sitios · {sites.length}
          </h3>
          {sites.map((site) => (
            <button
              key={site.id}
              type="button"
              onClick={() => setTarget({ type: "site", id: site.id })}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-black/[.04] dark:hover:bg-white/[.06]"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: KIND_COLOR[site.kind] }}
              />
              <span className="flex-1">{site.name}</span>
              <span className="font-mono text-[9px] uppercase text-zinc-400">
                {KIND_LABEL[site.kind]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Camiones · {vehicles.length}
          </h3>
          {vehicles.map((vehicle) => (
            <button
              key={vehicle.id}
              type="button"
              onClick={() => setTarget({ type: "vehicle", id: vehicle.id })}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-black/[.04] dark:hover:bg-white/[.06]"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: STATUS_COLOR[vehicle.status] }}
              />
              <span className="flex-1 font-mono text-xs">{vehicle.plate}</span>
              <span className="text-[10px] text-zinc-400">
                {vehicle.capacity_tons} t
              </span>
            </button>
          ))}
        </div>

        {target?.type === "vehicle" && target.id && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadTrail(target.id as string)}
              className="flex-1 rounded-md border border-black/[.12] px-2 py-1.5 text-xs font-medium transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
            >
              Ver recorrido
            </button>
            {trail.length > 0 && (
              <button
                type="button"
                onClick={() => setTrail([])}
                className="rounded-md border border-black/[.12] px-2 py-1.5 text-xs text-zinc-500 dark:border-white/[.18]"
              >
                Limpiar
              </button>
            )}
          </div>
        )}

        {target && editing && (
          <MapEditor
            key={`${target.type}-${target.id ?? "new"}`}
            target={target}
            site={selectedSite}
            vehicle={selectedVehicle}
            sites={sites}
            companyId={companyId}
            onCancel={() => setTarget(null)}
            onDelete={
              target.id
                ? () => void remove(target.type, target.id as string)
                : undefined
            }
          />
        )}

        {editing && (
          <p className="mt-auto text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Arrastrá un marcador para moverlo. Los cambios se guardan
            automáticamente. También podés editar nombre, tipo, patente y
            capacidad.
          </p>
        )}
      </aside>

      <div className="h-[70vh] min-h-[540px]">
        <FleetMap
          sites={sites}
          vehicles={vehicles}
          editing={editing}
          trail={trail}
          onSelect={(value) => setTarget(value)}
          onMoveSite={(id, lat, lng) => void move("site", id, lat, lng)}
          onMoveVehicle={(id, lat, lng) => void move("vehicle", id, lat, lng)}
        />
      </div>
    </div>
  );
}
