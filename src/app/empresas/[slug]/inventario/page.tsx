import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompanyBySlug } from "@/lib/companies";
import { getInventoryData } from "@/lib/inventory";
import CompanyHeader from "@/components/companies/company-header";
import InventoryWorkspace from "@/components/inventory/inventory-workspace";
import InventoryTable from "@/components/inventory/inventory-table";
import ItemCreateForm from "@/components/inventory/item-create-form";
import AutoRefresh from "@/components/auto-refresh";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-10">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]"
          />
        ))}
      </div>
      <div className="h-[560px] animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function CompanyInventoryContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { items, locations, dashboard, movements } = await getInventoryData(
    company.id,
  );

  return (
    <>
      <CompanyHeader company={company} />
      <AutoRefresh seconds={20} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-10">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Gemelo digital
          </p>
          <h2 className="text-3xl font-semibold tracking-tight">
            Planta 3D e inventario
          </h2>
          <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
            Recorré la planta, seleccioná depósitos, estanterías y máquinas, y
            consultá o movés el stock de {company.name}.
          </p>
          <div className="pt-1">
            <Link
              href={`/empresas/${company.slug}/inventario/control`}
              className="inline-flex rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              Control de stock: saldos, conteos y series →
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Productos" value={dashboard.products} />
          <Stat
            label="Unidades en stock"
            value={dashboard.units.toLocaleString("es-AR")}
          />
          <Stat label="Bajo mínimo" value={dashboard.low} tone="warn" />
          <Stat label="Sin stock" value={dashboard.out} tone="danger" />
        </div>

        <InventoryWorkspace
          items={items}
          locations={locations}
          planImageUrl={company.plan_image_url}
        />

        <div className="flex justify-end">
          <ItemCreateForm companyId={company.id} locations={locations} />
        </div>

        <InventoryTable items={items} locations={locations} />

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
  tone?: "default" | "warn" | "danger";
}) {
  const valueClass =
    tone === "danger"
      ? "text-red-600 dark:text-red-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "text-zinc-900 dark:text-zinc-50";

  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${valueClass}`}>
        {value}
      </p>
    </div>
  );
}

export default function CompanyInventoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<DashboardSkeleton />}>
        <CompanyInventoryContent params={params} />
      </Suspense>
    </main>
  );
}
