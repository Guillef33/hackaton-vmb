"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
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

function FitBounds({
  sites,
  vehicles,
}: {
  sites: MapSite[];
  vehicles: MapVehicle[];
}) {
  const map = useMap();
  const didFit = useRef(false);

  useEffect(() => {
    if (didFit.current) return;

    const points: Array<[number, number]> = [
      ...sites.map((site) => [site.lat, site.lng] as [number, number]),
      ...vehicles
        .filter(
          (vehicle): vehicle is MapVehicle & { lat: number; lng: number } =>
            vehicle.lat !== null && vehicle.lng !== null,
        )
        .map((vehicle) => [vehicle.lat, vehicle.lng] as [number, number]),
    ];

    if (points.length === 0) return;

    map.fitBounds(L.latLngBounds(points), {
      padding: [40, 40],
      maxZoom: 11,
    });
    didFit.current = true;
  }, [map, sites, vehicles]);

  return null;
}

export default function FleetMap({
  sites,
  vehicles,
  editing,
  onSelect,
  onMoveSite,
  onMoveVehicle,
}: {
  sites: MapSite[];
  vehicles: MapVehicle[];
  editing: boolean;
  onSelect: (value: { type: "site" | "vehicle"; id: string }) => void;
  onMoveSite: (id: string, lat: number, lng: number) => void;
  onMoveVehicle: (id: string, lat: number, lng: number) => void;
}) {
  const center: [number, number] =
    sites.length > 0 ? [sites[0].lat, sites[0].lng] : [-38.5, -69.0];

  return (
    <div className="h-full w-full overflow-hidden rounded-xl border border-black/[.08] dark:border-white/[.12]">
      <MapContainer
        center={center}
        zoom={8}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitBounds sites={sites} vehicles={vehicles} />

        {sites.map((site) => (
          <Marker
            key={site.id}
            position={[site.lat, site.lng]}
            icon={siteIcon(site.kind)}
            draggable={editing}
            eventHandlers={{
              click: () => onSelect({ type: "site", id: site.id }),
              dragend: (event) => {
                const position = event.target.getLatLng();
                onMoveSite(site.id, position.lat, position.lng);
              },
            }}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{site.name}</p>
                <p className="capitalize">{site.kind}</p>
                <p>{site.vehicle_count} camiones asignados</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {vehicles.map((vehicle) => {
          if (vehicle.lat === null || vehicle.lng === null) return null;

          return (
            <Marker
              key={vehicle.id}
              position={[vehicle.lat, vehicle.lng]}
              icon={vehicleIcon(vehicle.status)}
              draggable={editing}
              eventHandlers={{
                click: () => onSelect({ type: "vehicle", id: vehicle.id }),
                dragend: (event) => {
                  const position = event.target.getLatLng();
                  onMoveVehicle(vehicle.id, position.lat, position.lng);
                },
              }}
            >
              <Popup>
                <div className="text-sm">
                  <p className="font-semibold">{vehicle.plate}</p>
                  <p>{vehicle.status}</p>
                  <p>{vehicle.capacity_tons} t</p>
                  {vehicle.site_name && <p>Cerca de: {vehicle.site_name}</p>}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
