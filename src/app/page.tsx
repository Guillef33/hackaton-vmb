import { Suspense } from "react";
import { listShipments, type ShipmentStatus } from "@/lib/shipments";

const statusLabel: Record<ShipmentStatus, string> = {
  pending: "Pendiente",
  in_transit: "En tránsito",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const statusClass: Record<ShipmentStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  in_transit: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  delivered:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  cancelled: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300",
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});

async function ShipmentsOverview() {
  const shipments = await listShipments();
  const inTransit = shipments.filter((s) => s.status === "in_transit").length;
  const delivered = shipments.filter((s) => s.status === "delivered").length;

  return (
    <section className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Envíos registrados" value={shipments.length} />
        <Stat label="En tránsito" value={inTransit} />
        <Stat label="Entregados" value={delivered} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.145]">
        {shipments.length === 0 ? (
          <p className="p-6 text-sm text-zinc-600 dark:text-zinc-400">
            Todavía no hay envíos. Ejecutá{" "}
            <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-white/[.08]">
              npm run db:migrate
            </code>{" "}
            para cargar los datos de ejemplo.
          </p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-black/[.03] text-xs uppercase tracking-wide text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3 font-medium">Origen</th>
                <th className="px-4 py-3 font-medium">Destino</th>
                <th className="px-4 py-3 font-medium">Carga</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Creado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
              {shipments.map((shipment) => (
                <tr key={shipment.id}>
                  <td className="px-4 py-3 font-mono text-xs">
                    {shipment.tracking_code}
                  </td>
                  <td className="px-4 py-3">{shipment.origin}</td>
                  <td className="px-4 py-3">{shipment.destination}</td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                    {shipment.cargo ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[shipment.status]}`}
                    >
                      {statusLabel[shipment.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                    {dateFormat.format(shipment.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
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

function ShipmentsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[92px] animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.145] dark:bg-white/[.04]"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.145] dark:bg-white/[.04]" />
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-5xl flex-col gap-10 px-6 py-16">
        <header className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Vaca Muerta Build · Equipo 3D
          </span>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Logística VMB
          </h1>
          <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
            Base del proyecto: Next.js (App Router) + Neon Postgres. Desde acá el
            equipo puede sumar tracking, rutas, choferes y el resto del dominio.
          </p>
        </header>

        <Suspense fallback={<ShipmentsSkeleton />}>
          <ShipmentsOverview />
        </Suspense>
      </main>
    </div>
  );
}
