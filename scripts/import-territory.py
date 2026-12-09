"""Build the map's GeoJSON snapshots from two checkouts and Neuquén's public WFS."""
import argparse
import json
import math
import subprocess
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import make_valid
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

WFS = "https://hidrocarburos.energianeuquen.gob.ar/geoserver/wfs"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "territorio"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def get_wfs(layer, fields, order, condition=None):
    rows = []
    ids = set()
    while True:
        params = dict(service="WFS", version="1.0.0", request="GetFeature",
                      typeName="Hidrocarburos:" + layer, outputFormat="application/json",
                      srsName="EPSG:4326", maxFeatures=1500, startIndex=len(rows),
                      propertyName=",".join(fields), sortBy=order)
        if condition:
            params["CQL_FILTER"] = condition
        with urlopen(WFS + "?" + urlencode(params), timeout=90) as response:
            page = json.load(response)
        features = page["features"]
        total = int(page["totalFeatures"])
        if not features and len(rows) < total:
            raise ValueError(f"Incomplete WFS response for {layer}")
        for feature in features:
            if feature["id"] in ids:
                raise ValueError(f"Duplicate WFS feature in {layer}: {feature['id']}")
            ids.add(feature["id"])
        rows.extend(features)
        if len(rows) == total:
            return rows
        if len(rows) > total:
            raise ValueError(f"Inconsistent WFS count for {layer}")


def coords(values):
    if isinstance(values[0], (int, float)):
        x, y = values[:2]
        if not (math.isfinite(x) and math.isfinite(y) and -74 < x < -64 and -43 < y < -34):
            raise ValueError(f"Unexpected lon/lat in Neuquén: {values}")
        return [round(x, 6), round(y, 6)]
    return [coords(child) for child in values]


def map_geometry(geometry):
    compact = {"type": geometry["type"], "coordinates": coords(geometry["coordinates"])}
    if shape(compact).is_valid:
        return compact
    # Preserve small source rings/lines if rounding alone changed their topology.
    original = shape(geometry)
    if original.is_valid:
        return geometry
    repaired = make_valid(original)
    if repaired.geom_type == "GeometryCollection" and "Polygon" in original.geom_type:
        surfaces = [g for g in repaired.geoms if g.geom_type in ("Polygon", "MultiPolygon")]
        repaired = unary_union(surfaces)
    if repaired.is_empty or not repaired.is_valid or "Polygon" not in repaired.geom_type:
        raise ValueError("Parcel could not be represented as a valid surface")
    return mapping(repaired)


def revision(repo):
    return subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pic", required=True, type=Path)
    parser.add_argument("--anelo", required=True, type=Path)
    args = parser.parse_args()
    pic = read(args.pic / "etapa3/gis-data.json")
    anelo = args.anelo / "public/data"
    meta = {"consultado": date.today().isoformat(), "wfs": WFS,
            "pic": revision(args.pic), "anelo": revision(args.anelo), "capas": {}}
    OUTPUT.mkdir(exist_ok=True)
    meta["capas"]["planta"] = len(read(OUTPUT / "planta.geojson")["features"])
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as folder:
        stage = Path(folder)

        def save(key, features, props):
            out = []
            for f in features:
                geom = f["geometry"]
                if not geom or not geom["coordinates"]:
                    raise ValueError(f"Missing geometry in {key}: {f.get('id')}")
                out.append({"type": "Feature", "geometry": map_geometry(geom),
                            "properties": {k: v for k, v in props(f["properties"]).items()
                                           if v is not None and v != ""}})
            (stage / (key + ".geojson")).write_text(json.dumps(
                {"type": "FeatureCollection", "features": out},
                separators=(",", ":"), ensure_ascii=False), "utf8")
            meta["capas"][key] = len(out)

        save("pic", pic["parcels"]["features"], lambda p: {
            "Nombre": f"PIC · {p['uso']} {p['lote']}", "Sector": p["sector"],
            "Uso": p["uso"], "Superficie (m²)": p["area_m2"], "Referencia CAD": p["handle"],
            "Demo": "Planta propuesta · Supply Petrolero (demo)" if p["handle"] == "2F05" else None,
            "Ficha y planos": "https://trazapozo.tech/plantas/supply-petrolero/index.html" if p["handle"] == "2F05" else None})
        save("calles", pic["roads"]["features"] + pic["access"]["features"], lambda p: {
            "Nombre": "Trazado proyectado del PIC", "Elemento": p["layer"], "Plano": p["source"]})
        save("anelo", read(anelo / "parcels-web.geojson")["features"], lambda p: {
            "Nombre": "Parcela " + str(p["PAR_NOMENCLATURA"]), "Vigencia": p["VIGENCIA"],
            "Superficie (m²)": p["AREA_M2"], "Zona interpretada": p.get("ZONE_CODE"),
            "Confianza de zona": p.get("ZONE_CONFIDENCE")})
        save("zonas", read(anelo / "zonas_codigo_urbano.geojson")["features"], lambda p: {
            "Nombre": p["nombre"], "Código": p["zona"], "Carácter": p["caracter"]})
        wells = get_wfs("Pozos", ["SHAPE", "UWI_NQN", "WELL_NAME", "ESTADO_GIS",
                        "YACIMIENTO", "OPERADOR", "FORM_PROD"], "UWI_NQN", "ESTADO_GIS='Activo'")
        if not wells or any(f["properties"]["ESTADO_GIS"] != "Activo" for f in wells):
            raise ValueError("Invalid active-well selection")
        save("pozos", wells, lambda p: {"Nombre": p["WELL_NAME"] or p["UWI_NQN"],
             "ID provincial": p["UWI_NQN"], "Estado GIS": p["ESTADO_GIS"],
             "Yacimiento": p["YACIMIENTO"], "Operador": p["OPERADOR"], "Formación": p["FORM_PROD"]})
        areas = get_wfs("Concesiones", ["Shape", "NOMBRE", "TIPO_AREA", "OPERADOR", "OBJECTID"], "OBJECTID")
        save("concesiones", areas, lambda p: {"Nombre": p["NOMBRE"], "Tipo": p["TIPO_AREA"], "Operador": p["OPERADOR"]})
        fluids = get_wfs("VM_Distribucion_Fluidos", ["Shape", "Nombre", "OBJECTID"], "OBJECTID")
        save("fluidos", fluids, lambda p: {"Nombre": p["Nombre"]})
        (stage / "fuentes.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), "utf8")
        for file in stage.iterdir():
            file.replace(OUTPUT / file.name)
        print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    main()
