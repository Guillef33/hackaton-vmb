# Handoff — Logística VMB

Documento para el equipo y sus agentes. Explica qué está construido, cómo usarlo,
qué modelo de datos hay detrás de los dos desafíos y qué conviene hacer después.

> **Estado actual del código, mapa, multiempresa y próximos pasos técnicos:**
> ver [`docs/AGENT-HANDOFF.md`](AGENT-HANDOFF.md). Este documento conserva el
> contexto de dominio y los desafíos.

- **Producción:** https://hackaton-vmb.vercel.app
- **Repo:** https://github.com/Guillef33/hackaton-vmb
- **Proyecto Neon:** `sweet-dream-41746352`, branch `main`
- **Stack:** Next.js 16.5 (App Router, Cache Components, Turbopack), Tailwind 4,
  Postgres (driver `pg`), Neon Auth (Managed Better Auth), Vercel.

---

## 1. Estado actual

| Pieza | Estado |
| --- | --- |
| Base Next.js + Neon Postgres | Funcionando |
| Login / registro con email y contraseña | Funcionando |
| Publicación de pedidos (protegida) | Funcionando |
| Multiempresa (empresas, plantas, stock y distribución) | Funcionando |
| Mapa de flota editable (OSM + Leaflet) | Funcionando |
| Modo claro / oscuro | Funcionando |
| Estética industrial (Space Grotesk + IBM Plex Mono) | Funcionando |
| Planta 3D + inventario y movimientos | Funcionando |
| Origen de datos y tracking | Documentado en la sección 11 |
| Modelo de datos de los 2 desafíos | Creado con seeds |
| UI de reprogramación / cobertura de turnos | Pendiente (a propósito) |
| Migraciones | Manuales (`npm run db:migrate`) |

Usuarios creados además de las cuentas del equipo:

- `javierdicamillo@gmail.com` (Javier Di Camillo)
- `matiasoseroff@gmail.com` (Matías Oseroff)

Las contraseñas temporales se entregaron por fuera del repo. **No commitear
credenciales.** Falta agregar un flujo de cambio/recuperación de contraseña.

---

## 2. Cómo correr

```bash
npm install
neon login
neon link --org-id org-solitary-butterfly-23021935 \
          --project-id sweet-dream-41746352 --branch main
neon deploy                    # Postgres + Neon Auth + envs
# agregar NEON_AUTH_COOKIE_SECRET a .env.local
npm run db:migrate
npm run dev
```

`NEON_AUTH_COOKIE_SECRET` se genera con `openssl rand -base64 32`. No lo escribe
Neon: es config de la app.

### Variables

| Variable | Dónde se usa |
| --- | --- |
| `DATABASE_URL` | Queries de la app (pooled). |
| `DATABASE_URL_UNPOOLED` | Migraciones y scripts (directa). |
| `NEON_BRANCH` | Informativa / healthcheck. |
| `NEON_AUTH_BASE_URL` | Neon Auth de la branch (la escribe `neon deploy`). |
| `NEON_AUTH_COOKIE_SECRET` | Firma/validación de cookies de sesión. |

En Vercel están cargadas las cinco. Si se recrea el proyecto, revisar
**Framework Preset = Next.js** (si queda `Other`, Vercel sirve `public/` y todo da 404).

---

## 3. Autenticación

Neon Auth = **Managed Better Auth**. Usuarios y sesiones viven en el schema
`neon_auth` de la branch; no hay que correr migraciones de Better Auth ni
instalar un adapter de base de datos.

### Archivos

| Archivo | Rol |
| --- | --- |
| `src/lib/auth/server.ts` | `createNeonAuth` con `NEON_AUTH_BASE_URL` y el secreto. |
| `src/lib/auth/client.ts` | `createAuthClient()` para el browser (same-origin). |
| `src/app/api/auth/[...path]/route.ts` | Proxy `/api/auth/*` hacia Neon Auth. |
| `src/proxy.ts` | Middleware: protege todo salvo `publicRoutes`. |
| `src/app/login/page.tsx` | UI de ingreso / registro. |
| `src/components/auth-nav.tsx` | Estado de sesión + salir. |

### Reglas

- Público: `/`, `/login`, `GET /api/health`, `GET /api/shipments` y
  `/api/auth/*`. `POST /api/shipments` exige sesión.
- Todo lo demás requiere sesión (ej. `/publicar`, `/api/orders`).
- En route handlers, además del middleware, validar sesión:

```ts
const { data: session } = await auth.getSession();
if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
```

- El middleware es una barrera optimista. La autorización real va en el handler.
- `orders.created_by` guarda el email del usuario autenticado.
- Para agregar usuarios: `neon neon-auth user create --email ... --name ...`
  (sin contraseña) o registro desde `/login`.
- Trusted domains: `neon neon-auth domain add https://<origen>`. Localhost está
  pre-aprobado. Sin esto, el login falla con `invalid domain`.

---

## 4. Modelo de datos

```
companies ──< sites ──< vehicles
    │            │           │
    │            └──< deliveries >── orders
    │                            │
    ├──< locations ──< items ──< stock_movements
    └──< workers ──< shifts / transfers
```

Todas las tablas operativas tienen `company_id`. Los nombres de sitios, patentes y
códigos de ubicación son únicos **por empresa**; el SKU es único global.

### Tablas

| Tabla | Para qué |
| --- | --- |
| `companies` | Empresa: slug, nombre, industria, modo de distribución (`own`/`external`/`hybrid`), operador, color y plano de referencia. |
| `sites` | Nodos logísticos: base, yacimiento, planta, depósito. Incluye `lat`/`lng`. |
| `vehicles` | Flota: patente, capacidad (t), sitio actual, estado y última posición conocida (`last_lat`, `last_lng`, `last_seen_at`). |
| `orders` | Pedido: cliente, destino, carga, toneladas, prioridad 1–3, actividad dependiente, ventana de recepción, estado, `created_by`. |
| `deliveries` | Asignación pedido ↔ vehículo: llegada planificada, ETA, llegada real, demora en minutos, estado, `replanned_from_id` para cadenas de reprogramación. |
| `workers` | Dotación: nombre, rol, sitio base. |
| `shifts` | Turnos: worker, sitio, inicio/fin, estado. |
| `transfers` | Traslados: worker, origen/destino, salida, minutos de viaje, costo, estado. |
| `locations` | Ubicaciones de la planta (depósito, estantería, máquina, área). |
| `items` | SKU, stock, mínimo y ubicación. |
| `stock_movements` | Ledger de entradas/salidas, usuario y referencias a pedidos/entregas. |

`shipments` queda como tabla demo del primer setup; no forma parte del dominio
de los desafíos.

### Seeds

- 3 empresas: Vaca Muerta Build (`vmb`), Andes Energy Services (`andes`) y
  Patagonia Drilling (`patagonia`).
- VMB: 5 sitios, 3 vehículos y 24 ítems.
- Andes: 3 sitios, 2 vehículos y 10 ítems (distribución externa · Andreani).
- Patagonia: 3 sitios, 2 vehículos y 9 ítems (distribución mixta).
- Cada empresa tiene sus 10 ubicaciones de planta (7 sectores + racks/depósitos).

`db/schema.sql` es idempotente: se puede volver a correr.

### Multiempresa

- `POST /api/companies` crea la empresa, un sitio base y las 10 ubicaciones
  estándar de la planta en una transacción.
- `PATCH /api/companies/[id]` edita distribución, operador, descripción y
  `plan_image_url`.
- Las páginas viven en `/empresas/[slug]`, `/empresas/[slug]/inventario` y
  `/empresas/[slug]/mapa`. `/inventario` y `/mapa` redirigen a `vmb`.
- El mapa permite editar sitios y camiones (`POST`/`PATCH /api/sites` y
  `/api/vehicles`) con sesión. Arrastrar un marcador guarda lat/lng.
- El plano de referencia se carga como URL (CAD exportado a PNG/SVG). Para upload
  real de archivos hace falta Object Storage.
- **Seguridad:** membresías y roles (`owner`/`admin`/`operator`/`viewer`) ya
  aplican en las APIs de escritura. Estado completo, rol de base de datos y
  pendientes de RLS en [`SECURITY.md`](SECURITY.md).

> **Monitoreo de stock en almacén/CD:** propuesta completa por etapas, tecnologías
> y roadmap en [`docs/STOCK-MONITORING.md`](STOCK-MONITORING.md).

---

## 5. Desafío A — Reprogramación de entregas ante demoras

**Pregunta:** si cambia la hora de arribo de un camión, ¿qué pedido o turno de
recepción conviene reprogramar?

**Datos que ya existen:** `orders.priority`, `orders.depends_on_activity`,
`orders.window_start/window_end`, `deliveries.eta`, `deliveries.delay_minutes`,
`deliveries.status`.

### Query base: entregas que se pasan de ventana

```sql
select o.code, o.customer, o.priority, o.depends_on_activity,
       o.window_start, o.window_end, d.eta, d.delay_minutes
from orders o
join deliveries d on d.order_id = o.id
where d.eta > o.window_end
  and d.status in ('planned', 'en_route', 'delayed')
order by o.priority asc, o.window_end asc;
```

Criterio sugerido para priorizar qué proteger:

1. `priority = 1` (alta) primero.
2. Ventanas más ajustadas (`window_end` más cercano).
3. Actividad dependiente crítica (perforación/fractura) antes que catering.
4. Comparar el costo de mover el pedido contra el de perder la ventana.

### Reprogramación

`deliveries` ya soporta historial con `replanned_from_id`: al crear una entrega
nueva con nueva ETA/ventana, apuntar a la original y marcar la original como
`reprogrammed`. No hace falta una tabla extra para el MVP.

**Pendiente:** endpoint `POST /api/deliveries/[id]/replan` + UI que muestre
“protegidas vs postergadas” y permita elegir la nueva ventana.

---

## 6. Desafío B — Cambios de turno y traslados

**Pregunta:** al cambiar dotación u horario, ¿cómo recalcular recorridos, tiempos
y costos para cubrir cada traslado?

**Datos que ya existen:** `shifts` (inicio/fin por worker y sitio),
`transfers` (origen, destino, salida, `travel_minutes`, `cost`).

### Query base: traslados que chocan con un turno

```sql
select w.name, s.starts_at, s.ends_at,
       t.depart_at, t.travel_minutes, t.cost
from shifts s
join workers w on w.id = s.worker_id
join transfers t on t.worker_id = w.id
where t.depart_at < s.ends_at
  and t.depart_at + make_interval(mins => t.travel_minutes) > s.starts_at
order by w.name, t.depart_at;
```

**Pendiente:** sugerir reasignación de turno/traslado y recalcular
`depart_at + travel_minutes <= starts_at`, priorizando menor costo y menor
impacto en la cobertura.

---

## 7. Cómo se combinan los dos desafíos

Ambos son el mismo problema: **asignar recursos a tareas con ventanas de tiempo**.
Una entrega y un traslado compiten por el mismo vehículo/chofer y por la misma
franja horaria. La unión se puede exponer como una vista:

```sql
create or replace view planned_tasks as
select 'delivery' as kind, d.id, o.code as ref,
       d.eta as starts_at, o.window_end as ends_at,
       o.priority as priority, v.plate as resource
from deliveries d
join orders o on o.id = d.order_id
left join vehicles v on v.id = d.vehicle_id
union all
select 'transfer', t.id, w.name,
       t.depart_at,
       t.depart_at + make_interval(mins => t.travel_minutes),
       2,
       w.name
from transfers t
join workers w on w.id = t.worker_id;
```

Con esa vista, un solo motor de “qué muevo y qué protejo” sirve para entregas y
traslados. Es el siguiente paso natural si el equipo quiere una sola lógica.

---

## 8. Convenciones para agentes

1. **Toda lectura de DB en un Server Component** va dentro de `<Suspense>` y con
   `await io()` de `next/cache` antes de la query. Next 16 con Cache Components
   prerenderiza; sin `io()` el build falla con `Date.now()`/`blocking-route`.
2. **No crear un Pool por request.** Usar `src/lib/db.ts`.
3. **App = `DATABASE_URL` (pooled).** Scripts/migraciones = `DATABASE_URL_UNPOOLED`.
4. **Validar sesión en el handler**, no solo en el middleware.
5. **Migraciones como código** en `db/schema.sql`, idempotentes. Aplicar local con
   `npm run db:migrate`, nunca en el build de Vercel.
6. **No commitear** `.env.local`, `.neon` ni credenciales.
7. Si se cambia `neon.ts` (servicios), correr `neon deploy` y volver a cargar los
   envs nuevos en Vercel.
8. `neon skills` requiere Node ≥ 22.20; la app funciona con 22.19.
9. UI en español neutro; código e identificadores en inglés.

---

## 9. Mapa de flota y modo oscuro

### Mapa

- Ruta pública: `/mapa`.
- Servicio: **OpenStreetMap** (tiles) + **Leaflet** vía `react-leaflet`. Sin API key
  ni cuenta, ideal para el MVP.
- Componentes:
  - `src/app/mapa/page.tsx` — Server Component, trae la flota y arma stats/tabla.
  - `src/app/mapa/truck-map.tsx` — wrapper client con `dynamic(..., { ssr: false })`.
  - `src/app/mapa/leaflet-map.tsx` — Leaflet real; marcadores por estado.
  - `src/lib/fleet.ts` — query `listVehicleLocations()`.
- Posición: `coalesce(vehicles.last_lat, sites.lat)` + `last_lng`. Si no hay GPS,
  cae a la coordenada del sitio actual.
- Los marcadores se colorean: verde disponible, azul en ruta, ámbar mantenimiento.
- Leaflet se importa solo en cliente (`ssr: false`) porque usa `window` al cargar.

**Para Javier (mejora sugerida):** reemplazar OSM por MapLibre/MapTiler/Google si
hace falta más calidad, sumar un endpoint `POST /api/vehicles/[id]/position` para
GPS real, clustering y geocercas. OSM tiene política de uso para producción a
escala; para la hackathon sobra.

### Modo oscuro

- Tailwind 4 con variante por clase: `@custom-variant dark (...)` en `globals.css`.
- Un script inline en `src/app/layout.tsx` aplica el tema antes del primer paint
  (lee `localStorage.theme` o `prefers-color-scheme`).
- `src/components/theme-toggle.tsx` alterna la clase `dark` en `<html>` y persiste
  la preferencia. No usa estado de React, así que no hay mismatch de hidratación.
- Los tiles de Leaflet se invierten por CSS en modo oscuro.

---

## 10. Inventario 3D y stock

Ruta pública: **`/inventario`**. Es una planta industrial Oil & Gas navegable en 3D,
con un plano 2D tipo CAD de respaldo, conectada al inventario real de Postgres. La
escritura (entradas/salidas) requiere sesión; la lectura es pública.

### Arquitectura

| Archivo | Rol |
| --- | --- |
| `src/app/inventario/page.tsx` | Server Component: dashboard, workspace, tabla y movimientos. |
| `src/components/inventory/industrial-scene.tsx` | Three.js: escena, cámara orbital, raycasting, resaltado y etiquetas. |
| `src/components/inventory/inventory-workspace.tsx` | Estado de selección, navegación por sector y layout. |
| `src/components/inventory/inventory-panel.tsx` | Panel lateral + formulario de movimientos. |
| `src/components/inventory/inventory-table.tsx` | Búsqueda y filtros del inventario. |
| `src/components/inventory/floor-plan.tsx` | Plano 2D tipo CAD (SVG) con sectores clickeables. |
| `src/lib/inventory.ts` | Queries, dashboard, transacción de stock y tipos. |
| `src/app/api/inventory/route.ts` | `GET /api/inventory`. |
| `src/app/api/inventory/movements/route.ts` | `GET` historial / `POST` movimiento. |

Three.js se usa directo (sin react-three-fiber) con `OrbitControls`. La escena se
crea una sola vez en un `useEffect`; los cambios de estado (stock, selección) se
propagan por props/refs, no recreando el canvas. El workspace también ofrece un
**Plano 2D tipo CAD** en SVG, útil como referencia rápida y como fallback si el
navegador no tiene WebGL.

### Modelo

| Tabla | Rol |
| --- | --- |
| `locations` | Ubicaciones físicas: depósito, estantería, máquina, área. Incluye `sector` (clave de la escena) y `site_id`. |
| `items` | SKU, nombre, categoría, unidad, `stock`, `min_stock`, `location_id`. |
| `stock_movements` | Ledger append-only: `in`/`out`, cantidad, motivo, usuario, `order_id`/`delivery_id` opcionales. |

El estado se calcula siempre en SQL:

```sql
case
  when stock <= 0 then 'out'
  when stock < min_stock then 'low'
  else 'ok'
end
```

`stock_movements.order_id` y `delivery_id` ya existen para conectar despachos y
entregas más adelante (por ejemplo, una salida automática al confirmar un
`delivery`).

### Flujo de un movimiento

1. El usuario selecciona un objeto/sector en el 3D.
2. El panel muestra los ítems de esa ubicación (o del sector si la ubicación no
   tiene ítems propios).
3. El formulario postea a `/api/inventory/movements` con sesión.
4. El handler abre una transacción: bloquea el ítem, actualiza `stock` con guard
   `stock + delta >= 0`, inserta el movimiento y commitea.
5. `router.refresh()` vuelve a traer los datos del Server Component.

Si la salida supera el stock, responde `409` y no toca nada.

### Cómo extender la planta

- **Nuevo ítem:** formulario “+ Producto” en la página de inventario (SKU,
  categoría, unidad, stock, mínimo y ubicación) o SQL directo.
- **Nueva ubicación:** insertar en `locations` con un `code` único y un `sector`.
- **Nuevo objeto 3D:** agregarlo en `industrial-scene.tsx`, asignarle
  `userData.locationCode` y registrar su punto de foco. El panel y los
  movimientos funcionan sin tocar nada más.
- **Mantener las claves de sector** (`repuestos`, `insumos`, `herramientas`,
  `maquinaria`, `recepcion`, `despacho`, `equipos`) sincronizadas entre la DB y
  la escena.

### Pendiente / próximos pasos

- Conectar `load`/`unload` de camiones con `orders` y `deliveries`.
- Vista `stock_balances` para consultar saldo por ubicación desde el ledger.
- Escaneo QR desde el celular para movimientos.
- Animaciones de camiones/robots y más detalle visual.
- Tests de la transacción de stock.

---

## 11. Origen de datos y tracking (análisis)

Preguntas abiertas del desafío: **¿de dónde nace la información?** y **¿cómo se
sigue el minuto a minuto?** Acá quedan las opciones, los supuestos y una
recomendación para el MVP. La decisión final depende de qué sistemas tenga la
empresa y de qué datos quiera exponer.

### 11.1 Origen de la información

| Fuente | Latencia | Esfuerzo | Cuándo conviene |
| --- | --- | --- | --- |
| ERP / TMS vía API | minutos | alto (credenciales, mapeo, contrato) | producción; el ERP ya es dueño de pedidos y ventanas |
| Webhooks / eventos | segundos | alto | si el TMS expone eventos de pedido, asignación y arribo |
| CSV periódico | horas / por turno | bajo | MVP, empresas sin API, backfill histórico |
| Carga manual en la app | inmediata | bajo | pedidos ad-hoc y correcciones de despacho |

**Recomendación MVP:** carga manual (ya existe `/publicar`) **+ importación CSV
idempotente**. El CSV se sube por turno desde despacho y hace upsert por `code`
(o por `external_id` si el origen es un ERP). Así la demo funciona sin depender
de una integración y el modelo queda listo para conectar el sistema real.

**Producción:** el TMS/ERP es la fuente de verdad. La app no inventa pedidos:
los sincroniza por API o eventos. El CSV queda como fallback y para backfill.

Contrato mínimo del CSV:

```text
code,customer,destination,cargo,required_tons,priority,depends_on_activity,window_start,window_end,status,vehicle_plate
```

Columnas sugeridas para cuando llegue la integración:

- `orders.external_id` — id del pedido en el ERP/TMS.
- `orders.source` — `manual` | `csv` | `tms`.
- Una tabla `data_imports` (archivo, origen, filas, errores, fecha) para auditar
  cada carga.

### 11.2 Tracking minuto a minuto

| Mecanismo | Frecuencia | Intervención humana | Costo |
| --- | --- | --- | --- |
| GPS telemático de la flota | 30–60 s | ninguna | hardware + abono |
| App del chofer con ping | 1–5 min | media (app abierta, datos) | bajo |
| Actualización manual por hitos | por evento (salió, llegó) | alta | nulo |
| Híbrido | GPS + excepciones | baja | medio |

**Recomendación:** GPS de la flota como fuente de posición y el humano solo para
excepciones (demora, rechazo de carga, cambio de ventana). Si no hay GPS, app del
chofer con ping cada 2–5 minutos. Actualizar “salió / llegó” a mano no alcanza
para responder la pregunta del desafío.

Para la hackathon alcanza con **simular pings** contra un endpoint y refrescar el
mapa cada 15–30 s. No hace falta WebSocket todavía.

**Modelo actual:** `vehicles.last_lat`, `last_lng`, `last_seen_at` guardan solo la
última posición (lectura rápida para el mapa). Si se quiere histórico o replay,
agregar una tabla append-only:

```sql
create table vehicle_positions (
  id bigserial primary key,
  vehicle_id uuid not null references vehicles (id),
  lat numeric(9, 6) not null,
  lng numeric(9, 6) not null,
  speed_kmh numeric(5, 1),
  heading smallint,
  recorded_at timestamptz not null,
  source text not null check (source in ('gps', 'driver_app', 'manual')),
  created_at timestamptz not null default now()
);

create index vehicle_positions_vehicle_time_idx
  on vehicle_positions (vehicle_id, recorded_at desc);
```

La última posición se puede mantener por trigger o por job, y conviene definir
retención (30–90 días) por costo y privacidad.

### 11.3 Implicancias para el mapa (para Javier)

- **Proveedor:** OSM + Leaflet sirve para el MVP. Si se necesita más calidad,
  evaluar MapLibre + MapTiler, Mapbox o Google Maps por costo, términos de uso y
  cobertura en Vaca Muerta. OSM tiene política de uso para producción a escala.
- **Ingesta:** `POST /api/vehicles/[id]/position` autenticado con token del
  proveedor; validar rango de coordenadas y actualizar `last_*` + insertar en
  `vehicle_positions`.
- **Refresco:** polling cada 15–30 s para el MVP; SSE o WebSocket solo si se
  necesita tiempo real real.
- **Features:** clustering, geocercas, ETA recalculada, historial/playback,
  indicador de “última señal hace X” y marcadores de sitios/pedidos.
- **Performance:** cachear últimas posiciones, no traer el histórico al mapa,
  indexar por `vehicle_id + recorded_at` y decimar puntos para polilíneas.
- **Privacidad:** la ubicación del chofer es dato personal. Definir acceso,
  retención y anonimización.
- **Fallas esperables:** cobertura intermitente, GPS sin señal, proveedor caído.
  El mapa tiene que mostrar la antigüedad del dato, no una posición “fresca”
  inventada.

### 11.4 Supuestos para la hackathon

- Los pedidos viven hoy en un ERP/TMS, pero para la demo se cargan a mano o por CSV.
- Los camiones van a tener GPS de flota; si no, app del chofer.
- Despacho y recepción definen prioridad y ventanas.
- No hay integración real con el ERP ni con el proveedor GPS en la hackathon: se
  documentan los contratos y se simulan los datos.

---

## 12. Verificación realizada

Local (build de producción + `next start`):

- `GET /` → 200 con las 3 empresas y métricas agregadas.
- `GET /empresas/andes` → 200, distribución externa · Andreani.
- `GET /empresas/andes/inventario` → 200 con 10 ítems de Andes (SKU `AND-*`).
- `GET /empresas/andes/mapa` → 200; Leaflet 1030×768 con 3 sitios y 2 camiones.
- `PATCH /api/sites/[id]` con sesión → 200 y el nombre se refleja en el mapa.
- `POST /api/sites` con sesión → 201.
- `PATCH /api/companies/[id]` con sesión → 200 (operador de distribución).
- `POST /api/items` con sesión → 201; el producto aparece en la tabla de la empresa.
- `GET /login` → 200.
- `GET /mapa` → 200 con las 3 patentes (VMB-101/102/103) y sus coordenadas.
- Toggle de tema presente y script anti-flash en el HTML.
- `GET /publicar` sin sesión → 307 a `/login`.
- `GET /publicar` con sesión → 200 y lista pedidos.
- `GET /inventario` → 200 con 24 ítems y los 7 sectores.
- `GET /api/inventory` → 200, 24 productos, 901 unidades.
- `POST /api/inventory/movements` sin sesión → 401.
- `POST /api/inventory/movements` con sesión → 201; entrada 40→42 y salida 42→40.
- Salida mayor al stock → 409 sin modificar el stock.
- Navegador headless (Chrome + WebGL/SwiftShader): canvas 3D renderizado, 7 sectores, clic en “Repuestos” abre el panel con sus ítems, toggle de modo oscuro y sin errores de consola.
- Toggle “Plano 2D”: SVG tipo CAD con 7 sectores, clic en “Maquinaria” abre su inventario.
- `GET /api/auth/get-session` → 200 JSON (no 404).
- `POST /api/auth/sign-up/email` → 200, sesión creada.
- `POST /api/orders` con sesión → 201, `created_by` = email.
- `POST /api/orders` sin sesión → 401.
- Sign-in de Javier y Matías → 200.

Producción (https://hackaton-vmb.vercel.app):

- `GET /api/auth/get-session` → 200 `null`.
- `GET /publicar` sin sesión → 307 a `/login`.
- `POST /api/orders` sin sesión → 401 JSON.
- Login de Javier con la contraseña temporal → 200.
- `GET /publicar` con sesión → 200.
- `POST /api/orders` con sesión → 201, `created_by = javierdicamillo@gmail.com`.
- Sign-out → 200 `{"success":true}`.
- `GET /inventario` → 200 con 24 productos; canvas WebGL renderizado sin errores de consola.
- `POST /api/inventory/movements` con sesión → 201; salida mayor al stock → 409.

---

## 13. Próximos pasos sugeridos

1. UI de reprogramación con comparación “protegidas vs postergadas”.
2. Endpoint de sugerencia de reprogramación (prioridad + ventana + actividad).
3. Página de turnos/traslados con conflictos y costos.
4. Vista `planned_tasks` y un único motor de reasignación.
5. Importador CSV idempotente de pedidos (`code`/`external_id`).
6. GPS real: `POST /api/vehicles/[id]/position` + tabla `vehicle_positions`.
7. Mejorar el mapa (proveedor de tiles, clustering, geocercas, sitios y pedidos).
8. Inventario 3D: conectar `load`/`unload` con `orders`/`deliveries`, vista `stock_balances` y escaneo QR.
9. Multiempresa: membresías/roles por empresa (hoy cualquier usuario logueado edita todo).
10. Completar CRUD de ítems/categorías (hoy se pueden crear; faltan editar/borrar).
11. Upload real de planos CAD a Object Storage (hoy `plan_image_url` acepta una URL).
12. Borrar sitios/camiones desde el mapa con validación de dependencias.
13. Cambio/recuperación de contraseña y verificación de email.
14. Tests de los endpoints y de las queries críticas.
