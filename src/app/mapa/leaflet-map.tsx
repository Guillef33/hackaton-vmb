"use client";

import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import type { VehicleLocation } from "@/lib/fleet";

const statusColor: Record<VehicleLocation["status"], string> = {
  available: "#10b981",
  on_route: "#3b82f6",
  maintenance: "#f59e0b",
};

const statusLabel: Record<VehicleLocation["status"], string> = {
  available: "Disponible",
  on_route: "En ruta",
  maintenance: "Mantenimiento",
};

function vehicleIcon(status: VehicleLocation["status"]) {
  const color = statusColor[status];

  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:${color};border:2px solid white;box-shadow:0 0 0 2px ${color}55"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
  });
}

export default function LeafletMap({
  vehicles,
}: {
  vehicles: VehicleLocation[];
}) {
  const located = vehicles.filter(
    (v): v is VehicleLocation & { lat: number; lng: number } =>
      v.lat !== null && v.lng !== null,
  );

  const center: [number, number] =
    located.length > 0
      ? [located[0].lat, located[0].lng]
      : [-38.5, -69.0];

  return (
    <div className="h-[480px] overflow-hidden rounded-2xl border border-black/[.08] dark:border-white/[.145]">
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

        {located.map((vehicle) => (
          <Marker
            key={vehicle.id}
            position={[vehicle.lat, vehicle.lng]}
            icon={vehicleIcon(vehicle.status)}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{vehicle.plate}</p>
                <p>{statusLabel[vehicle.status]}</p>
                <p>{vehicle.capacity_tons} t</p>
                {vehicle.site_name && <p>Cerca de: {vehicle.site_name}</p>}
                {vehicle.last_seen_at && (
                  <p className="text-xs text-zinc-500">
                    Última señal:{" "}
                    {new Date(vehicle.last_seen_at).toLocaleString("es-AR")}
                  </p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
