import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { isPlatformAdmin } from "@/lib/admin";
import { listCompanies, type Company } from "@/lib/companies";
import CompanyCreateForm from "@/components/companies/company-create-form";

export const metadata: Metadata = {
  title: "TrazaX · Plataforma logística",
  description:
    "Gemelo digital para centros de distribución Oil & Gas: trazabilidad, visualización y monitoreo de producto de punta a punta.",
};

const MODE_LABEL: Record<Company["distribution_mode"], string> = {
  own: "Flota propia",
  external: "Externo",
  hybrid: "Mixto",
};

function CompaniesSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-64 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]"
        />
      ))}
    </div>
  );
}

async function CompaniesContent() {
  const companies = await listCompanies();

  const totals = companies.reduce(
    (acc, company) => ({
      items: acc.items + company.items,
      vehicles: acc.vehicles + company.vehicles,
      low: acc.low + company.low,
      out: acc.out + company.out,
    }),
    { items: 0, vehicles: 0, low: 0, out: 0 },
  );

  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Empresas" value={companies.length} />
        <Stat label="Productos" value={totals.items} />
        <Stat label="Camiones" value={totals.vehicles} />
        <Stat label="Alertas de stock" value={totals.low + totals.out} tone="warn" />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {companies.map((company) => (
          <article
            key={company.id}
            className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-black/[.08] bg-white transition-colors hover:border-black/[.2] dark:border-white/[.1] dark:bg-zinc-950 dark:hover:border-white/[.25]"
          >
            <span
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: company.accent_color }}
            />

            <div className="flex flex-col gap-4 p-5 pt-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">
                    {company.name}
                  </h2>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                    {company.industry}
                  </p>
                </div>

                <span className="shrink-0 rounded-md border border-black/[.08] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600 dark:border-white/[.12] dark:text-zinc-300">
                  {MODE_LABEL[company.distribution_mode]}
                </span>
              </div>

              {company.description && (
                <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {company.description}
                </p>
              )}

              <div className="grid grid-cols-3 gap-3 border-y border-black/[.06] py-3 dark:border-white/[.08]">
                <MiniStat label="Sitios" value={company.sites} />
                <MiniStat label="Camiones" value={company.vehicles} />
                <MiniStat label="Ítems" value={company.items} />
              </div>

              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                <span className="rounded-md bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {company.low} bajo mínimo
                </span>
                <span className="rounded-md bg-red-100 px-2 py-1 text-red-800 dark:bg-red-500/15 dark:text-red-300">
                  {company.out} sin stock
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-black/[.06] px-5 py-3 dark:border-white/[.08]">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                {company.distribution_provider ?? "Sin operador"}
              </span>
              <div className="flex gap-3 text-sm font-medium">
                <Link
                  href={`/empresas/${company.slug}/inventario`}
                  className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                >
                  Planta 3D
                </Link>
                <Link
                  href={`/empresas/${company.slug}/mapa`}
                  className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-300"
                >
                  Mapa
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: "default" | "warn";
}) {
  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p
        className={`mt-1 text-3xl font-semibold tracking-tight ${
          tone === "warn" ? "text-orange-600 dark:text-orange-400" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-lg font-semibold tracking-tight">{value}</p>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
    </div>
  );
}

async function HeroActions() {
  await io();
  const { data: session } = await auth.getSession();
  const canCreate = session?.user
    ? await isPlatformAdmin(session.user.id)
    : false;

  return (
    <div className="flex flex-col items-start gap-3">
      <Link
        href="/"
        className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
      >
        ← Volver a la demo del centro de distribución
      </Link>
      <CompanyCreateForm
        authenticated={Boolean(session?.user)}
        canCreate={canCreate}
      />
      {canCreate && (
        <Link
          href="/admin"
          className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
        >
          Panel de administración →
        </Link>
      )}
    </div>
  );
}

export default function LogisticaPage() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="industrial-grid border-b border-black/[.08] dark:border-white/[.1]">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-16 lg:py-24">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="flex max-w-3xl flex-col gap-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
                TrazaX · Gemelo digital de tu operación
              </p>
              <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
                Tu operación entera, en un{" "}
                <span className="text-orange-600 dark:text-orange-400">
                  gemelo digital
                </span>
                . Cada producto, trazado de punta a punta.
              </h1>
              <p className="max-w-2xl text-pretty text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                TrazaX crea un gemelo digital de cada planta y centro de
                distribución. Sobre él ves el stock en tiempo real, quién lo
                mueve y en qué estado: trazabilidad, visualización y monitoreo
                de producto, de la orden al camión.
              </p>
              <p className="max-w-2xl text-pretty text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Se acabó el stock fantasma, el pedido cargado dos veces y el
                camión que sale incompleto. Cada reserva se marca en su rack,
                cada traspaso queda firmado con geocerca y cada activo tiene un
                responsable. Lo físico y lo registrado dejan de contradecirse.
              </p>
            </div>

            <Suspense
              fallback={
                <div className="h-24 w-full max-w-xs animate-pulse rounded-xl border border-black/[.1] bg-black/[.03] dark:border-white/[.12] dark:bg-white/[.04]" />
              }
            >
              <HeroActions />
            </Suspense>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-6 py-12">
        <Suspense fallback={<CompaniesSkeleton />}>
          <CompaniesContent />
        </Suspense>
      </section>
    </main>
  );
}
