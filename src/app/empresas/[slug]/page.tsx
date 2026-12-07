import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompanyBySlug, getCompanyStats, listCompanyLocations } from "@/lib/companies";
import { listRecentMovements, type InventoryStatus } from "@/lib/inventory";
import CompanyHeader from "@/components/companies/company-header";
import CompanySettingsForm from "@/components/companies/company-settings-form";
import MembersPanel from "@/components/companies/members-panel";
import { cssUrl } from "@/lib/validation";

const statusLabel: Record<InventoryStatus, string> = {
  ok: "Normal",
  low: "Bajo mínimo",
  out: "Sin stock",
};

const statusClass: Record<InventoryStatus, string> = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  low: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  out: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

function OverviewSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]"
          />
        ))}
      </div>
    </div>
  );
}

async function CompanyOverviewContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const [stats, locations, movements] = await Promise.all([
    getCompanyStats(company.id),
    listCompanyLocations(company.id),
    listRecentMovements(company.id, 8),
  ]);

  // Only http(s) URLs are rendered, and the value is escaped before it is
  // interpolated into the CSS declaration.
  const planBackground = cssUrl(company.plan_image_url);

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Sitios" value={stats.sites} />
          <Stat label="Camiones" value={stats.vehicles} />
          <Stat label="Ubicaciones" value={stats.locations} />
          <Stat label="Productos" value={stats.items} />
          <Stat label="Unidades" value={stats.units.toLocaleString("es-AR")} />
          <Stat
            label="Alertas"
            value={stats.low + stats.out}
            tone="warn"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-black/[.08] bg-white p-6 dark:border-white/[.1] dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight">
                Distribución y planta
              </h2>
              <Link
                href={`/empresas/${company.slug}/mapa`}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
              >
                Editar mapa →
              </Link>
            </div>
            <div className="mt-4">
              <CompanySettingsForm company={company} />
            </div>
          </section>

          <section className="flex flex-col rounded-xl border border-black/[.08] bg-white p-6 dark:border-white/[.1] dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight">
                Plano de planta
              </h2>
              <Link
                href={`/empresas/${company.slug}/inventario`}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
              >
                Abrir planta →
              </Link>
            </div>

            <div
              className="mt-4 flex min-h-[220px] flex-1 items-center justify-center rounded-lg border border-dashed border-black/[.12] bg-black/[.02] bg-contain bg-center bg-no-repeat dark:border-white/[.15] dark:bg-white/[.03]"
              style={planBackground ? { backgroundImage: planBackground } : undefined}
            >
              {!planBackground && (
                <p className="max-w-xs px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  Cargá una URL de plano CAD/PNG/SVG en la configuración para
                  usarlo como referencia.
                </p>
              )}
            </div>

            <Link
              href={`/empresas/${company.slug}/mapa`}
              className="mt-4 inline-flex h-9 items-center justify-center rounded-md border border-black/[.12] px-4 text-sm font-medium transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
            >
              Ver sitios y camiones en el mapa
            </Link>
          </section>
        </div>

        <section className="rounded-xl border border-black/[.08] bg-white p-6 dark:border-white/[.1] dark:bg-zinc-950">
          <h2 className="text-lg font-semibold tracking-tight">
            Equipo con acceso
          </h2>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
            Roles por empresa. El creador queda como owner.
          </p>
          <MembersPanel companyId={company.id} />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold tracking-tight">
            Ubicaciones de la planta
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {locations.map((location) => (
              <div
                key={location.code}
                className="rounded-lg border border-black/[.08] p-4 dark:border-white/[.1]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                      {location.code} · {location.sector}
                    </p>
                    <p className="mt-1 text-sm font-medium">{location.name}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusClass[location.status]}`}
                  >
                    {statusLabel[location.status]}
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                  {location.item_count}{" "}
                  {location.item_count === 1 ? "ítem" : "ítems"} · {location.units}{" "}
                  {location.units === 1 ? "unidad" : "unidades"}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold tracking-tight">
            Últimos movimientos
          </h2>
          <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Producto</th>
                  <th className="px-4 py-3 text-right font-medium">Cantidad</th>
                  <th className="px-4 py-3 font-medium">Motivo</th>
                  <th className="px-4 py-3 font-medium">Usuario</th>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-zinc-500">
                      Sin movimientos todavía.
                    </td>
                  </tr>
                ) : (
                  movements.map((movement) => (
                    <tr key={movement.id}>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            movement.movement_type === "in"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300"
                          }`}
                        >
                          {movement.movement_type === "in" ? "Entrada" : "Salida"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{movement.name}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {movement.sku}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {movement.movement_type === "in" ? "+" : "−"}
                        {movement.qty}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        {movement.reason ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        {movement.created_by ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        {dateFormat.format(new Date(movement.created_at))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number | string;
  tone?: "default" | "warn";
}) {
  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p
        className={`mt-1 text-2xl font-semibold tracking-tight ${
          tone === "warn" ? "text-orange-600 dark:text-orange-400" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export default function CompanyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<OverviewSkeleton />}>
        <CompanyOverviewContent params={params} />
      </Suspense>
    </main>
  );
}
