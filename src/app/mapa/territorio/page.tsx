import TerritoryViewer from "@/components/map/territory-viewer";

export default function TerritoryPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-4 py-5">
      <h1 className="text-2xl font-semibold tracking-tight">Mapa territorial de Neuquén</h1>
      <a className="w-fit text-sm font-medium underline underline-offset-4" href="/plantas/supply-petrolero/index.html">
        Planta propuesta de Supply Petrolero · Ver lote y planos
      </a>
      <div className="h-[77vh] min-h-[440px]"><TerritoryViewer /></div>
    </main>
  );
}
