import Link from "next/link";
import TerritoryViewer from "@/components/map/territory-viewer";

export default function TerritoryPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-4 py-5">
      <h1 className="text-2xl font-semibold tracking-tight">Mapa territorial de Neuquén</h1>
      <Link className="w-fit text-sm font-medium underline underline-offset-4" href="/plantas/supply-petrolero">
        Planta 3D de Supply Petrolero en el lote industrial 12 del PIC
      </Link>
      <div className="h-[77vh] min-h-[440px]"><TerritoryViewer /></div>
    </main>
  );
}
