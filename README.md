# hackaton-vmb

Repositorio del equipo 3D para crear una solución de logística para el Hackatón de Vaca Muerta Build.

Base del proyecto **multiempresa**: **Next.js 16 (App Router)** + **Neon Postgres** + **Neon Auth**, mapa con **OpenStreetMap/Leaflet** y plantas 3D con **Three.js**, pensada para desplegar en Vercel.

**Estado actual del código y guía para el próximo agente:** [`docs/AGENT-HANDOFF.md`](docs/AGENT-HANDOFF.md).

El detalle del modelo de datos, los desafíos y las convenciones está en [`docs/HANDOFF.md`](docs/HANDOFF.md). La propuesta de monitoreo de stock por etapas está en [`docs/STOCK-MONITORING.md`](docs/STOCK-MONITORING.md).

El [visor territorial](docs/MAPAS.md) se abre en `/mapa/territorio` y desde el mapa de cada empresa.

La demo del **centro de distribución** — pedidos de varias fuentes, una orden consolidada y pallets listos para el transportista — es la home (`/`). La plataforma logística completa (empresas, plantas, stock y flota) vive en `/logistica`. El detalle y el guion de 2 minutos están en [`docs/CENTRO-DISTRIBUCION.md`](docs/CENTRO-DISTRIBUCION.md).

## Requisitos

- Node.js 22+
- Neon CLI (`npm i -g neon@latest`)

## Puesta en marcha

```bash
npm install
neon login                     # solo la primera vez
neon link --org-id <org-id> --project-id <project-id> --branch main
neon deploy                    # provisiona Postgres + Neon Auth y trae envs
# Agregar NEON_AUTH_COOKIE_SECRET a .env.local (openssl rand -base64 32)
npm run db:migrate             # crea tablas y carga datos de ejemplo
npm run db:seed-demo           # datos de demo: legajo, viajes, remitos y field tickets
npm run dev
```

Si ya tenés `.neon`, alcanza con `neon env pull`.

## Comandos

```bash
npm run dev
npm run build
npm run lint
BASE_URL=http://localhost:3000 npm run smoke
npm run db:migrate
npm run db:seed-demo
```

Roles por empresa: `owner`, `admin`, `operator`, `viewer`. El creador queda como
owner; los miembros se agregan por email desde el resumen de la empresa.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión *pooled*. La usa la app. |
| `DATABASE_URL_UNPOOLED` | Conexión directa. Solo migraciones y dumps. |
| `NEON_BRANCH` | Rama de Neon vinculada. |
| `NEON_AUTH_BASE_URL` | URL de Neon Auth de la rama (la escribe `neon deploy`). |
| `NEON_AUTH_COOKIE_SECRET` | Secreto de cookies de sesión, 32+ caracteres. |

`.env.example` muestra el formato. `.env.local` nunca se commitea.

## Documentación

- `docs/PRODUCT-DEFINITION.md` — qué es el producto, filtro de tickets y método de limpieza.
- `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md` — marco legal y local.
- `docs/BACKLOG-COMPLIANCE-NEUQUEN.md` — backlog por categorías y dependencias.
- `docs/SPRINT-1-COMPLIANCE.md` — implementación del primer sprint.

## Demo

El seed de demo (`npm run db:seed-demo`) carga sobre la empresa `3d` los cuatro
estados que hay que mostrar:

| Viaje | Estado | Qué muestra |
| --- | --- | --- |
| `V-0001` | Cerrado | Gate listo, remito con CAI, field ticket conformado con 2 h de espera. |
| `V-0002` | Documentación pendiente | RTO y licencia vencidas: el gate bloquea. |
| `V-0003` | Listo | Advertencia por F931 por vencer. |
| `V-0004` | Despachado | Excepción auditada, custodia en tránsito y field ticket pendiente. |

Recorrido sugerido: `/empresas/3d/viajes` → `V-0004` → `barrera` → remito → QR.

## Rutas

| Ruta | Acceso | Qué hace |
| --- | --- | --- |
| `/` | Público | Directorio de empresas con métricas y estado de stock. |
| `/empresas/[slug]` | Público | Resumen, distribución y plano de una empresa. |
| `/empresas/[slug]/inventario` | Público | Planta 3D + plano 2D + inventario de esa empresa. |
| `/empresas/[slug]/inventario/control` | Sesión + membresía | Saldos, conteos y series. |
| `/empresas/[slug]/custodia` | Sesión + membresía | Transferencias y cadena de custodia. |
| `/empresas/[slug]/cumplimiento` | Sesión + membresía | Legajo documental, requisitos, gate de despacho y remitos. |
| `/empresas/[slug]/viajes` | Sesión + membresía | Viajes con su estado de despacho y cobro. |
| `/empresas/[slug]/viajes/[id]` | Sesión + membresía | Expediente del viaje: gate, remito, custodia, field ticket y línea de tiempo. |
| `/empresas/[slug]/barrera` | Sesión + membresía | Modo barrera: semáforo, excepción auditada y alta de viaje. |
| `/v/[code]` | Público | Verificación del remito por QR, sin sesión. |
| `/empresas/[slug]/remitos/[id]` | Sesión + membresía | Remito digital imprimible con QR y CAI. |
| `/empresas/[slug]/mapa` | Público | Sitios, camiones y recorridos; editable con sesión. |
| `/empresas/[slug]/publicar` | Sesión + operador | Publicar pedidos de esa empresa. |
| `/admin` | Admin de plataforma | Usuarios, empresas, roles y contraseñas. |
| `/cuenta` | Sesión | Cambiar contraseña. |
| `/login` | Público | Ingresar o crear cuenta (email + contraseña). |
| `/publicar` | Público | Redirect a `/empresas/3d/publicar`. |
| `POST /api/orders` | Requiere sesión | Crea un pedido. |
| `GET /api/health` | Público | Healthcheck de Postgres. |
| `GET /api/inventory?companyId=...` | Sesión + membresía | Inventario de una empresa. |
| `GET/POST /api/inventory/movements` | Sesión + membresía / POST con sesión | Historial y movimientos de stock. |
| `GET/POST /api/compliance/documents` | Sesión + membresía | Listar o cargar documentos del legajo. |
| `PATCH/DELETE /api/compliance/documents/[id]` | Sesión + operador | Verificar o eliminar un documento. |
| `GET/POST /api/compliance/requirements` | Sesión + membresía / operador | Listar o crear requisitos. |
| `GET/POST /api/compliance/gate` | Sesión + membresía | Evaluar despacho y ver últimos controles. |
| `PATCH /api/compliance/gate/[id]` | Sesión + operador | Registrar una excepción auditada sobre un despacho bloqueado. |
| `GET/POST /api/trips` | Sesión + membresía / operador | Listar o crear viajes. |
| `GET/PATCH /api/trips/[id]` | Sesión + membresía / operador | Detalle y transiciones de estado del viaje. |
| `POST /api/field-tickets` | Sesión + operador | Presentar un field ticket con ítems, espera y evidencia. |
| `PATCH /api/field-tickets/[id]` | Sesión + operador | Conformar, observar o marcar facturado. |
| `GET/POST /api/remitos` | Sesión + membresía / operador | Listar o emitir remitos contra un rango de CAI. |
| `GET /api/remitos/[id]` | Sesión + membresía | Detalle de un remito. |
| `GET /api/files/[id]?companyId=...` | Sesión + membresía | Descargar evidencia documental. |
| `POST /api/items` | Sesión + operador | Crear producto (SKU, categoría, stock, ubicación). |
| `PATCH/DELETE /api/items/[id]` | Sesión + operador | Editar o borrar producto. |
| `POST/PATCH/DELETE /api/sites`, `/api/vehicles` | Sesión + operador | Editar/borrar sitios y camiones. |
| `POST /api/vehicles/[id]/position` | Sesión + operador | Ingesta GPS (actualiza posición e histórico). |
| `GET /api/vehicles/[id]/position` | Sesión + membresía | Histórico de posiciones. |
| `POST/PATCH /api/companies` | Admin de plataforma | Crear o configurar empresas. |
| `GET /api/admin/overview` | Admin de plataforma | Usuarios y empresas. |
| `POST/PATCH/DELETE /api/admin/*` | Admin de plataforma | CRUD de usuarios y empresas. |
| `GET/POST /api/companies/[id]/members` | Sesión + admin | Ver/agregar miembros y roles. |
| `/api/auth/*` | Público | Proxy de Neon Auth. |

## Estructura

```
db/schema.sql                    Tablas + datos de ejemplo
scripts/db-migrate.mjs           Aplica el schema con la conexión directa
src/lib/db.ts                    Pool de pg + attachDatabasePool (Vercel)
src/lib/companies.ts             Empresas, métricas y creación con planta base
src/lib/orders.ts                Acceso a pedidos y sitios
src/lib/inventory.ts             Inventario, ubicaciones y movimientos (por empresa)
src/lib/compliance.ts            Legajo, requisitos, gate y remitos
src/lib/storage.ts               Evidencia documental (driver Postgres; S3/R2 pendiente)
src/lib/tenant.ts                Transacción con `app.company_id` para RLS
src/lib/map.ts                   Sitios y camiones para el mapa
src/lib/auth/server.ts           createNeonAuth (servidor)
src/lib/auth/client.ts           createAuthClient (browser)
src/app/empresas/[slug]/         Resumen, planta 3D y mapa por empresa
src/components/companies/        Cards, tabs y configuración
src/components/inventory/        Escena Three.js, plano 2D, panel y tabla
src/components/map/              Mapa editable y formulario de sitios/camiones
src/app/login/page.tsx           Login / registro
src/app/publicar/page.tsx        Formulario protegido de pedidos
src/app/api/                      Auth, inventario, empresas, sitios y vehículos
src/components/theme-toggle.tsx  Modo claro/oscuro
src/proxy.ts                     Middleware de sesión
```

## Deploy en Vercel

1. Importar el repo y verificar que **Framework Preset** sea `Next.js`.
   Si el proyecto se creó cuando el repo todavía no tenía la app, queda en `Other`
   y Vercel sirve `public/` como sitio estático: todas las rutas dan 404.
2. Cargar en *Environment Variables*: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`,
   `NEON_BRANCH`, `NEON_AUTH_BASE_URL` y `NEON_AUTH_COOKIE_SECRET`
   (mismos valores que `.env.local`).
3. Agregar el dominio de producción como trusted domain de Neon Auth:
   `neon neon-auth domain add https://<tu-dominio>`.
4. Deploy. Next.js usa Fluid compute y `attachDatabasePool` libera las conexiones
   ociosas antes de suspender la función.
5. Las migraciones se corren localmente con `npm run db:migrate`, no en el build.

## Control de stock

Saldos por ubicación y estado, conteos cíclicos con causa raíz y series por
unidad: [`docs/STOCK-CONTROL.md`](docs/STOCK-CONTROL.md).

## Cadena de custodia

Transferencias con escaneo, foto, firma, geocerca y responsables por traspaso:
[`docs/CUSTODY.md`](docs/CUSTODY.md).

## Resúmenes para el equipo

- [`docs/EMAIL-STOCK.md`](docs/EMAIL-STOCK.md): qué se implementó en gestión de
  stock.
- [`docs/EMAIL-OPERATIONS.md`](docs/EMAIL-OPERATIONS.md): operación punta a punta
  de una empresa, con roles y estados.

## Seguridad

Headers, validación de entrada, rol de base de datos con privilegios mínimos,
rate limiting y RLS: ver [`docs/SECURITY.md`](docs/SECURITY.md).
