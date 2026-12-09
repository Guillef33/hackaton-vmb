import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DC_COMPANY_SLUG, getDcState } from "@/lib/distribution-center";
import DcConsole from "@/components/dc/dc-console";
import VoicePresentation from "@/components/dc/voice-presentation";

export const metadata: Metadata = {
  title: "TrazaX · Pedidos por voz en vivo",
  description:
    "Pedidos por voz desde el teléfono, stock y confirmación en vivo en la pantalla principal.",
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
      <VoicePresentation />
      <details className="mx-auto w-full max-w-7xl px-6 py-8">
        <summary className="cursor-pointer text-sm font-semibold text-zinc-500">Ver centro de distribución multicanal y planta 3D</summary>
        <Suspense fallback={<PageSkeleton />}>
          <DcContent />
        </Suspense>
      </details>
    </main>
  );
}
