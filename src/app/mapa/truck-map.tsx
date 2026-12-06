"use client";

import dynamic from "next/dynamic";
import type { VehicleLocation } from "@/lib/fleet";

const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[480px] items-center justify-center rounded-2xl border border-black/[.08] bg-black/[.03] text-sm text-zinc-500 dark:border-white/[.145] dark:bg-white/[.04] dark:text-zinc-400">
      Cargando mapa...
    </div>
  ),
});

export default function TruckMap({
  vehicles,
}: {
  vehicles: VehicleLocation[];
}) {
  return <LeafletMap vehicles={vehicles} />;
}
