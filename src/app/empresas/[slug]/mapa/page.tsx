import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCompanyBySlug } from "@/lib/companies";
import { getCompanyMapData } from "@/lib/map";
import CompanyHeader from "@/components/companies/company-header";
import MapWorkspace from "@/components/map/map-workspace";
import AutoRefresh from "@/components/auto-refresh";

function MapSkeleton() {
  return (
    <div className="grid gap-4 px-4 py-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="h-[540px] animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-[540px] animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function CompanyMapContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { sites, vehicles } = await getCompanyMapData(company.id);

  return (
    <>
      <CompanyHeader company={company} />
      <AutoRefresh seconds={20} />
      <div className="mx-auto w-full max-w-[1600px] px-4 py-4">
        <MapWorkspace
          companyId={company.id}
          companyName={company.name}
          sites={sites}
          vehicles={vehicles}
        />
      </div>
    </>
  );
}

export default function CompanyMapPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<MapSkeleton />}>
        <CompanyMapContent params={params} />
      </Suspense>
    </main>
  );
}
