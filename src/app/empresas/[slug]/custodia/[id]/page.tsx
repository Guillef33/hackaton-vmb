import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { getCustodyTransfer } from "@/lib/custody";
import { isUuid } from "@/lib/validation";
import CompanyHeader from "@/components/companies/company-header";
import CustodyDetail from "@/components/custody/custody-detail";

function DetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-64 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function CustodyDetailContent({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  await io();
  const { slug, id } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  if (!isUuid(id)) notFound();

  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect(`/login?next=/empresas/${slug}/custodia/${id}`);
  }

  const role = await getMembership(company.id, session.user.id);

  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso a esta transferencia.
          </p>
        </div>
      </>
    );
  }

  const detail = await getCustodyTransfer(company.id, id);

  if (!detail) notFound();

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
                Transferencia
              </p>
              <h2 className="text-3xl font-semibold tracking-tight">
                {detail.transfer.code}
              </h2>
            </div>
            <Link
              href={`/empresas/${company.slug}/custodia`}
              className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            >
              ← Todas las transferencias
            </Link>
          </div>
        </div>

        <CustodyDetail
          detail={detail}
          canOverride={role === "owner" || role === "admin"}
        />
      </div>
    </>
  );
}

export default async function CustodyDetailPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <CustodyDetailContent params={params} />
    </Suspense>
  );
}
