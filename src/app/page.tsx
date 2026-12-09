import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DC_COMPANY_SLUG, getDcState } from "@/lib/distribution-center";
import DcConsole from "@/components/dc/dc-console";
import LazyVoicePresentation from "@/components/dc/voice-presentation-lazy";

export const metadata: Metadata = {
  title: "TrazaX · Gemelo digital y trazabilidad",
  description:
    "Centro de distribución potenciado por IA: gemelo digital, trazabilidad y pedidos por voz en vivo.",
};

function PageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-12">
      <div className="h-40 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-96 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
        <div className="h-96 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      </div>
    </div>
  );
}

async function DcContent() {
  const state = await getDcState(DC_COMPANY_SLUG);

  if (!state) notFound();

  return <DcConsole initialState={state} />;
}

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<PageSkeleton />}>
        <DcContent />
      </Suspense>
      <LazyVoicePresentation />
    </main>
  );
}
