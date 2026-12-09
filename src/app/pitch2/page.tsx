import type { Metadata } from "next";
import Link from "next/link";
import PitchBeta from "@/components/pitch/pitch-beta";

export const metadata: Metadata = {
  title: "Pitch 2 · TrazaX",
  description: "Presentación de TrazaX: problema, plataforma, gobernanza de datos, demo, equipo e inversión.",
};

export default function Pitch2Page() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Presentación · Pitch 2
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">TrazaX · Una plataforma. Toda la operación.</h1>
        </div>
        <Link href="/pitch" className="text-sm font-medium underline underline-offset-4">
          Ver el pitch comercial
        </Link>
      </div>
      <PitchBeta />
    </main>
  );
}
