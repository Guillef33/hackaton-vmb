import Link from "next/link";
import type { Company } from "@/lib/companies";
import CompanyTabs from "./company-tabs";

const MODE_LABEL: Record<Company["distribution_mode"], string> = {
  own: "Distribución propia",
  external: "Distribución externa",
  hybrid: "Distribución mixta",
};

export default function CompanyHeader({
  company,
  children,
}: {
  company: Company;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-black/[.08] bg-[var(--background)] dark:border-white/[.1]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col gap-2">
            <Link
              href="/"
              className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500 transition-colors hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400"
            >
              ← Empresas
            </Link>

            <div className="flex items-center gap-3">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: company.accent_color }}
              />
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {company.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
              <span>{company.industry}</span>
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span>{MODE_LABEL[company.distribution_mode]}</span>
              {company.distribution_provider && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700">/</span>
                  <span>{company.distribution_provider}</span>
                </>
              )}
            </div>
          </div>

          <CompanyTabs slug={company.slug} />
        </div>

        {children}
      </div>
    </div>
  );
}
