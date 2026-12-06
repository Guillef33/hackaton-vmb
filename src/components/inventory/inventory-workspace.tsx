"use client";

import { useMemo, useState } from "react";
import IndustrialScene from "./industrial-scene";
import FloorPlan from "./floor-plan";
import InventoryPanel from "./inventory-panel";
import type {
  InventoryItem,
  InventoryLocation,
  InventoryStatus,
} from "@/lib/inventory";

const MAIN_SECTORS = [
  { code: "REP-01", key: "repuestos", label: "Repuestos" },
  { code: "INS-01", key: "insumos", label: "Insumos" },
  { code: "HER-01", key: "herramientas", label: "Herramientas" },
  { code: "MAQ-01", key: "maquinaria", label: "Maquinaria" },
  { code: "REC-01", key: "recepcion", label: "Recepción" },
  { code: "DES-01", key: "despacho", label: "Despacho" },
  { code: "EQU-01", key: "equipos", label: "Equipos" },
];

function worstStatus(items: InventoryItem[]): InventoryStatus {
  if (items.some((item) => item.status === "out")) return "out";
  if (items.some((item) => item.status === "low")) return "low";
  return "ok";
}

export default function InventoryWorkspace({
  items,
  locations,
  planImageUrl,
}: {
  items: InventoryItem[];
  locations: InventoryLocation[];
  planImageUrl?: string | null;
}) {
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [view, setView] = useState<"3d" | "plan">("3d");
  const [focusRequest, setFocusRequest] = useState<{
    code: string;
    nonce: number;
  } | null>(null);

  const sectors = useMemo(
    () =>
      MAIN_SECTORS.map((sector) => ({
        code: sector.code,
        name: sector.label,
        status: worstStatus(
          items.filter((item) => item.sector === sector.key),
        ),
      })),
    [items],
  );

  const selectedLocation =
    locations.find((location) => location.code === selectedCode) ?? null;

  const selectedSectorCode = selectedLocation
    ? (MAIN_SECTORS.find((sector) => sector.key === selectedLocation.sector)
        ?.code ?? null)
    : null;

  const panelItems = useMemo(() => {
    if (!selectedLocation) return [];

    const exact = items.filter(
      (item) => item.location_code === selectedLocation.code,
    );

    if (exact.length > 0) return exact;

    return items.filter((item) => item.sector === selectedLocation.sector);
  }, [items, selectedLocation]);

  function focus(code: string) {
    setFocusRequest({ code, nonce: Date.now() });
  }

  function select(code: string | null) {
    setSelectedCode(code);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              select(null);
              focus("overview");
            }}
            className="rounded-lg border border-black/[.12] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
          >
            Vista general
          </button>

          {MAIN_SECTORS.map((sector) => {
            const location = locations.find(
              (entry) => entry.code === sector.code,
            );
            const active = selectedLocation?.sector === sector.key;

            return (
              <button
                key={sector.code}
                type="button"
                onClick={() => {
                  select(sector.code);
                  focus(sector.code);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                    : "border-black/[.12] hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
                }`}
                title={location?.name}
              >
                {sector.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-black/[.12] p-0.5 dark:border-white/[.18]">
            <button
              type="button"
              onClick={() => setView("3d")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === "3d"
                  ? "bg-foreground text-background"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Vista 3D
            </button>
            <button
              type="button"
              onClick={() => setView("plan")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === "plan"
                  ? "bg-foreground text-background"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Plano 2D
            </button>
          </div>

          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {view === "3d" ? "Three.js · WebGL" : "Plano tipo CAD"}
          </span>
        </div>

        {view === "3d" ? (
          <IndustrialScene
            sectors={sectors}
            onSelect={select}
            focusRequest={focusRequest}
          />
        ) : (
          <FloorPlan
            sectors={sectors}
            selectedCode={selectedSectorCode}
            onSelect={(code) => select(code)}
            backgroundUrl={planImageUrl}
          />
        )}

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {view === "3d"
            ? "Arrastrá para rotar · rueda para zoom · clic en un objeto para ver su inventario."
            : "Clic en un sector para ver su inventario. El plano es una vista 2D de referencia."}{" "}
          Los puntos de color indican el peor estado del sector.
        </p>
      </div>

      <InventoryPanel
        location={selectedLocation}
        items={panelItems}
        onClose={() => select(null)}
        onFocus={(code) => {
          setView("3d");
          focus(code);
        }}
      />
    </div>
  );
}
