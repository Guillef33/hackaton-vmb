"""Adaptador del dataset → modelo interno.

ÚNICO archivo que conoce el esquema del dataset (`dataset/database/dispatch.sqlite`).
Si tu base tiene otras columnas, cambiá solo `CATALOG_SQL` (o reemplazá
`load_products` por un lector de CSV/Postgres) manteniendo el dataclass `Product`.

Esquema mínimo que necesita el motor (una fila por SKU):
    sku, nombre, familia_id, familia_nombre, ubicacion (bin), zona,
    pasillo, modulo, nivel, stock_fisico, peso_kg, requiere_grua, requiere_certificado
"""
from __future__ import annotations

import re
import sqlite3
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Product:
    sku: str
    description: str          # texto original del catálogo
    family_id: str
    family_name: str
    base_name: str            # "Válvula de tapón"
    variant: int | None       # 7  (None si el catálogo no usa variantes)
    bin_id: str
    zone: str                 # rack_demo | heavy_floor_demo | ...
    aisle: int | None
    bay: int | None
    level: int | None
    on_hand: int              # stock físico según el dataset
    weight_kg: float
    requires_crane: bool
    requires_certificate: bool
    fragile: bool

    @property
    def spoken_name(self) -> str:
        """Nombre apto para voz: sin códigos ni separadores raros."""
        base = self.base_name[:1].lower() + self.base_name[1:]
        return f"{base} variante {self.variant}" if self.variant is not None else base

    @property
    def spoken_location(self) -> str:
        if self.aisle is not None:
            return f"pasillo {self.aisle}, módulo {self.bay}, nivel {self.level}"
        m = re.search(r"(\d+)$", self.bin_id)
        if self.zone.startswith("heavy_floor") or self.bin_id.upper().startswith("PISO"):
            return f"zona de piso, posición {int(m.group(1))}" if m else "zona de piso"
        return f"ubicación {self.bin_id}"


# Stock = última foto de inventario por SKU + movimientos de ese mismo día.
CATALOG_SQL = """
WITH last AS (
    SELECT product_id, MAX(day) AS day
    FROM inventory_snapshots WHERE depot_id = :depot GROUP BY product_id
),
moves AS (
    SELECT m.product_id, SUM(m.quantity_delta) AS delta
    FROM inventory_movements m JOIN last l ON l.product_id = m.product_id AND l.day = m.day
    WHERE m.depot_id = :depot GROUP BY m.product_id
)
SELECT cp.product_id, cp.description, cp.family_id, f.name,
       cp.bin_id, COALESCE(wl.zone, 'sin_zona'), wl.aisle, wl.bay, wl.level,
       COALESCE(s.on_hand_units, 0) + COALESCE(mv.delta, 0),
       cp.weight_kg, cp.requires_crane, cp.requires_certificate, cp.fragile
FROM catalog_products cp
JOIN catalog_families f ON f.family_id = cp.family_id
LEFT JOIN warehouse_locations wl ON wl.bin_id = cp.bin_id
LEFT JOIN last l ON l.product_id = cp.product_id
LEFT JOIN inventory_snapshots s
       ON s.product_id = l.product_id AND s.day = l.day AND s.depot_id = :depot
LEFT JOIN moves mv ON mv.product_id = cp.product_id
ORDER BY cp.product_id
"""

_VARIANT_RE = re.compile(r"^(?P<base>.*?)\s*[·\-–]\s*variante.*?(?P<n>\d+)\s*$", re.IGNORECASE)


def _split_name(description: str) -> tuple[str, int | None]:
    m = _VARIANT_RE.match(description)
    if m:
        return m.group("base").strip(), int(m.group("n"))
    return description.strip(), None


def load_products(db_path: str | Path, depot: str = "D1") -> dict[str, Product]:
    path = Path(db_path)
    if not path.exists():
        raise FileNotFoundError(
            f"No encuentro la base {path}. Restaurala con: python3 dataset/scripts/restore_database.py"
        )
    # Solo lectura: el dataset original nunca se modifica.
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        rows = conn.execute(CATALOG_SQL, {"depot": depot}).fetchall()
    finally:
        conn.close()
    products: dict[str, Product] = {}
    for (sku, desc, fam, fam_name, bin_id, zone, aisle, bay, level,
         on_hand, weight, crane, cert, fragile) in rows:
        base, variant = _split_name(desc)
        products[sku] = Product(
            sku=sku, description=desc, family_id=fam, family_name=fam_name,
            base_name=base, variant=variant, bin_id=bin_id, zone=zone,
            aisle=aisle, bay=bay, level=level, on_hand=max(0, int(on_hand)),
            weight_kg=float(weight), requires_crane=bool(crane),
            requires_certificate=bool(cert), fragile=bool(fragile),
        )
    return products
