import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { getComplianceOverview, listDocumentTypes } from "@/lib/compliance";
import { listCompanyVehicles } from "@/lib/map";
import { sql } from "@/lib/db";
import CompanyHeader from "@/components/companies/company-header";
import ComplianceWorkspace from "@/components/compliance/compliance-workspace";

function ComplianceSkeleton() {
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
      <div className="h-[520px] animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function ComplianceContent({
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
    redirect(`/login?next=/empresas/${slug}/cumplimiento`);
  }

  const role = await getMembership(company.id, session.user.id);

  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso al legajo de cumplimiento de {company.name}.
          </p>
        </div>
      </>
    );
  }

  const [overview, documentTypes, vehicles, sites] = await Promise.all([
    getComplianceOverview(company.id),
    listDocumentTypes(),
    listCompanyVehicles(company.id),
    sql<{ id: string; name: string }>(
      "select id, name from sites where company_id = $1 order by name",
      [company.id],
    ).then((result) => result.rows),
  ]);

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Cumplimiento
          </p>
          <h2 className="text-3xl font-semibold tracking-tight">
            Legajo, gate y remito digital
          </h2>
          <p className="max-w-3xl text-zinc-600 dark:text-zinc-400">
            Los requisitos viven en datos versionados por operadora, sitio y
            tipo de carga. El gate bloquea el despacho si falta un documento
            obligatorio y deja registro de cada excepción. El remito se numera
            contra el rango de CAI del tenant.
          </p>
        </div>

        <ComplianceWorkspace
          slug={company.slug}
          companyId={company.id}
          documents={overview.documents}
          documentTypes={documentTypes}
          requirements={overview.requirements}
          caiRanges={overview.caiRanges}
          remitos={overview.remitos}
          checks={overview.checks}
          counts={overview.counts}
          vehicles={vehicles.map((vehicle) => ({
            id: vehicle.id,
            plate: vehicle.plate,
          }))}
          sites={sites}
          editable={role !== "viewer"}
        />
      </div>
    </>
  );
}

export default async function CompliancePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<ComplianceSkeleton />}>
      <ComplianceContent params={params} />
    </Suspense>
  );
}
