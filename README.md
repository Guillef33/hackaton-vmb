# hackaton-vmb

Repositorio del equipo 3D para crear una solución de logística para el Hackatón de Vaca Muerta Build.

Base del proyecto: **Next.js 16 (App Router)** + **Neon Postgres** + **Neon Auth**, mapa con **OpenStreetMap/Leaflet**, pensada para desplegar en Vercel.

El detalle del modelo de datos, los desafíos y las convenciones para agentes está en [`docs/HANDOFF.md`](docs/HANDOFF.md). La propuesta de monitoreo de stock por etapas está en [`docs/STOCK-MONITORING.md`](docs/STOCK-MONITORING.md).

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
npm run dev
```

Si ya tenés `.neon`, alcanza con `neon env pull`.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión *pooled*. La usa la app. |
| `DATABASE_URL_UNPOOLED` | Conexión directa. Solo migraciones y dumps. |
| `NEON_BRANCH` | Rama de Neon vinculada. |
| `NEON_AUTH_BASE_URL` | URL de Neon Auth de la rama (la escribe `neon deploy`). |
| `NEON_AUTH_COOKIE_SECRET` | Secreto de cookies de sesión, 32+ caracteres. |

`.env.example` muestra el formato. `.env.local` nunca se commitea.

## Rutas

| Ruta | Acceso | Qué hace |
| --- | --- | --- |
| `/` | Público | Tablero con envíos demo. |
| `/mapa` | Público | Mapa de la flota (OpenStreetMap + Leaflet). |
| `/inventario` | Público | Planta 3D interactiva + plano 2D + inventario de almacén. |
| `/login` | Público | Ingresar o crear cuenta (email + contraseña). |
| `/publicar` | Requiere sesión | Publicar pedidos con ventana de recepción. |
| `POST /api/orders` | Requiere sesión | Crea un pedido. |
| `GET /api/health` | Público | Healthcheck de Postgres. |
| `GET/POST /api/shipments` | Público | CRUD mínimo de envíos demo. |
| `/api/auth/*` | Público | Proxy de Neon Auth. |

## Estructura

```
db/schema.sql                    Tablas + datos de ejemplo
scripts/db-migrate.mjs           Aplica el schema con la conexión directa
src/lib/db.ts                    Pool de pg + attachDatabasePool (Vercel)
src/lib/orders.ts                Acceso a pedidos y sitios
src/lib/fleet.ts                 Posiciones de la flota para el mapa
src/lib/inventory.ts             Inventario, ubicaciones y movimientos
src/lib/auth/server.ts           createNeonAuth (servidor)
src/lib/auth/client.ts           createAuthClient (browser)
src/app/mapa/page.tsx            Mapa de camiones
src/app/inventario/page.tsx      Planta 3D + dashboard de stock
src/components/inventory/        Escena Three.js, panel y tabla
src/app/login/page.tsx           Login / registro
src/app/publicar/page.tsx        Formulario protegido de pedidos
src/app/api/auth/[...path]/      Proxy de Neon Auth
src/app/api/orders/route.ts      POST de pedidos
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
