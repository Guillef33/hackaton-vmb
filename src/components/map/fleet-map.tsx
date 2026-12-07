"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import TerritoryToolbar from "./territory-toolbar";
import { addTerritoryLayer, views, type LayerId, type LoadState, type ViewId } from "./territorial-layers";
import "./territory.css";
import type { MapSite, MapVehicle } from "@/lib/map";

const KIND_COLOR: Record<MapSite["kind"], string> = {
  base: "#3b82f6",
  yacimiento: "#22c55e",
  planta: "#a855f7",
  deposito: "#eab308",
};

const KIND_ICON: Record<MapSite["kind"], string> = {
  base: "B",
  yacimiento: "Y",
  planta: "P",
  deposito: "D",
};

const STATUS_COLOR: Record<MapVehicle["status"], string> = {
  available: "#22c55e",
  on_route: "#f97316",
  maintenance: "#eab308",
};

function siteIcon(kind: MapSite["kind"]) {
  const color = KIND_COLOR[kind];
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:5px;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);font:700 10px monospace;color:#0b0b0c">${KIND_ICON[kind]}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function vehicleIcon(status: MapVehicle["status"]) {
  const color = STATUS_COLOR[status];
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:#111827;border:2px solid ${color};box-shadow:0 1px 6px rgba(0,0,0,.5);font:700 9px monospace;color:${color}">T</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

export default function FleetMap({
  sites,
  vehicles,
  editing,
  trail,
  territorial = false,
  onSelect,
  onMoveSite,
  onMoveVehicle,
}: {
  sites: MapSite[];
  vehicles: MapVehicle[];
  editing: boolean;
  trail?: Array<[number, number]>;
  territorial?: boolean;
  onSelect?: (value: { type: "site" | "vehicle"; id: string }) => void;
  onMoveSite?: (id: string, lat: number, lng: number) => void;
  onMoveVehicle?: (id: string, lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const didFitRef = useRef(false);
  const [view, setView] = useState<ViewId>(territorial ? "region" : "operacion");
  const [enabled, setEnabled] = useState<LayerId[]>(views[view].layers);
  const [states, setStates] = useState<Partial<Record<LayerId, LoadState>>>({});
  const overlays = useRef(new Map<LayerId, () => void>());
  const handlersRef = useRef({ onSelect, onMoveSite, onMoveVehicle });

  useEffect(() => {
    handlersRef.current = { onSelect, onMoveSite, onMoveVehicle };
  }, [onSelect, onMoveSite, onMoveVehicle]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const center: [number, number] =
      sites.length > 0 ? [sites[0].lat, sites[0].lng] : [-38.5, -69.0];

    const map = L.map(container, {
      center,
      zoom: 8,
      preferCanvas: true,
      scrollWheelZoom: true,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    const trailPane = map.createPane("fleet-trails");
    trailPane.style.zIndex = "410";
    trailPane.style.pointerEvents = "none";

    if (territorial && views.region.bounds) {
      map.fitBounds(views.region.bounds, { padding: [20, 20] });
    }
    const activeOverlays = overlays.current;
    L.control.scale({ imperial: false }).addTo(map);
    mapRef.current = map;
    layerRef.current = layer;
    didFitRef.current = false;

    // Leaflet necesita recalcular el tamaño cuando el contenedor ya está pintado.
    const timer = window.setTimeout(() => map.invalidateSize(), 100);

    return () => {
      window.clearTimeout(timer);
      for (const dispose of activeOverlays.values()) dispose();
      activeOverlays.clear();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // El mapa se crea una sola vez; los marcadores se actualizan en el otro efecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    for (const site of sites) {
      const marker = L.marker([site.lat, site.lng], {
        icon: siteIcon(site.kind),
        draggable: editing,
      });

      marker.on("click", () =>
        handlersRef.current.onSelect?.({ type: "site", id: site.id }),
      );
      marker.on("dragend", () => {
        const position = marker.getLatLng();
        handlersRef.current.onMoveSite?.(site.id, position.lat, position.lng);
      });

      marker.bindPopup(
        `<div style="font-size:12px"><strong>${site.name}</strong><br/>${site.kind}<br/>${site.vehicle_count} camiones</div>`,
      );

      marker.addTo(layer);
    }

    for (const vehicle of vehicles) {
      if (vehicle.lat === null || vehicle.lng === null) continue;

      const marker = L.marker([vehicle.lat, vehicle.lng], {
        icon: vehicleIcon(vehicle.status),
        draggable: editing,
      });

      marker.on("click", () =>
        handlersRef.current.onSelect?.({ type: "vehicle", id: vehicle.id }),
      );
      marker.on("dragend", () => {
        const position = marker.getLatLng();
        handlersRef.current.onMoveVehicle?.(vehicle.id, position.lat, position.lng);
      });

      marker.bindPopup(
        `<div style="font-size:12px"><strong>${vehicle.plate}</strong><br/>${vehicle.status}<br/>${vehicle.capacity_tons} t${
          vehicle.site_name ? `<br/>Cerca de: ${vehicle.site_name}` : ""
        }</div>`,
      );

      marker.addTo(layer);
    }

    if (trail && trail.length > 1) {
      L.polyline(trail, {
        pane: "fleet-trails",
        interactive: false,
        color: "#f97316",
        weight: 4,
        opacity: 0.8,
        dashArray: "8 8",
      }).addTo(layer);
    }

    if (!didFitRef.current) {
      const points: Array<[number, number]> = [
        ...sites.map((site) => [site.lat, site.lng] as [number, number]),
        ...vehicles
          .filter(
            (vehicle): vehicle is MapVehicle & { lat: number; lng: number } =>
              vehicle.lat !== null && vehicle.lng !== null,
          )
          .map((vehicle) => [vehicle.lat, vehicle.lng] as [number, number]),
      ];

      if (points.length > 0) {
        map.fitBounds(L.latLngBounds(points), {
          padding: [40, 40],
          maxZoom: 11,
        });
        didFitRef.current = true;
      }
    }
  }, [sites, vehicles, editing, trail]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [id, dispose] of overlays.current) {
      if (!enabled.includes(id)) {
        dispose();
        overlays.current.delete(id);
      }
    }
    for (const id of enabled) {
      if (overlays.current.has(id)) continue;
      const dispose = addTerritoryLayer(map, id, (state) => {
        setStates((previous) => ({ ...previous, [id]: state }));
      });
      overlays.current.set(id, dispose);
    }
  }, [enabled]);

  function chooseView(id: ViewId) {
    const map = mapRef.current;
    if (!map) return;
    setView(id);
    setEnabled(views[id].layers);
    const bounds = views[id].bounds;
    if (bounds) {
      map.fitBounds(bounds, { padding: [18, 18] });
    } else {
      const points: L.LatLngTuple[] = sites.map((site) => [site.lat, site.lng]);
      for (const vehicle of vehicles) {
        if (vehicle.lat !== null && vehicle.lng !== null) points.push([vehicle.lat, vehicle.lng]);
      }
      if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 11 });
      else map.setView([-38.5, -69], 8);
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-black/[.08] dark:border-white/[.12]">
      <TerritoryToolbar current={view} enabled={enabled} states={states} company={!territorial}
        onView={chooseView} onToggle={(id) => setEnabled((ids) =>
          ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id])} />
      <div ref={containerRef} aria-label="Mapa interactivo" className="relative isolate min-h-0 w-full flex-1" />
    </div>
  );
}
