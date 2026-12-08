import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { listTrips } from "@/lib/logistics";
import {
  TRIP_STATUS_LABELS,
  TRIP_STATUS_STYLE,
  FIELD_TICKET_STATUS_LABELS,
} from "@/lib/logistics-constants";
import CompanyHeader from "@/components/companies/company-header";

function TripsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

async function TripsContent({ params }: { params: Promise<{ slug: string }> }) {
  await io();
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { data: session } = await auth.getSession();
  if (!session?.user) {
    redirect(`/login?next=/empresas/${slug}/viajes`);
  }

  const role = await getMembership(company.id, session.user.id);
  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso a los viajes de {company.name}.
          </p>
        </div>
      </>
    );
  }

  const trips = await listTrips(company.id);

  const counts = {
    pending: trips.filter((trip) => trip.status === "docs_pending").length,
    active: trips.filter((trip) =>
      ["dispatched", "received", "disputed"].includes(trip.status),
    ).length,
    closed: trips.filter((trip) => trip.status === "closed").length,
  };

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
              Viajes
            </p>
            <h2 className="text-3xl font-semibold tracking-tight">
              Un viaje, toda la evidencia
            </h2>
            <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
              Cada viaje une el gate, el remito, la custodia y el field ticket.
              Si falta un documento, el viaje queda en documentación pendiente
              y no se despacha.
            </p>
          </div>

          <Link
            href={`/empresas/${company.slug}/barrera`}
            className="rounded-md bg-foreground px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-background"
          >
            Modo barrera
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard label="Viajes" value={trips.length} />
          <SummaryCard
            label="Documentación pendiente"
            value={counts.pending}
            tone="bad"
          />
          <SummaryCard label="En curso" value={counts.active} tone="info" />
          <SummaryCard label="Cerrados" value={counts.closed} tone="ok" />
        </div>

        <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Viaje</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Operadora</th>
                <th className="px-4 py-3 font-medium">Vehículo / chofer</th>
                <th className="px-4 py-3 font-medium">Destino</th>
                <th className="px-4 py-3 font-medium">Remito</th>
                <th className="px-4 py-3 font-medium">Field ticket</th>
                <th className="px-4 py-3 font-medium">Creado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
              {trips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center">
                    <p className="text-zinc-500">
                      Todavía no hay viajes. Empezá por el modo barrera: evaluá
                      un despacho y registrá el viaje.
                    </p>
                    <Link
                      href={`/empresas/${company.slug}/barrera`}
                      className="mt-3 inline-block rounded-md border border-orange-500/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 dark:text-orange-400"
                    >
                      Abrir modo barrera
                    </Link>
                  </td>
                </tr>
              ) : (
                trips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-black/[.02] dark:hover:bg-white/[.03]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/empresas/${company.slug}/viajes/${trip.id}`}
                        className="font-mono font-medium underline-offset-4 hover:underline"
                      >
                        {trip.code}
                      </Link>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {trip.service_type ?? "Sin servicio"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${TRIP_STATUS_STYLE[trip.status]}`}
                      >
                        {TRIP_STATUS_LABELS[trip.status]}
                      </span>
                      {trip.check_overridden && (
                        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-amber-600 dark:text-amber-400">
                          override
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {trip.operator_name ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-mono">{trip.vehicle_plate ?? "—"}</p>
                      <p className="text-zinc-500">{trip.driver_name ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {trip.destination_name ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {trip.remito_code ? (
                        <span className="font-mono">{trip.remito_code}</span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {trip.ticket_code ? (
                        <>
                          <p className="font-mono">{trip.ticket_code}</p>
                          <p className="text-zinc-500">
                            {trip.ticket_status
                              ? FIELD_TICKET_STATUS_LABELS[trip.ticket_status]
                              : ""}
                          </p>
                        </>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-500">
                      {formatDateTime(trip.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function SummaryCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "ok" | "warn" | "bad" | "info";
}) {
  const toneClass =
    tone === "ok"
      ? "text-emerald-700 dark:text-emerald-300"
      : tone === "warn"
        ? "text-amber-700 dark:text-amber-300"
        : tone === "bad"
          ? "text-red-700 dark:text-red-300"
          : tone === "info"
            ? "text-sky-700 dark:text-sky-300"
            : "text-foreground";

  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}

export default async function TripsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<TripsSkeleton />}>
      <TripsContent params={params} />
    </Suspense>
  );
}
