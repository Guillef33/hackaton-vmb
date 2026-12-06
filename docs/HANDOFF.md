# Handoff — Logística VMB

Documento para el equipo y sus agentes. Explica qué está construido, cómo usarlo,
qué modelo de datos hay detrás de los dos desafíos y qué conviene hacer después.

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
| Mapa de flota (OSM + Leaflet) | Funcionando |
| Modo claro / oscuro | Funcionando |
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

- Público: `/`, `/login`, `/api/health`, `/api/shipments` y `/api/auth/*`.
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
sites ──< vehicles
  │           │
  │           └──< deliveries >── orders
  │                                │
  └──< shifts >── workers ──< transfers
```

### Tablas

| Tabla | Para qué |
| --- | --- |
| `sites` | Nodos logísticos: base, yacimiento, planta, depósito. Incluye `lat`/`lng`. |
| `vehicles` | Flota: patente, capacidad (t), sitio actual, estado y última posición conocida (`last_lat`, `last_lng`, `last_seen_at`). |
| `orders` | Pedido: cliente, destino, carga, toneladas, prioridad 1–3, actividad dependiente, ventana de recepción, estado, `created_by`. |
| `deliveries` | Asignación pedido ↔ vehículo: llegada planificada, ETA, llegada real, demora en minutos, estado, `replanned_from_id` para cadenas de reprogramación. |
| `workers` | Dotación: nombre, rol, sitio base. |
| `shifts` | Turnos: worker, sitio, inicio/fin, estado. |
| `transfers` | Traslados: worker, origen/destino, salida, minutos de viaje, costo, estado. |

`shipments` queda como tabla demo del primer setup; no forma parte del dominio
de los desafíos.

### Seeds

- 5 sitios: Neuquén, Añelo, Rincón de los Sauces, Zapala, Cutral Có.
- 3 vehículos, 3 pedidos, 3 entregas (una demorada), 3 workers, 2 turnos, 2 traslados.

`db/schema.sql` es idempotente: se puede volver a correr.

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

## 10. Verificación realizada

Local (build de producción + `next start`):

- `GET /` → 200.
- `GET /login` → 200.
- `GET /mapa` → 200 con las 3 patentes (VMB-101/102/103) y sus coordenadas.
- Toggle de tema presente y script anti-flash en el HTML.
- `GET /publicar` sin sesión → 307 a `/login`.
- `GET /publicar` con sesión → 200 y lista pedidos.
- `GET /api/auth/get-session` → 200 JSON (no 404).
- `POST /api/auth/sign-up/email` → 200, sesión creada.
- `POST /api/orders` con sesión → 201, `created_by` = email.
- `POST /api/orders` sin sesión → 401.
- Sign-in de Javier y Matías → 200.

Producción (https://hackaton-vmb.vercel.app, commit `5f51940`):

- `GET /api/auth/get-session` → 200 `null`.
- `GET /publicar` sin sesión → 307 a `/login`.
- `POST /api/orders` sin sesión → 401 JSON.
- Login de Javier con la contraseña temporal → 200.
- `GET /publicar` con sesión → 200.
- `POST /api/orders` con sesión → 201, `created_by = javierdicamillo@gmail.com`.
- Sign-out → 200 `{"success":true}`.

---

## 11. Próximos pasos sugeridos

1. UI de reprogramación con comparación “protegidas vs postergadas”.
2. Endpoint de sugerencia de reprogramación (prioridad + ventana + actividad).
3. Página de turnos/traslados con conflictos y costos.
4. Vista `planned_tasks` y un único motor de reasignación.
5. GPS real: `POST /api/vehicles/[id]/position` que actualice `last_lat/lng/last_seen_at`.
6. Mejorar el mapa (proveedor de tiles, clustering, geocercas, sitios y pedidos).
7. Cambio/recuperación de contraseña y verificación de email.
8. Tests de los endpoints y de las queries críticas.
