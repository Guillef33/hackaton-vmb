"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type PlantSceneType from "./plant-scene";

const PlantScene = dynamic(() => import("./plant-scene"), {
  ssr: false,
  loading: () => <p className="p-4 text-sm">Cargando visor 3D…</p>,
});

export default function PlantViewer(props: ComponentProps<typeof PlantSceneType>) {
  return <PlantScene {...props} />;
}
