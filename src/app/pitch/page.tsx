import type { Metadata } from "next";
import PitchDeck from "@/components/pitch/pitch-deck";

export const metadata: Metadata = {
  title: "Pitch comercial · TrazaX",
  description: "Presentación comercial de TrazaX: problema, solución, demo, confianza, negocio e inversión.",
};

export default function PitchPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
        Presentación · Pitch comercial
      </p>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">TrazaX · Inteligencia en cada movimiento</h1>
      <PitchDeck />
    </main>
  );
}
