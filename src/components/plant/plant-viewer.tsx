"use client";

import dynamic from "next/dynamic";

const PlantScene = dynamic(() => import("./plant-scene"), {
  ssr: false,
  loading: () => <p className="p-4 text-sm">Cargando visor 3D…</p>,
});

export default function PlantViewer() {
  return <PlantScene />;
}
