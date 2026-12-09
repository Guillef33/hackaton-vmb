import L from "leaflet";
import type { Feature, FeatureCollection, Geometry, Point } from "geojson";
import snapshot from "../../../public/territorio/fuentes.json";

export const catalog = {
  concesiones: { label: "Concesiones", color: "#69529a", source: "IDENEU · Hidrocarburos", depth: 320 },
  fluidos: { label: "Distribución de fluidos", color: "#ba7656", source: "IDENEU · Vaca Muerta", depth: 310 },
  zonas: { label: "Zonificación de Añelo", color: "#397db3", source: "Invertir Añelo · código urbano", depth: 330 },
  pic: { label: "Parcelas del PIC", color: "#207768", source: "PIC · parcelario de proyecto", depth: 340 },
  anelo: { label: "Parcelas de Añelo", color: "#397b94", source: "Invertir Añelo · parcelario", depth: 340 },
  calles: { label: "Calles proyectadas del PIC", color: "#99612a", source: "PIC · trazado de proyecto", depth: 350 },
  planta: { label: "Planta propuesta del PIC", color: "#a74812", source: "Anteproyecto de la demo · QGIS", depth: 355 },
  pozos: { label: "Pozos activos", color: "#9b3e29", source: "IDENEU · estado GIS activo", depth: 360 },
} as const;

export type LayerId = keyof typeof catalog;
export type ViewId = "region" | "pic" | "planta" | "anelo" | "operacion";
export type LoadState = "loading" | "ready" | "error";
export const layerIds = Object.keys(catalog) as LayerId[];
export const counts = snapshot.capas;
export const snapshotDate = snapshot.consultado.split("-").reverse().join("/");
export const views: Record<ViewId, { label: string; layers: LayerId[]; bounds?: L.LatLngBoundsLiteral }> = {
  operacion: { label: "Flota", layers: [] },
  region: { label: "Cuenca", layers: ["concesiones", "pozos"], bounds: [[-39.605, -70.075], [-37.11, -68.07]] },
  pic: { label: "Parque Industrial Capital", layers: ["pic", "calles"], bounds: [[-38.874, -68.231], [-38.825, -68.175]] },
  planta: { label: "Planta PIC", layers: ["pic", "calles", "planta"], bounds: [[-38.84464, -68.19633], [-38.84363, -68.19505]] },
  anelo: { label: "Añelo", layers: ["zonas", "anelo", "pozos"], bounds: [[-38.36, -68.813], [-38.335, -68.761]] },
};

type Props = Record<string, string | number>;
type Collection = FeatureCollection<Geometry, Props>;
const cache = new Map<LayerId, Collection>();
const groupsByMap = new WeakMap<L.Map, Map<LayerId, L.FeatureGroup>>();
const number = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

function popup(id: LayerId, props: Props) {
  const el = document.createElement("section");
  el.className = "territory-popup";
  const title = document.createElement("strong");
  title.textContent = String(props.Nombre);
  el.append(title);
  for (const [key, value] of Object.entries(props)) {
    if (key === "Nombre") continue;
    if (key === "Ficha y planos") continue;
    const row = document.createElement("div");
    row.textContent = key + " · " + (typeof value === "number" ? number.format(value) : value);
    el.append(row);
  }
  const source = document.createElement("small");
  source.textContent = catalog[id].source;
  el.append(source);
  if (id === "planta" || (id === "pic" && props["Referencia CAD"] === "2F05")) {
    const link = document.createElement("a");
    link.href = "/plantas/supply-petrolero/index.html";
    link.textContent = "Abrir planta y planos";
    el.append(link);
  }
  return el;
}

// Grid cells are anchored to the world, so the groups stay stable while panning.
function drawWells(map: L.Map, data: Collection, group: L.LayerGroup, pane: string) {
  group.clearLayers();
  const zoom = map.getZoom();
  const extent = map.getBounds().pad(0.25);
  const bins = new Map<string, { lat: number; lng: number; count: number; first: Feature<Point, Props> }>();
  const dot = (lat: number, lng: number, radius: number) => L.circleMarker([lat, lng], {
    pane, radius, color: "#fff3e9", weight: 1, fillColor: catalog.pozos.color, fillOpacity: 0.93,
  }).addTo(group);
  for (const feature of data.features as Feature<Point, Props>[]) {
    const [lng, lat] = feature.geometry.coordinates;
    if (!extent.contains([lat, lng])) continue;
    if (zoom >= 12) {
      dot(lat, lng, 5).bindPopup(() => popup("pozos", feature.properties), { autoPan: false });
      continue;
    }
    const pt = map.project([lat, lng], zoom);
    const key = Math.floor(pt.x / 40) + "/" + Math.floor(pt.y / 40);
    const bin = bins.get(key) ?? { lat: 0, lng: 0, count: 0, first: feature };
    bin.lat += lat;
    bin.lng += lng;
    bin.count++;
    bins.set(key, bin);
  }
  for (const bin of bins.values()) {
    const center: L.LatLngTuple = [bin.lat / bin.count, bin.lng / bin.count];
    const marker = dot(center[0], center[1], Math.min(16, 4 + Math.log2(bin.count + 1) * 1.5));
    if (bin.count === 1) marker.bindPopup(() => popup("pozos", bin.first.properties), { autoPan: false });
    else marker.bindTooltip(number.format(bin.count) + " pozos · acercar").on("click", () => map.setView(center, zoom + 2));
  }
}

export function addTerritoryLayer(map: L.Map, id: LayerId, report: (state: LoadState) => void) {
  const controller = new AbortController();
  // A single canvas lets Leaflet hit-test parcels through roads and well points.
  const pane = "territory";
  if (!map.getPane(pane)) map.createPane(pane).style.zIndex = "350";
  const group = L.featureGroup().addTo(map);
  const groups = groupsByMap.get(map) ?? new Map<LayerId, L.FeatureGroup>();
  groupsByMap.set(map, groups);
  groups.set(id, group);
  let redraw: (() => void) | undefined;
  async function load() {
    report("loading");
    let data = cache.get(id);
    if (!data) {
      const response = await fetch("/territorio/" + id + ".geojson", { signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      data = (await response.json()) as Collection;
      if (controller.signal.aborted) return;
      cache.set(id, data);
    }
    if (id === "pozos") {
      redraw = () => drawWells(map, data, group, pane);
      redraw();
      map.on("moveend", redraw);
    } else {
      L.geoJSON(data, {
        pane, style: (feature) => {
          const props = feature?.properties;
          const selectedLot = id === "pic" && props?.["Referencia CAD"] === "2F05";
          return { pane, color: selectedLot ? "#af480e" : catalog[id].color, weight: selectedLot ? 3 : 1.4,
            fillOpacity: selectedLot ? 0.42 : 0.13, dashArray: id === "calles" ? "4 3" : undefined };
        },
        onEachFeature: (feature, layer) => layer.bindPopup(() => popup(id, feature.properties)),
      }).addTo(group);
    }
    for (const [, active] of [...groups].sort(([a], [b]) => catalog[a].depth - catalog[b].depth)) {
      active.bringToFront();
    }
    report("ready");
  }
  void load().catch(() => { if (!controller.signal.aborted) report("error"); });
  return () => {
    controller.abort();
    groups.delete(id);
    if (redraw) map.off("moveend", redraw);
    group.remove();
  };
}
