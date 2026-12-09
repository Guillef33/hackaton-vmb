import type { Metadata } from "next";
import Link from "next/link";
import PitchFinal from "@/components/pitch/pitch-final";

export const metadata: Metadata = {
  title: "Pitch 3 · TrazaX",
  description: "Pitch final de TrazaX con demo: problema, plataforma, prototipo, video, inversión, equipo y cierre.",
};

export default function Pitch3Page() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Presentación · Pitch final con demo
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">TrazaX · Inteligencia en cada movimiento</h1>
        </div>
        <div className="flex gap-4 text-sm font-medium">
          <Link href="/pitch" className="underline underline-offset-4">Pitch comercial</Link>
          <Link href="/pitch2" className="underline underline-offset-4">Pitch 2</Link>
        </div>
      </div>
      <PitchFinal />
    </main>
  );
}
