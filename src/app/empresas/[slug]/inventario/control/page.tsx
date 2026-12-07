import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { listInventoryItems, listInventoryLocations } from "@/lib/inventory";
import { getMembership } from "@/lib/members";
import {
  listBalances,
  listCountSessions,
  listLedger,
  listUnits,
} from "@/lib/stock-control";
import CompanyHeader from "@/components/companies/company-header";
import StockControl from "@/components/inventory/stock-control";

function ControlSkeleton() {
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
      <div className="h-[420px] animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function StockControlContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await io();
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect(`/login?next=/empresas/${slug}/inventario/control`);
  }

  const role = await getMembership(company.id, session.user.id);

  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso al control de stock de {company.name}. Pedile a un
            owner o admin que te agregue como miembro.
          </p>
        </div>
      </>
    );
  }

  const [items, locations, balances, ledger, sessions, units] = await Promise.all([
    listInventoryItems(company.id),
    listInventoryLocations(company.id),
    listBalances(company.id),
    listLedger(company.id),
    listCountSessions(company.id),
    listUnits(company.id),
  ]);

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Control de stock
          </p>
          <h2 className="text-3xl font-semibold tracking-tight">
            Saldos, conteos y series
          </h2>
          <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
            El stock vive en un ledger de doble entrada por ubicación y estado:
            disponible, reservado, en tránsito, en custodia o bloqueado. Los
            conteos comparan el físico contra el registrado y dejan la causa de
            cada diferencia.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={`/empresas/${company.slug}/inventario`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              ← Volver a la planta
            </Link>
            <Link
              href={`/empresas/${company.slug}/custodia`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              Cadena de custodia
            </Link>
            <Link
              href={`/empresas/${company.slug}/mapa`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              Ver flota
            </Link>
          </div>
        </div>

        <StockControl
          companyId={company.id}
          locations={locations}
          items={items}
          initialBalances={balances}
          initialLedger={ledger}
          initialSessions={sessions}
          initialUnits={units}
        />
      </div>
    </>
  );
}

export default async function StockControlPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<ControlSkeleton />}>
      <StockControlContent params={params} />
    </Suspense>
  );
}
