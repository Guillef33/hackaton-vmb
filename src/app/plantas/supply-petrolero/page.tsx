import type { Metadata } from "next";
import Link from "next/link";
import PlantViewer from "@/components/plant/plant-viewer";

export const metadata: Metadata = { title: "Planta 3D en el PIC · Supply Petrolero" };

export default function PlantPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-4 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Centro de suministros en el Parque Industrial Capital</h1>
        <div className="flex gap-4">
          <Link className="text-sm font-medium underline underline-offset-4" href="/centro">
            Ver la operación del centro
          </Link>
          <Link className="text-sm font-medium underline underline-offset-4" href="/mapa/territorio">
            Volver al mapa territorial
          </Link>
        </div>
      </div>
      <p className="max-w-4xl text-sm opacity-80">
        Modelo 3D de la planta de Supply Petrolero (Mosconi 3286) implantado en el lote industrial 12 del sector 1 del PIC
        (referencia CAD 2F05, 10.000 m²). La nave de 36 × 51,2 m mira al sur, donde están la playa de expedición y el ingreso. Las alturas son
        relativas y la implantación es una hipótesis de la demo.
      </p>
      <div className="h-[75vh] min-h-[440px]"><PlantViewer /></div>
    </main>
  );
}
