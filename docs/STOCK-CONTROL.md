# Control de stock: saldos, conteos y series

Implementación de las ideas 1, 2 y 3 del análisis de stock. El objetivo es
pasar de "`items.stock` es un número que alguien actualiza" a un **ledger de
doble entrada por ubicación y estado**, con conteos que explican cada
diferencia y series para auditar unidades puntuales.

Página: `/empresas/[slug]/inventario/control` (requiere sesión + membresía).

## Idea 1 — Saldos por ubicación y estado

El stock ya no se edita: se mueve. La verdad vive en `inventory_balances`:

```sql
inventory_balances (
  company_id, item_id, location_id,
  status,   -- available | reserved | in_transit | in_custody | blocked
  qty, updated_at
)
```

`inventory_ledger` es append-only y registra cada movimiento con origen y
destino. `items.stock` queda como **caché del total** y se actualiza en la
misma transacción desde `moveStockTx()`.

Estados:

| Estado | Significado |
| --- | --- |
| `available` | Disponible para usar o despachar |
| `reserved` | Comprometido con un pedido |
| `in_transit` | En un camión, todavía no recibido |
| `in_custody` | En poder de otra empresa |
| `blocked` | Cuarentena, dañado o no vendible |

Reglas:

- Un movimiento necesita origen, destino o ambos.
- El origen se descuenta con `qty >= cantidad`; si no alcanza, 409.
- Una transferencia no cambia `items.stock` (delta 0); una recepción o un
  consumo sí.
- `items.stock` nunca puede quedar negativo (check + guarda en la query).

`GET /api/inventory/balances?companyId=` devuelve saldos y los últimos 40
movimientos del ledger.

`POST /api/inventory/transfers` mueve stock:

```json
{
  "company_id": "uuid",
  "item_id": "uuid",
  "qty": 2,
  "from_location_id": "uuid",
  "from_status": "available",
  "to_location_id": "uuid",
  "to_status": "in_transit",
  "reason": "carga a camión"
}
```

## Idea 2 — Conteo cíclico con causa raíz

- `POST /api/inventory/counts` crea una sesión y **snapshotea** los saldos
  `available` de la empresa o de una ubicación.
- `GET /api/inventory/counts?companyId=` lista sesiones con líneas totales,
  contadas y con diferencia.
- `GET /api/inventory/counts/[id]/lines` devuelve el detalle.
- `POST /api/inventory/counts/[id]/lines` registra la cantidad contada y la
  causa.
- `POST /api/inventory/counts/[id]/close` aplica las diferencias al ledger
  como ajuste y cierra la sesión.

Causas: `recepcion`, `picking`, `dano`, `robo`,
`transferencia_no_registrada`, `unidad_de_medida`, `otro`.

La métrica que muestra la página es **exactitud de registro**:
`(líneas contadas - líneas con diferencia) / líneas contadas`. No es "cuánto
faltó": es qué porcentaje del registro es confiable.

Cerrar un conteo con diferencia negativa exige saldo suficiente; si el saldo
cambió entre el snapshot y el cierre, la operación falla completa (rollback).

## Idea 3 — Series

`stock_units` es una capa de identidad sobre el saldo:

```sql
stock_units (
  id, company_id, item_id, serial,
  location_id, status, notes, last_seen_at
)
```

Estados: `in_stock`, `in_transit`, `consumed`, `lost`, `maintenance`.

- `GET/POST /api/items/[id]/units`
- `PATCH /api/units/[id]`

Importante: crear o mover una serie **no cambia la cantidad** del ledger. La
serie dice *cuál* unidad está en cada lugar; el saldo dice *cuántas*. Sirve
para ítems de alto valor, no para todo el catálogo.

## Invariante

```sql
-- Debe devolver 0 filas
select i.id
  from items i
  left join (
    select item_id, sum(qty) as total
      from inventory_balances group by item_id
  ) b on b.item_id = i.id
 where i.stock <> coalesce(b.total, 0);
```

Se verificó después de la migración: 37 saldos, 1.104 unidades, 0 ítems con
drift.

## Migración

`db/schema.sql` es idempotente y ya incluye:

- Ubicación `SIN-UBIC` por empresa para ítems sin ubicación.
- Tablas `inventory_balances`, `inventory_ledger`, `count_sessions`,
  `count_lines`, `stock_units`.
- Backfill: el `stock` actual de cada ítem pasa a un saldo `available`.

`POST /api/items` ahora crea el ítem con stock 0 y registra la cantidad inicial
como movimiento de apertura, para que el invariante se cumpla desde el alta.

`POST /api/inventory/movements` sigue existiendo: traduce `in/out` a un
movimiento del ledger contra la ubicación del ítem (o `SIN-UBIC`) y mantiene
`stock_movements` como log legado para la vista anterior.

## Pendiente a nivel de transacciones

Lo que falta para cerrar el circuito físico, y que **no** está implementado:

1. **`stock_transfers` con doble confirmación.** Hoy un movimiento entre
   ubicaciones es inmediato. Falta el documento de transferencia que queda
   `open` hasta que el destino escanea y firma. Mientras está `open`, ese stock
   es "en tránsito" y también la cola de reclamos. Requiere:
   - tabla `stock_transfers` (from/to, vehicle, driver, seal, status);
   - escaneo en origen y en destino;
   - geocerca con `vehicle_positions` + `sites` para confirmar llegada.

2. **Custodia entre empresas.** `inventory_balances` tiene un solo `company_id`.
   Para "stock de A en el depósito de B" falta `owner_company_id` separado de
   la empresa dueña de la ubicación (custodio), y permisos de lectura para
   ambas partes.

3. **Conciliación automática.** Job nocturno que compare ledger, saldos
   cacheados y ERP/CSV, y abra un caso por drift con dueño y antigüedad. Hoy el
   invariante se puede consultar, pero nadie lo corre solo.

4. **Reserva y compromiso.** `reserved` existe como estado, pero todavía no hay
   flujo que reserve stock al confirmar un pedido ni que lo libere al cancelar.

5. **Historial de series.** `stock_units` guarda la última posición, no la
   trazabilidad completa. Falta un `unit_events` append-only.

6. **Offline.** La app es web online. El escaneo en planta necesita cola local
   y sincronización idempotente (clave de operación) para no duplicar
   movimientos.

7. **RLS en las tablas nuevas.** Igual que el resto: hoy la autorización vive
   en el servidor. Ver `SECURITY.md`.
