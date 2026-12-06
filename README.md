# hackaton-vmb

Repositorio del equipo 3D para crear una solución de logística para el Hackatón de Vaca Muerta Build.

Base del proyecto: **Next.js 16 (App Router)** + **Neon Postgres**, pensada para desplegar en Vercel.

## Requisitos

- Node.js 22+
- Neon CLI (`npm i -g neon@latest`)

## Puesta en marcha

```bash
npm install
neon login          # solo la primera vez
neon env pull       # escribe DATABASE_URL y DATABASE_URL_UNPOOLED en .env.local
npm run db:migrate  # crea la tabla shipments y carga datos de ejemplo
npm run dev
```

`neon env pull` requiere el proyecto ya vinculado (`.neon`). Si clonás el repo sin `.neon`:

```bash
neon link --org-id <org-id> --project-id <project-id> --branch main
```

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión *pooled*. La usa la app. |
| `DATABASE_URL_UNPOOLED` | Conexión directa. Solo migraciones y dumps. |
| `NEON_BRANCH` | Rama de Neon vinculada. |

`.env.example` muestra el formato. `.env.local` nunca se commitea.

## Estructura

```
db/schema.sql              Tabla shipments + datos de ejemplo
scripts/db-migrate.mjs     Aplica el schema con la conexión directa
src/lib/db.ts              Pool de pg + attachDatabasePool (Vercel Fluid compute)
src/lib/shipments.ts       Acceso a datos de envíos
src/app/page.tsx           Dashboard con listado de envíos
src/app/api/health/route.ts      GET  /api/health
src/app/api/shipments/route.ts   GET  /api/shipments
                                 POST /api/shipments
```

## API

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/shipments
curl -X POST http://localhost:3000/api/shipments \
  -H 'Content-Type: application/json' \
  -d '{"origin":"Añelo","destination":"Cutral Có","cargo":"Tubería","status":"pending"}'
```

Estados válidos: `pending`, `in_transit`, `delivered`, `cancelled`.

## Deploy en Vercel

1. Importar el repo en Vercel y verificar que **Framework Preset** sea `Next.js`.
   Si el proyecto se creó cuando el repo todavía no tenía la app, queda en `Other`
   y Vercel sirve `public/` como sitio estático: todas las rutas dan 404.
2. Cargar en *Environment Variables*: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` y `NEON_BRANCH`
   (mismos valores que `.env.local`).
3. Deploy. Next.js usa Fluid compute por defecto y `attachDatabasePool` libera las
   conexiones ociosas antes de suspender la función.
4. Las migraciones se corren localmente con `npm run db:migrate`, no en el build.
