import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { listTripOptions } from "@/lib/logistics";
import CompanyHeader from "@/components/companies/company-header";
import BarrierScreen from "@/components/trips/barrier-screen";

function BarrierSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="h-32 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-96 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function BarrierContent({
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
    redirect(`/login?next=/empresas/${slug}/barrera`);
  }

  const role = await getMembership(company.id, session.user.id);
  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso al modo barrera de {company.name}.
          </p>
        </div>
      </>
    );
  }

  const { vehicles, sites } = await listTripOptions(company.id);

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Link
              href={`/empresas/${company.slug}/viajes`}
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 underline-offset-4 hover:underline"
            >
              ← Viajes
            </Link>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
              Modo barrera
            </p>
            <h2 className="text-3xl font-semibold tracking-tight">
              ¿Entra o no entra?
            </h2>
            <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
              Una sola decisión, en segundos. Si falta un documento obligatorio,
              el camión no sale. Si hay una excepción, queda registrada con
              nombre, motivo y hora.
            </p>
          </div>
        </div>

        <BarrierScreen
          slug={company.slug}
          companyId={company.id}
          vehicles={vehicles}
          sites={sites}
          editable={role !== "viewer"}
        />
      </div>
    </>
  );
}

export default async function BarrierPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<BarrierSkeleton />}>
      <BarrierContent params={params} />
    </Suspense>
  );
}
