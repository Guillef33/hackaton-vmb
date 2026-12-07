import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { listInventoryItems, listInventoryLocations } from "@/lib/inventory";
import { listCompanyVehicles } from "@/lib/map";
import { getMembership } from "@/lib/members";
import { listCustodyTransfers } from "@/lib/custody";
import CompanyHeader from "@/components/companies/company-header";
import CustodyList from "@/components/custody/custody-list";

function CustodySkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-72 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function CustodyContent({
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
    redirect(`/login?next=/empresas/${slug}/custodia`);
  }

  const role = await getMembership(company.id, session.user.id);

  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso a la cadena de custodia de {company.name}.
          </p>
        </div>
      </>
    );
  }

  const [items, locations, vehicles, transfers] = await Promise.all([
    listInventoryItems(company.id),
    listInventoryLocations(company.id),
    listCompanyVehicles(company.id),
    listCustodyTransfers(company.id),
  ]);

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Cadena de custodia
          </p>
          <h2 className="text-3xl font-semibold tracking-tight">
            Quién responde por cada bulto
          </h2>
          <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
            Cada traspaso exige escaneo del código, foto, firma y ubicación
            dentro de la geocerca del sitio. El registro es append-only y queda
            encadenado por hash para sostener un reclamo.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={`/empresas/${company.slug}/inventario/control`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              ← Control de stock
            </Link>
            <Link
              href={`/empresas/${company.slug}/mapa`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              Ver flota
            </Link>
          </div>
        </div>

        <CustodyList
          slug={company.slug}
          companyId={company.id}
          locations={locations}
          items={items}
          vehicles={vehicles.map((vehicle) => ({
            id: vehicle.id,
            plate: vehicle.plate,
          }))}
          transfers={transfers}
          editable={role !== "viewer"}
        />
      </div>
    </>
  );
}

export default async function CustodyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<CustodySkeleton />}>
      <CustodyContent params={params} />
    </Suspense>
  );
}
