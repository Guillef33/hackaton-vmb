"use client";

import dynamic from "next/dynamic";

const FleetMap = dynamic(() => import("./fleet-map"), {
  ssr: false,
  loading: () => <p className="p-4 text-sm">Cargando mapa territorial…</p>,
});

export default function TerritoryViewer() {
  return <FleetMap territorial sites={[]} vehicles={[]} editing={false} />;
}
