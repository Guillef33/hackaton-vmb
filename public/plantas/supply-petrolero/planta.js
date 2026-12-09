const ns = "http://www.w3.org/2000/svg";
function element(tag, attrs, label) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (label) node.textContent = label;
  return node;
}

async function features(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()).features;
}

async function drawPlan() {
  const [[lot], sectors] = await Promise.all([features("lote.geojson"), features("/territorio/planta.geojson")]);
  const boundary = lot.geometry.coordinates[0];
  const west = Math.min(...boundary.map(([lon]) => lon));
  const north = Math.max(...boundary.map(([, lat]) => lat));
  const lonScale = 111320 * Math.cos(north * Math.PI / 180);
  const project = ([lon, lat]) => [(lon - west) * lonScale, (north - lat) * 111320];
  const svg = element("svg", {viewBox:"-8 -10 132 130", role:"img", "aria-label":"Plano del lote 12 y sus cuatro sectores, con el norte hacia arriba"});
  function polygon(ring, fill, stroke) {
    return element("polygon", {points:ring.map(pt => project(pt).join(",")).join(" "), fill, stroke, "stroke-width":0.65});
  }
  svg.append(polygon(boundary, "#e9e9da", "#505d53"));
  const labels = {
    "Nave": ["Nave", "#9dbfb3"],
    "Administración y atención": ["Adm.", "#b8cde0"],
    "Playa de expedición": ["Playa", "#eec89c"],
    "Acopio largo exterior": ["Acopio", "#d9cba8"]
  };
  for (const sector of sectors) {
    const name = sector.properties.Nombre;
    const [short, fill] = labels[name];
    const ring = sector.geometry.coordinates[0];
    const corners = ring.slice(0,-1).map(project);
    const x = corners.reduce((sum,pt) => sum+pt[0],0)/corners.length;
    const y = corners.reduce((sum,pt) => sum+pt[1],0)/corners.length;
    const shape = polygon(ring, fill, "#515f54");
    shape.append(element("title", {}, name));
    svg.append(shape, element("text", {x,y, "text-anchor":"middle","dominant-baseline":"middle","font-size":3.2},short));
  }
  svg.append(element("text", {x:117,y:4,"text-anchor":"middle","font-size":5}, "↑ N"));
  document.getElementById("mapa").replaceChildren(svg);
}

drawPlan().catch(() => {
  document.getElementById("estado").textContent = "No se pudo cargar el croquis. Podés consultar la implantación en el PDF.";
});
