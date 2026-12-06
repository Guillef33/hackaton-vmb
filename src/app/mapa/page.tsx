import { Suspense } from "react";
import { listVehicleLocations } from "@/lib/fleet";
import TruckMap from "./truck-map";

const statusLabel: Record<string, string> = {
  available: "Disponible",
  on_route: "En ruta",
  maintenance: "Mantenimiento",
};

const statusClass: Record<string, string> = {
  available:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  on_route: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  maintenance:
    "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

function MapSkeleton() {
  return (
    <div className="h-[480px] animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.145] dark:bg-white/[.04]" />
  );
}

async function MapContent() {
  const vehicles = await listVehicleLocations();
  const inRoute = vehicles.filter((v) => v.status === "on_route").length;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Camiones" value={vehicles.length} />
        <Stat label="En ruta" value={inRoute} />
        <Stat
          label="Disponibles"
          value={vehicles.filter((v) => v.status === "available").length}
        />
      </div>

      <TruckMap vehicles={vehicles} />

      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
        <Legend color="#10b981" label="Disponible" />
        <Legend color="#3b82f6" label="En ruta" />
        <Legend color="#f59e0b" label="Mantenimiento" />
        <span className="ml-auto">
          Datos: OpenStreetMap · posiciones estimadas por sitio/GPS
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.145]">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-black/[.03] text-xs uppercase tracking-wide text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Patente</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Sitio</th>
              <th className="px-4 py-3 font-medium">Capacidad</th>
              <th className="px-4 py-3 font-medium">Última señal</th>
              <th className="px-4 py-3 font-medium">Coordenadas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
            {vehicles.map((vehicle) => (
              <tr key={vehicle.id}>
                <td className="px-4 py-3 font-mono text-xs">{vehicle.plate}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[vehicle.status]}`}
                  >
                    {statusLabel[vehicle.status]}
                  </span>
                </td>
                <td className="px-4 py-3">{vehicle.site_name ?? "—"}</td>
                <td className="px-4 py-3">{vehicle.capacity_tons} t</td>
                <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                  {vehicle.last_seen_at
                    ? dateFormat.format(vehicle.last_seen_at)
                    : "—"}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                  {vehicle.lat !== null && vehicle.lng !== null
                    ? `${vehicle.lat.toFixed(4)}, ${vehicle.lng.toFixed(4)}`
                    : "Sin posición"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.145] dark:bg-black">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="inline-block h-3 w-3 rounded-full border-2 border-white shadow"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

export default function MapaPage() {
  return (
    <main className="flex flex-1 justify-center bg-zinc-50 px-6 py-16 dark:bg-black">
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Flota
          </span>
          <h1 className="text-3xl font-semibold tracking-tight">
            Mapa de camiones
          </h1>
          <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
            Posición estimada de cada camión de la flota. Base para sumar GPS
            real, geocercas y tiempos de viaje.
          </p>
        </header>

        <Suspense fallback={<MapSkeleton />}>
          <MapContent />
        </Suspense>
      </div>
    </main>
  );
}
