# Agent handoff — estado actual del proyecto

Documento para el próximo agente/persona que tome el repo. Explica qué hay
construido, cómo correrlo, qué decisiones se tomaron y qué falta. Para el detalle
de dominio y desafíos, leer también:

- [`docs/HANDOFF.md`](HANDOFF.md) — modelo de los desafíos, auth, datos y tracking.
- [`docs/STOCK-MONITORING.md`](STOCK-MONITORING.md) — propuesta de stock por etapas.
- [`docs/STOCK-CONTROL.md`](STOCK-CONTROL.md) — ledger, saldos, conteos y series.
- [`docs/CUSTODY.md`](CUSTODY.md) — cadena de custodia, evidencia y geocerca.
- [`docs/SECURITY.md`](SECURITY.md) — superficie de ataque y roles de plataforma.
- [`docs/EMAIL-STOCK.md`](EMAIL-STOCK.md) y
  [`docs/EMAIL-OPERATIONS.md`](EMAIL-OPERATIONS.md) — resúmenes para el equipo.

---

## 0. Última actualización (2026-12-07)

Cambios de la última tanda, ya en `main`:

1. **Marca 3D.** El tenant histórico `vmb` pasó a `3d` (nombre, patentes
   `3D-101..103`, códigos `3D-DEMO*`, plano `/plano-3d.svg`). Las URLs viejas
   `/empresas/vmb/*` redirigen. El seed es idempotente.
2. **Administrador de plataforma.** El rol vive en `neon_auth."user".role`
   (`admin`/`user`). Panel `/admin` para usuarios y empresas: crear, cambiar
   rol, contraseña, banear y eliminar. Crear empresas es solo para admin.
   Las tres cuentas del equipo son admin.
3. **Control de stock.** `inventory_balances` por ubicación y estado,
   `inventory_ledger` append-only, `items.stock` como caché, conteos cíclicos
   con causa raíz y series por unidad. Página
   `/empresas/[slug]/inventario/control`.
4. **Cadena de custodia.** `custody_transfers/lines/events` con escaneo, foto,
   firma, geocerca de 300 m y hash chain. Página `/empresas/[slug]/custodia`.
5. **Seguridad.** Escrituras con sesión, validación de UUID, headers, health sin
   infraestructura y `plan_image_url` restringido a http(s) o imagen raster en
   data URL (≤1,5 MB).
6. **Documentación.** `SECURITY.md`, `STOCK-CONTROL.md`, `CUSTODY.md` y los dos
   emails.

---

## 1. TL;DR

Aplicación **multiempresa** de logística Oil & Gas con:

- Directorio de empresas y métricas agregadas.
- Planta 3D interactiva por empresa (Three.js).
- Plano 2D tipo CAD por empresa (SVG + plano de referencia opcional).
- Inventario por empresa con movimientos y alta de productos.
- Mapa de flota editable: depósitos, destinos y camiones (Leaflet).
- Auth con Neon Auth (email + contraseña), **administrador de plataforma** y
  **roles por empresa** (owner/admin/operator/viewer) con enforcement en las
  APIs.
- **Control de stock**: saldos por ubicación/estado, ledger de doble entrada,
  conteos cíclicos con causa raíz y series por unidad.
- **Cadena de custodia**: transferencias con escaneo, foto, firma, geocerca y
  eventos encadenados por hash.
- Pedidos por empresa, GPS con histórico/recorrido, auto-refresh y cambio de
  contraseña.
- Estética industrial (Space Grotesk + IBM Plex Mono, naranja/grafito).
- Deploy en Vercel + Neon Postgres.

**Producción:** https://hackaton-vmb.vercel.app

---

## 2. Infraestructura

| Pieza | Dato |
| --- | --- |
| Repo | `github.com/Guillef33/hackaton-vmb` (branch `main`) |
| Vercel | proyecto `hackaton-vmb`, team `guillef33s-projects`, Framework Preset **Next.js**, Node 26.x |
| Dominio | `hackaton-vmb.vercel.app` (producción pública; previews con SSO) |
| Neon | proyecto `sweet-dream-41746352`, branch `main`, DB `neondb` |
| Neon Auth | AWS us-east-2, Better Auth managed |
| Node local | 22.19.0 (la app funciona; `neon skills` pide ≥ 22.20) |

**No commitear** `.env.local`, `.neon` ni secretos. `.env.example` documenta las
variables.

### Variables

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Pooled, app. |
| `DATABASE_URL_UNPOOLED` | Directa, migraciones. |
| `NEON_BRANCH` | Informativa. |
| `NEON_AUTH_BASE_URL` | Neon Auth de la branch. |
| `NEON_AUTH_COOKIE_SECRET` | Secreto de cookies (32+ chars, `openssl rand -base64 32`). |

En Vercel están cargadas todas. Si se recrea el proyecto, revisar **Framework
Preset = Next.js**; si queda `Other`, Vercel sirve `public/` y todo da 404.

---

## 3. Stack y dependencias

- **Next.js 16.5** (App Router, Cache Components, Turbopack, Partial Prerender).
- **React 19.3**, **Tailwind 4**.
- **Postgres** con `pg` + `attachDatabasePool` de `@vercel/functions`.
- **Neon Auth** (`@neon/auth`).
- **Three.js 0.187** para la planta 3D.
- **Leaflet 1.9** para el mapa (sin `react-leaflet`).
- **OpenStreetMap** como tiles.
- Tipografías: `Space_Grotesk` + `IBM_Plex_Mono` (`next/font/google`).

No agregar R3F ni react-leaflet: se probaron y se resolvió con implementaciones
imperativas más estables.

---

## 4. Mapa del repo

```
db/schema.sql                     Schema idempotente + seeds multiempresa
scripts/db-migrate.mjs            Aplica schema con DATABASE_URL_UNPOOLED
public/plano-3d.svg              Plano demo para 3D

src/lib/db.ts                     Pool singleton + attachDatabasePool
src/lib/companies.ts              Empresas, stats, creación con planta base
src/lib/members.ts                Roles y membresías por empresa
src/lib/map.ts                    Sitios y camiones para el mapa
src/lib/inventory.ts              Ítems, ubicaciones, dashboard, movimientos
src/lib/orders.ts                 Pedidos (legacy, por ahora 3D)
src/lib/auth/{server,client}.ts   Neon Auth server/browser
src/lib/shipments.ts              Demo legacy

src/proxy.ts                      Middleware de sesión (NO en la raíz)

src/app/page.tsx                  Home: directorio de empresas
src/app/empresas/[slug]/page.tsx           Resumen de empresa
src/app/empresas/[slug]/inventario/page.tsx  Planta 3D + stock
src/app/empresas/[slug]/mapa/page.tsx      Mapa editable
src/app/login/page.tsx            Login / registro (soporta ?next=)
src/app/publicar/page.tsx         Pedidos (legacy, default 3D)
src/app/mapa/page.tsx             Redirect a /empresas/3d/mapa
src/app/inventario/page.tsx       Redirect a /empresas/3d/inventario

src/components/companies/         Cards, header/tabs, settings, create, members
src/components/inventory/         Escena 3D, plano 2D, panel, tabla, alta/edición
src/components/map/               Mapa Leaflet, workspace, editor
src/components/auto-refresh.tsx   Polling de 20s para stock/mapa
src/components/theme-toggle.tsx   Modo claro/oscuro
scripts/smoke.mjs                 Smoke test de rutas públicas + 401
src/app/api/...                   Auth, companies, sites, vehicles, items,
                                  inventory, movements, orders, shipments
```

---

## 5. Modelo de datos

### Multiempresa

- `companies`: `slug`, `name`, `industry`, `description`,
  `distribution_mode` (`own`/`external`/`hybrid`), `distribution_provider`,
  `accent_color`, `plan_image_url`, `created_by`.
- **Todas** las tablas operativas tienen `company_id`:
  `sites`, `vehicles`, `orders`, `deliveries`, `workers`, `shifts`,
  `transfers`, `locations`, `items`, `stock_movements`.
- `default_company_id()` (SQL) devuelve 3D y se usa como default/backfill.
- Unicidad **por empresa**: `sites(company_id, name)`,
  `vehicles(company_id, plate)`, `locations(company_id, code)`.
  `items.sku` es único global.

### Operación

| Tabla | Rol |
| --- | --- |
| `sites` | Base, yacimiento, planta, depósito. `lat`/`lng`. |
| `vehicles` | Patente, capacidad, sitio actual, estado, última posición. |
| `orders` | Pedido con prioridad, ventana, actividad dependiente. |
| `deliveries` | Pedido ↔ vehículo, ETA, demora, `replanned_from_id`. |
| `workers` / `shifts` / `transfers` | Dotación, turnos y traslados. |

### Stock

| Tabla | Rol |
| --- | --- |
| `locations` | Depósitos, racks, máquinas, áreas. `sector` mapea a la escena 3D. |
| `items` | SKU, categoría, unidad, `stock`, `min_stock`, ubicación. |
| `stock_movements` | Log legado `in`/`out` que alimenta la lista de últimos movimientos. |
| `inventory_balances` | Fuente de verdad: cantidad por empresa, ítem, ubicación y estado (`available`/`reserved`/`in_transit`/`in_custody`/`blocked`). |
| `inventory_ledger` | Libro append-only de doble entrada (origen y destino) con motivo y referencia. |
| `count_sessions` / `count_lines` | Conteo cíclico: snapshot, contado, diferencia y causa. |
| `stock_units` | Series por unidad, con ubicación y estado. No altera cantidades. |
| `custody_transfers` / `custody_lines` / `custody_events` | Cadena de custodia con evidencia, geocerca y hash chain. |
| `company_members` | `user_id`, `email`, rol. Bootstrap: usuarios existentes quedan owners de las empresas seed. |
| `vehicle_positions` | Histórico GPS: lat/lng, velocidad, heading, fuente, timestamp. |

`items.stock` es un **caché** del total y lo mantiene `moveStockTx()` en la misma
transacción que el ledger. La verdad son los saldos por ubicación/estado. El
detalle está en [`STOCK-CONTROL.md`](STOCK-CONTROL.md).

### Seeds

- **3D**: 5 sitios, 3 vehículos, 24 ítems.
- **Andes**: 3 sitios, 2 vehículos, 10 ítems, distribución externa (Andreani).
- **Patagonia**: 3 sitios, 2 vehículos, 9 ítems, distribución mixta.
- Cada empresa tiene 10 ubicaciones de planta (7 sectores + racks/depósitos).

`npm run db:migrate` es idempotente. No corre en el build de Vercel.

---

## 6. Auth

- **Neon Auth managed** (Better Auth). `neon.ts` tiene `auth: true`.
- Archivos:
  - `src/lib/auth/server.ts` → `createNeonAuth`.
  - `src/lib/auth/client.ts` → `createAuthClient()`.
  - `src/app/api/auth/[...path]/route.ts` → proxy.
  - `src/proxy.ts` → middleware.
- Público: `/`, `/login`, `/empresas`, `GET /api/health`, `/api/auth/*`,
  `/api/inventory`, `/api/inventory/movements`, `/api/orders`, `/api/sites`,
  `/api/vehicles`, `/api/companies`, `/api/items`, `/api/shipments`.
  Las APIs públicas en middleware validan sesión en el handler para devolver
  **401 JSON** (no redirect). `POST /api/shipments` ya exige sesión.
- `src/proxy.ts` debe estar dentro de `src/` (en la raíz Next no lo tomaba).
- El matcher excluye archivos con punto (`.*\\..*`) para servir el SVG del plano.
- Login soporta `?next=/ruta` y vuelve ahí después de autenticar.
- Cuentas del equipo (sin contraseñas acá): `guillef33@gmail.com`,
  `javierdicamillo@gmail.com`, `matiasoseroff@gmail.com`. Las tres son
  **administradoras de plataforma** (`role = 'admin'`) y owners de las empresas
  seed. Requieren re-login para que el rol viaje en la cookie de sesión.
- **Seguridad:** ver [`SECURITY.md`](SECURITY.md). Membresías/roles y admin de
  plataforma ya existen y se validan en las APIs; quedan pendientes el rol de
  base de datos con privilegios mínimos, RLS con claims por request y rate
  limiting.

---

## 7. Rutas y flujos

| Ruta | Acceso | Función |
| --- | --- | --- |
| `/` | Público | Directorio de empresas; alta solo para admin de plataforma. |
| `/admin` | Admin de plataforma | Usuarios, empresas, roles y contraseñas. |
| `/empresas/[slug]` | Público | Resumen, distribución, plano, ubicaciones. |
| `/empresas/[slug]/inventario` | Público | Planta 3D/2D, dashboard, tabla, alta de producto. |
| `/empresas/[slug]/inventario/control` | Sesión + membresía | Saldos, conteos y series. |
| `/empresas/[slug]/custodia` | Sesión + membresía | Transferencias y cadena de custodia. |
| `/empresas/[slug]/mapa` | Público | Mapa; edición con sesión y roles. |
| `/empresas/[slug]/publicar` | Sesión + operador | Pedidos de esa empresa. |
| `/cuenta` | Sesión | Cambio de contraseña. |
| `/login` | Público | Ingreso/registro. |
| `/publicar` | Público | Redirect a `/empresas/3d/publicar`. |
| `/mapa`, `/inventario` | Público | Redirect a 3D. |

### Crear empresa

`POST /api/companies` (solo admin de plataforma) inserta la empresa + un sitio
“Base principal” + las 10 ubicaciones estándar + la membresía `owner` del
creador, en una transacción. No crea ítems.

### Control de stock

- Balances por ubicación/estado en `inventory_balances`; ledger append-only en
  `inventory_ledger`. `items.stock` es caché y nunca se edita a mano.
- `POST /api/inventory/transfers` mueve stock con reglas de saldo.
- Conteos: `POST /api/inventory/counts`, líneas y cierre con ajuste.
- Series: `GET/POST /api/items/[id]/units`, `PATCH /api/units/[id]`.
- Detalle: [`STOCK-CONTROL.md`](STOCK-CONTROL.md).

### Cadena de custodia

- `draft → in_transit → received/disputed`, con escaneo, foto, firma,
  geolocalización y contraparte nombrada.
- Geocerca de 300 m (`CUSTODY_GEOFENCE_METERS`); excepción solo owner/admin.
- Eventos append-only encadenados por hash.
- Mueve stock: disponible → en tránsito al cargar; tránsito → disponible al
  recibir; faltante → bloqueado.
- Detalle: [`CUSTODY.md`](CUSTODY.md).

### Administración de plataforma

- Rol en `neon_auth."user".role`: `admin` (superadmin) o `user`.
- `/admin` gestiona usuarios y empresas; `POST /api/companies` es solo admin.
- `getMembership()` devuelve `owner` para un admin de plataforma, así opera
  cualquier empresa sin membresía.
- Detalle: [`SECURITY.md`](SECURITY.md).

### Crear / editar producto

- `POST /api/items` (auth + operador) crea SKU con categoría, unidad, stock,
  mínimo y ubicación.
- `PATCH /api/items/[id]` edita nombre, categoría, unidad, mínimo, descripción y
  ubicación.
- `DELETE /api/items/[id]` borra solo si no tiene movimientos.
- UI: “+ Producto” y “Editar” en la tabla del inventario.

### Pedidos por empresa

`/empresas/[slug]/publicar` requiere sesión y rol operador/admin/owner. El
`POST /api/orders` exige `company_id`, valida membresía y que el sitio destino
pertenezca a la empresa. `/publicar` redirige a 3D.

### Roles

`owner` y `admin` administran empresa y equipo; `operator` edita stock, sitios,
camiones y pedidos; `viewer` solo lectura. Las APIs de escritura chequean
`canEditCompany`/`canAdminCompany`. El equipo se gestiona desde el resumen de la
empresa (agregar por email; el usuario debe existir en Neon Auth).

### Movimientos de stock

`POST /api/inventory/movements` (auth):
1. `select ... for update` del ítem.
2. `update items set stock = stock + delta where stock + delta >= 0`.
3. `insert stock_movements` con `company_id` derivado del ítem.
4. `409` si no alcanza; rollback total.

La UI hace `router.refresh()` después de mover.

---

## 8. Mapa editable

- `src/components/map/fleet-map.tsx` — **Leaflet puro**, sin react-leaflet.
  - Mapa creado una vez en `useEffect`; cleanup `map.remove()`.
  - Marcadores en un `LayerGroup`; se reconstruyen cuando cambian
    `sites`/`vehicles`/`editing`.
  - Handlers en un ref para no reconstruir en cada render.
  - `fitBounds` una sola vez (`didFitRef`).
  - `invalidateSize()` a los 100 ms.
- `map-workspace.tsx` — layout 360px + mapa, modo edición, listas y alta.
- `map-editor.tsx` — formulario de sitio/camión; `POST`/`PATCH`.
- Iconos: `divIcon` con letra (B/Y/P/D) y camión “T” por estado.
- Mapa a **70vh** (mín. 540px), no un recuadro chico.
- APIs: `POST/PATCH/DELETE /api/sites[/id]`, `/api/vehicles[/id]`.
- Drag de marcador → PATCH lat/lng → `router.refresh()`.
- **GPS:** `POST /api/vehicles/[id]/position` inserta en `vehicle_positions` y
  actualiza última posición; `GET` devuelve el histórico. Botón “Ver recorrido”
  dibuja la polilínea.
- `AutoRefresh` refresca cada 20 s (solo con la pestaña visible).
- Borrar sitio/camión valida dependencias (409 si tienen referencias).
- **Bug histórico resuelto:** react-leaflet 5 rompía al volver al mapa
  (`Map container is being reused`). No volver a introducirlo.

Pendiente en el mapa: clustering, geocercas visuales, historial de rutas y GPS
real. La geocerca operativa ya existe del lado de custodia (validación de
cargar/recibir), no como dibujo en el mapa.

---

## 9. Planta 3D y plano 2D

- `industrial-scene.tsx` — Three.js puro:
  - 7 sectores fijos, cámara orbital, raycasting, `BoxHelper`, sprites.
  - Etiquetas con `sizeAttenuation: false` para tamaño constante.
  - Beacons por estado del sector.
  - Vista general `(44,38,44)`; foco `+ (18,15,18)`.
- `inventory-workspace.tsx` — toggle **Vista 3D / Plano 2D**, navegación por
  sector, panel lateral.
- `floor-plan.tsx` — SVG tipo CAD, clickeable, con `backgroundUrl` opcional.
- `company.plan_image_url` se muestra como fondo (demo: `/plano-3d.svg`).
- La escena usa los códigos de sector (`REP-01`, `INS-01`, etc.) para mapear
  ubicaciones; los ítems se cargan por `company_id`.
- Limitación: los 7 sectores son una plantilla; no hay editor de geometría 3D.

---

## 10. UI / estética

- Tipografías: `Space Grotesk` (sans) + `IBM Plex Mono` (labels/datos).
- Variables en `globals.css`: fondo papel cálido / grafito, acento naranja.
- `.industrial-grid` para el hero.
- Etiquetas `font-mono uppercase tracking-[...]`.
- Cards con borde fino, barra de acento y métricas grandes.
- Dark mode por clase `.dark`; script inline antes del paint; toggle sin estado
  React (evita hydration mismatch).
- Tiles de Leaflet se invierten en dark mode.

Si se agrega una página nueva, seguir ese lenguaje: eyebrow mono, título grande,
bordes finos, sin gradientes excesivos.

---

## 11. Comandos

```bash
npm install
neon login
neon link --org-id org-solitary-butterfly-23021935 \
          --project-id sweet-dream-41746352 --branch main
neon deploy                 # Postgres + Neon Auth + envs
# agregar NEON_AUTH_COOKIE_SECRET a .env.local
npm run db:migrate
npm run dev
npm run build
npm run lint
BASE_URL=http://localhost:3000 npm run smoke
```

Deploy: push a `main` → Vercel. La migración no corre sola.

CLI útil:

```bash
vercel ls hackaton-vmb
vercel redeploy https://hackaton-vmb.vercel.app --environment production
vercel env ls --project hackaton-vmb
neon neon-auth status
```

---

## 12. Verificación rápida (para el próximo agente)

```bash
curl -s https://hackaton-vmb.vercel.app/api/health
curl -s -o /dev/null -w "%{http_code}\n" https://hackaton-vmb.vercel.app/
curl -s -o /dev/null -w "%{http_code}\n" https://hackaton-vmb.vercel.app/empresas/andes/mapa
curl -s -X POST https://hackaton-vmb.vercel.app/api/items \
  -H 'Content-Type: application/json' -d '{}'   # debe dar 401
```

Checklist:

1. `npm run build` y `npm run lint`.
2. Home con 3 empresas.
3. Andes: inventario con SKUs `AND-*`, mapa con 3 sitios + 2 camiones.
4. Login → volver al mapa vía `?next=` → aparece “Editar”.
5. Crear sitio/camión y ver que persiste.
6. Crear producto y verlo en la tabla.
7. Mover stock (entrada/salida) y ver el historial.
8. Navegar mapa → home → mapa sin errores de consola.
9. `npm run smoke` (rutas públicas + guards 401).
10. Roles: agregar/editar/quitar miembro desde el resumen; verificar 403 con un
    usuario sin membresía.
11. Pedidos: `/empresas/andes/publicar` crea un pedido con `company_id` correcto.
12. Ítems: crear, editar y borrar; con movimientos debe dar 409.
13. GPS: “Ver recorrido” dibuja la polilínea.
14. `/cuenta`: cambiar contraseña y volver a iniciar sesión.
15. Control de stock: mover entre ubicaciones, iniciar un conteo, cerrar con
    diferencia y ver el ajuste en el ledger.
16. Custodia: crear transferencia, cargar con foto/firma/geocerca y recibir.
    Probar fuera de geocerca (422) y la excepción de owner/admin.
17. `/admin`: crear usuario, cambiar rol y contraseña, eliminar una empresa de
    prueba.
18. Plano: subir una imagen ≤1,5 MB y verla en el resumen y en el plano 2D.

Para pruebas de navegador se usó Chrome headless + Playwright contra WebGL
(SwiftShader). No forma parte del repo.

---

## 13. Limitaciones y deuda técnica

1. **Bootstrap de roles:** los usuarios existentes quedaron owners de las empresas
   seed. Un usuario nuevo no ve/edita empresas hasta que lo agreguen.
2. **Plano CAD:** acepta URL http(s) o imagen raster en data URL (PNG/JPEG/WebP,
   ≤1.5 MB). SVG se rechaza a propósito. No hay Object Storage; para archivos
   grandes hace falta.
3. **Sectores 3D fijos.** No se pueden crear sectores arbitrarios con geometría.
4. **Borrar:** sitios/camiones/productos validan dependencias; no hay soft delete.
5. **Tiempo real:** polling cada 20 s, no SSE/WebSocket.
6. **`shipments`** es demo legacy; no pertenece al dominio.
7. **Tests:** solo smoke test; faltan tests unitarios/integración.
8. **OSM** tiene política de uso; para producción a escala conviene MapTiler/
   Mapbox/Google o tiles propios.
9. **`updateCompany`** en `companies.ts` quedó sin uso (el PATCH usa SQL dinámico).
10. **Auth emails** usan SMTP compartido de Neon; producción requiere SMTP propio.
11. **Recuperación de contraseña:** hay cambio autenticado, no reset por email.
12. **Clustering/geocercas** del mapa y replay avanzado siguen pendientes.
13. Algunos nombres de tablas/columnas están en inglés y textos en español; seguir
    esa convención.
14. La conexión local a Neon puede dar `ETIMEDOUT` esporádico; reintentar.

---

## 14. Roadmap priorizado

1. **Unir custodia con pedidos:** enlazar `custody_transfers` a `orders` y
   exponer las transiciones del pedido (hoy solo se crea en `pending`).
2. **Programación ABC + cron** para crear conteos cíclicos automáticamente.
3. **Escaneo real de códigos** con la cámara del navegador (`BarcodeDetector`).
4. **Clustering** y geocercas dibujadas en el mapa; replay avanzado.
5. **Offline** para custodia y conteos en campo (cola idempotente).
6. **Object Storage** para planos grandes y fotos de evidencia.
7. **Tiempo real** con SSE/WebSocket si el polling no alcanza.
8. **Tests** de integración (auth, stock, custodia, conteos, roles).
9. **Reset de contraseña por email** y verificación de email.
10. **Soft delete / auditoría** de cambios y **KPIs** exportables.
11. **Editor de planta 3D** (sectores/geometría configurables).

---

## 15. Convenciones y gotchas para agentes

1. **Leer los docs locales de Next 16** (`node_modules/next/dist/docs/`) antes de
   escribir código: esta versión tiene breaking changes.
2. `cacheComponents: true`: toda lectura de DB en un Server Component va dentro
   de `<Suspense>` y con `await io()` de `next/cache` antes de la query.
3. **`src/proxy.ts`**, no `proxy.ts` en la raíz.
4. **No usar `react-leaflet`.** Usar el mapa imperativo actual.
5. **Un solo Pool** (`src/lib/db.ts`). App = pooled; scripts = unpooled.
6. **Validar sesión en el handler**, no solo en middleware.
7. **Migraciones idempotentes** en `db/schema.sql`; correr local, nunca en build.
8. **No commitear secretos** ni `.neon`.
9. Al cambiar `neon.ts` (servicios), correr `neon deploy` y cargar envs nuevos en
   Vercel.
10. **Framework Preset = Next.js** en Vercel.
11. `neon skills` requiere Node ≥ 22.20; la app corre con 22.19.
12. Evitar `setState` síncrono dentro de `useEffect` (lint de React 19): usar
    `setTimeout` o inicialización perezosa.
13. Ref callbacks / Leaflet / Three se inicializan en efectos, nunca en render.
14. El proxy excluye archivos con punto; si se agrega otro asset público, no hace
    falta tocarlo.
15. Tras cambios de datos, `router.refresh()`; no duplicar estado global.

---

## 16. Historial reciente

```
ab3b62e feat: create stock items from the company inventory
5977a33 fix: stabilize editable Leaflet map across client navigation
ce752b0 feat: add multi-company workspaces, editable map and industrial redesign
71ae206 feat: add 2D CAD-style floor plan view
a2d65cf docs: record 3D inventory verification
85541ef fix: tune 3D scene labels and camera framing
f05d3d9 feat: add 3D industrial inventory simulator with stock movements
543ff5f docs: add staged stock monitoring proposal
cc2fd92 docs: analyze data origin and vehicle tracking options
bdaf1f3 feat: add fleet map and dark mode toggle
dd802fb docs: record production auth verification
5f51940 feat: add Neon Auth, protected order publishing and challenge schema
```

---

## 17. Primeros pasos sugeridos para el próximo agente

1. `git pull` y revisar que `origin/main` sea `ab3b62e` o posterior.
2. `npm install`, verificar `.env.local`, correr `npm run db:migrate`.
3. `npm run dev` y validar home, empresa, inventario y mapa.
4. Elegir una deuda del roadmap (tests, clustering/geocercas, stock↔entregas) y
   escribir tests antes de refactorizar.
5. No romper: `npm run build`, `npm run lint` y el flujo de login → mapa.
