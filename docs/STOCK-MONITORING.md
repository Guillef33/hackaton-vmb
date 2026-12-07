# Monitoreo de stock — propuesta por etapas

Documento de análisis para el equipo y sus agentes. Responde: **qué solución de
stock conviene para una operación como Vaca Muerta, qué tan desafiante es cada
tecnología y en qué orden conviene adoptarlas.**

> **Implementado:** saldos por ubicación/estado, conteos con causa raíz y
> series están en [`STOCK-CONTROL.md`](STOCK-CONTROL.md). Este documento queda
> como el análisis de etapas y tecnologías.

> Los centros de JD.com, Cainiao o las plantas automotrices chinas operan con
> volumen, densidad y capital que no son los de esta operación. No hay que copiar
> el stack completo: hay que copiar el principio —**cadena de custodia + ledger de
> movimientos**— y automatizar solo donde el volumen lo justifica.

---

## 1. Principio: el stock es un libro de movimientos, no un número

El error más común es tener una tabla `stock` con una cantidad que alguien
“actualiza”. Eso no resiste cuatro etapas, devoluciones ni faltantes.

La base correcta es un **ledger append-only**: cada movimiento es una transferencia
entre dos ubicaciones.

```
Centro de distribución ──> Camión ──> Punto de descarga
        ^                    │                 │
        └────── vuelta ──────┴─────────────────┘
```

Cada etapa es un movimiento:

| Etapa | Movimiento | Ubicación origen → destino |
| --- | --- | --- |
| Recepción / putaway en CD | `receive` / `putaway` | Dock → Rack/Bin |
| Salida de camión | `load` | Dock CD → Camión |
| Descarga en punto | `unload` | Camión → Sitio |
| Vuelta del camión | `return` | Camión/Sitio → CD |
| Ajuste / faltante | `adjust` / `loss` | — (con evidencia) |

Con eso, el stock de cualquier ubicación se calcula sumando entradas y salidas, y
cualquier diferencia se explica por un movimiento o por una discrepancia. No hay
“números mágicos”.

---

## 2. Las cuatro etapas, en detalle

### Etapa 1 — Centro de distribución

Qué pasa: recepción de proveedor, putaway, picking, armado de carga.

Qué hay que registrar:

- Llegada del proveedor (PO) y cantidad recibida.
- Ubicación física (zona, rack, bin).
- Picking por pedido y armado de pallet/caja.
- Control de calidad y dañados.

Tecnología recomendada: **QR/código de barras + app de escaneo**. Etiquetas GS1
(SSCC para pallet, DataMatrix/Code128 para caja). Balanzas solo para granel.

### Etapa 2 — Salida de camiones con stock

Qué pasa: carga del camión, manifiesto, precinto, salida.

Qué hay que registrar:

- Qué pedido y qué ítems/cantidades suben.
- Qué camión y qué chofer.
- Manifiesto y precinto (seal).
- Peso bruto opcional (control de sobrecarga).

Tecnología: **escaneo al cargar** + manifiesto digital. El camión es una
**ubicación móvil** (`locations.kind = 'truck'`). Un portal RFID en el dock es
opcional en esta etapa, no obligatorio.

### Etapa 3 — Descarga de stock en punto

Qué pasa: llegada al sitio, descarga, recepción del cliente, faltantes o daños.

Qué hay que registrar:

- Confirmación de llegada (geocerca + escaneo).
- Cantidad descargada vs manifiesto.
- Firma/foto del receptor.
- Discrepancias (faltante, dañado, rechazado).

Tecnología: **app móvil offline-first** (la conectividad en Vaca Muerta es
intermitente) + fotos + firma. Visión artificial puede ayudar más adelante, pero
no es requisito.

### Etapa 4 — Vuelta del camión

Qué pasa: retorno de vacíos, pallets, herramientas, producto no entregado.

Qué hay que registrar:

- Qué vuelve y en qué estado.
- Conciliación camión → CD.
- Pérdida de retornables (pallets, contenedores, herramientas).
- Cierre del viaje.

Tecnología: **QR/RFID en retornables** (son activos reutilizables, justifican la
inversión) + escaneo al cerrar el viaje.

---

## 3. Tecnologías: dificultad real

Escala de desafío: 1 = simple, 5 = proyecto de varios meses con hardware y proceso.

| Tecnología | Capex | Integración | Desafío | Cuándo tiene sentido |
| --- | --- | --- | --- | --- |
| QR / código de barras + app | Bajo | Baja | **2/5** | Ahora. Base de todo. |
| Handheld industrial + impresoras | Medio | Baja | 2/5 | Piloto, cuando la app ya funciona. |
| RFID UHF (portales/pallets) | Medio-alto | Media | **3.5/5** | Retornables y alto valor. Ojo: metal y líquidos degradan la lectura. |
| Balanzas IoT por estante | Medio | Media | **3/5** | Granel y piezas pequeñas en CD. |
| Visión artificial (cámaras 3D) | Alto | Alta | **4.5/5** | Docks de alto volumen; requiere luz, calibración y ML. |
| Drones de inventario | Alto | Alta | **5/5** | Solo depósitos altos; regulación y seguridad. |
| Robots móviles (AMR) / almacén robotizado | Muy alto | Muy alta | **5/5** | Volumen y densidad que acá no existen. |

### Advertencias para este contexto

- **Metal y líquidos:** Vaca Muerta mueve cañería, bombas, herramientas. RFID UHF
  sufre con metal; funciona mejor en pallets, contenedores y retornables que en
  pieza suelta.
- **Conectividad:** el escaneo tiene que funcionar **offline** y sincronizar
  después. Sin eso, ninguna tecnología salva la operación.
- **Datos maestros:** sin SKU único, unidad de medida y etiqueta estándar, el
  mejor sensor genera basura. Esto es más difícil que comprar hardware.
- **Disciplina de proceso:** si el operario no escanea, el sistema miente. Hay que
  medir *scan compliance*, no solo stock.

---

### 3.1 El stack chino, traducido a nuestras etapas

La referencia de JD.com, Cainiao y plantas automotrices describe siete
mecanismos. Así se traducen a esta operación:

| Mecanismo (China) | Para qué sirve allá | Nuestra etapa | Veredicto | Desafío |
| --- | --- | --- | --- | --- |
| Túneles de escaneo 360° sobre cintas | recepción/clasificación de miles de bultos por hora | CD: recepción | **No** para el MVP: no hay cinta ni ese volumen. Alternativa: estación fija de escaneo + handheld | 4/5 |
| QR en el piso para robots | navegación milimétrica de AMR | CD robotizado | **No aplica**: no hay robots móviles | 5/5 |
| Portales RFID UHF | leer cientos de etiquetas sin línea de visión en dock/camión | CD: dock, carga y retorno de retornables | **Sí, fase 2**, a nivel pallet/retornable. Ojo: metal y líquidos | 3.5/5 |
| Robots de inventario nocturno | auditar el 99 % del stock | CD de gran altura | **No**: reemplazar por conteos cíclicos con handheld | 5/5 |
| Visión artificial 3D / volumetría / video-datos | contar sin etiqueta, detectar daño y tener evidencia | CD: recepción/despacho; reclamos | **No en MVP**. Quizá una cámara en un dock en fase 3 para evidencia/volumetría | 4.5/5 |
| Estanterías con celdas de carga | descontar granel por peso | CD: granel o pieza pequeña | **Selectivo, fase 2**: solo posiciones críticas | 3/5 |
| Drones de inventario | escanear niveles altos | CD de más de 15–20 m | **No**: sin racks altos ni volumen que lo pague | 5/5 |

**Conclusión:** el “híbrido” correcto para nosotros no es el mismo mix. Es:

1. **QR + ledger + app offline** en las cuatro etapas (base obligatoria).
2. **RFID UHF selectivo** en pallets, contenedores y retornables, con portal en
   uno o dos docks (fase 2).
3. **Balanzas IoT** solo para granel crítico (fase 2).
4. **Visión, drones y AMR fuera de alcance**, salvo que cambie el volumen o la
   facility.

La diferencia clave: el stack chino optimiza **throughput** (bultos por hora);
esta operación necesita **trazabilidad** (qué salió, qué llegó, qué volvió). No
hay que automatizar la lectura hasta que el proceso y los datos maestros estén
estables.

### 3.2 El cuello de botella no es el sensor

Lo más difícil de aplicar cualquiera de estas tecnologías no es comprar hardware:

- **Datos maestros:** SKU único, unidad de medida, etiqueta estándar y ubicación.
- **Disciplina:** si el operario no escanea, el sistema miente.
- **Offline:** la conectividad en los puntos de descarga es intermitente.
- **Excepciones:** faltante, dañado, rechazado, devolución; sin flujo de
  discrepancia, el ledger se llena de ajustes manuales.
- **Integración:** ERP/TMS y proveedor GPS; cada uno con su contrato y su latencia.

Por eso la fase 0 es de proceso y datos, no de hardware.

## 4. Roadmap por fases (stage gates)

### Fase 0 — Hackathon / MVP (1–2 semanas)

- QR generados por pedido/pallet + app web mobile para escanear.
- Ledger de movimientos y saldo por ubicación.
- Camión como ubicación; manifiesto de carga.
- Descarga con confirmación + foto/firma.
- Vista de discrepancias.
- Carga manual/CSV (lo que ya existe).

**No hacer:** RFID, visión, drones, robótica.

**Criterio de salida:** todos los movimientos de una semana cuadran; el flujo de
discrepancia se usa al menos una vez.

### Fase 1 — Piloto (1–3 meses)

- Etiquetas estándar (GS1) y pistolas/handhelds.
- Escaneo obligatorio en recepción, carga y descarga.
- Integración con ERP/TMS (pedidos y manifiestos).
- Conteos cíclicos y KPIs.

**Criterio de salida:** exactitud de inventario > 98 %, scan compliance > 98 %.

### Fase 2 — Escala (3–6 meses)

- RFID UHF en portales de dock y en retornables/alto valor.
- Balanzas IoT en posiciones críticas de granel.
- Alertas de reposición y stock mínimo.

**Criterio de salida:** lectura RFID > 99 % en pallets etiquetados; tiempo de
conteo reducido > 50 %.

### Fase 3 — Avanzado (6–18 meses)

- Visión artificial en docks de alto volumen.
- AMR/robótica o drones **solo si el volumen y la facility lo justifican**.
- Gemelo digital / optimización.

**Regla:** no pasar de fase sin cerrar la anterior. Comprar RFID antes de tener
barcode discipline es tirar plata.

---

## 5. Modelo de datos propuesto (mínimo)

Se apoya en lo que ya existe (`sites`, `vehicles`, `orders`, `deliveries`).

```sql
create table locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check (kind in ('dock', 'rack', 'bin', 'truck', 'yard', 'site')),
  site_id uuid references sites (id),
  vehicle_id uuid references vehicles (id),
  check ((site_id is not null)::int + (vehicle_id is not null)::int <= 1)
);

create table items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  unit text not null default 'unit',
  unit_weight_kg numeric(10, 3),
  barcode text,
  rfid_tag text,
  is_returnable boolean not null default false
);

create table stock_movements (
  id bigserial primary key,
  item_id uuid not null references items (id),
  qty numeric(12, 3) not null check (qty > 0),
  from_location_id uuid references locations (id),
  to_location_id uuid references locations (id),
  movement_type text not null check (movement_type in (
    'receive', 'putaway', 'pick', 'load', 'unload', 'return', 'adjust', 'loss'
  )),
  order_id uuid references orders (id),
  delivery_id uuid references deliveries (id),
  source text not null default 'scan'
    check (source in ('scan', 'manual', 'rfid', 'vision', 'scale', 'csv')),
  recorded_by text,
  occurred_at timestamptz not null default now(),
  notes text
);

create index stock_movements_location_idx
  on stock_movements (to_location_id, item_id, occurred_at desc);

create or replace view stock_balances as
select
  l.id as location_id,
  m.item_id,
  sum(case when m.to_location_id = l.id then m.qty else 0 end)
  - sum(case when m.from_location_id = l.id then m.qty else 0 end) as qty
from locations l
join stock_movements m
  on m.to_location_id = l.id or m.from_location_id = l.id
group by l.id, m.item_id;
```

Tablas complementarias (no MVP): `stock_counts` / `stock_count_lines` para conteos
cíclicos, `stock_discrepancies` para faltantes con evidencia y estado, y
`data_imports` para auditar cargas CSV.

---

## 6. Qué construir en la hackathon

**Sí:**

1. QR por pedido/pallet.
2. App móvil de escaneo (puede ser la misma web, responsive).
3. Ledger + saldo por ubicación.
4. Camión como ubicación + manifiesto.
5. Descarga con confirmación y discrepancia.
6. Dashboard de stock y diferencias.

**No:**

- RFID, visión, drones, robótica.
- Integración real con ERP.
- Optimización de rutas de picking.

El MVP demuestra la cadena completa CD → camión → punto → vuelta con datos
trazables. Eso es lo que hace creíble la propuesta; el hardware viene después.

---

## 7. KPIs para medir si funciona

- Exactitud de inventario (physical vs system).
- Scan compliance (% de movimientos escaneados).
- Stockouts y sobrestock.
- Tiempo dock-to-stock y tiempo de carga/descarga.
- Tasa de discrepancias por etapa.
- Pérdida de retornables (pallets, contenedores).
- OTIF (on time, in full).

---

## 8. Preguntas para la empresa

1. ¿Qué WMS/ERP usan hoy y qué expone por API?
2. ¿Qué volumen y SKUs hay: pallets completos, cajas, pieza suelta?
3. ¿Qué porcentaje es granel o pieza sin etiqueta?
4. ¿Los camiones tienen GPS y qué proveedor?
5. ¿Hay conectividad en los puntos de descarga?
6. ¿Qué retornables existen y cuánto se pierde hoy?
7. ¿Quién es el dueño del dato de stock: CD, despacho o recepción?
