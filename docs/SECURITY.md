# Seguridad

Estado de la superficie de ataque y qué falta configurar fuera del código.
Stack: Next.js 16 + Neon Postgres + Neon Auth, desplegado en Vercel Hobby.

## Estado

Última revisión: commit `c4156e0`.

| Medida | Estado |
| --- | --- |
| Escritura anónima en `POST /api/shipments` | **Aplicada** |
| Validación de UUID en todos los `[id]` | **Aplicada** |
| `/api/health` sin datos de infraestructura | **Aplicada** |
| `plan_image_url` solo `http(s)` + escape CSS | **Aplicada** |
| Headers de seguridad + `X-Powered-By` apagado | **Aplicada** |
| Regresión en `npm run smoke` | **Aplicada** |
| APIs de custodia con sesión, membresía y evidencia | **Aplicada** |
| Crear empresa solo por administrador de plataforma | **Aplicada** |
| Panel admin con gestión de usuarios y empresas | **Aplicada** |
| Rol de base de datos `app_user` (sin DDL) | **Pendiente** (Neon + Vercel) |
| RLS con claims por request | **Pendiente** (fase 2) |
| Rate limiting compartido | **Pendiente** (necesita store) |
| Standard Protection + preview en rama Neon | **Pendiente** (consola Vercel) |
| Lectura pública de inventario/GPS | **Decisión de demo**, revisar con datos reales |

Los pendientes no se aplicaron porque requieren credenciales o cambian la
conexión y pueden dejar la app caída si se hacen sin coordinar el deploy.

## Modelo de amenaza

La app **no** procesa pagos, créditos, archivos subidos, videos, miniaturas ni
tiene agente de IA. Por eso quedan fuera de alcance:

- inyección NoSQL (usamos Postgres con queries parametrizadas),
- OAuth con Apple, OTP por mail, adivinación de códigos,
- webhooks de pago y de deploy,
- SSRF por descarga de URLs, bombas de descompresión, HEIF/AVIF/SVG,
- hosting público de archivos.

Eso **cambia** el día que se agregue upload de planos, import por URL, webhooks
o cualquier `fetch()` a una URL del usuario. Ahí hay que volver a este archivo.

El riesgo real hoy es más simple y más probable:

1. **Lectura cross-tenant** por un chequeo de permisos olvidado.
2. **Escritura anónima** en un endpoint sin sesión.
3. **Fuerza bruta** contra el login y las mutaciones.

## Aplicado en código

- `POST /api/shipments` exige sesión (antes era escritura anónima).
- Todos los `[id]` de las rutas validan UUID y devuelven 400 en vez de 500
  (`src/lib/validation.ts`).
- `GET /api/health` responde solo `{ status }`. No expone nombre de base,
  branch, host ni el mensaje del driver.
- `companies.plan_image_url` solo acepta `http:`/`https:` y se escapa antes de
  entrar a una declaración CSS (`cssUrl`). Mismo chequeo en el SVG del plano.
- Headers de seguridad en `next.config.ts`: HSTS, `nosniff`, `DENY`,
  `Referrer-Policy`, `Permissions-Policy` y CSP con `frame-ancestors`,
  `base-uri` y `object-src`. `poweredByHeader` apagado.
- Los secretos viven en `.env.local` / Vercel; `.env*` y `.neon` están en
  `.gitignore`.

## Roles de plataforma

Hay dos niveles, y no se mezclan:

| Nivel | Dónde vive | Qué puede |
| --- | --- | --- |
| `admin` de plataforma | `neon_auth."user".role` | CRUD de usuarios y empresas, cambiar contraseñas y roles, entrar a cualquier empresa |
| `user` (usuario empresa) | idem | Operar solo dentro de las empresas donde tiene membresía |

Los roles por empresa (`owner`/`admin`/`operator`/`viewer`) siguen en
`company_members`. Un `admin` de plataforma atraviesa los chequeos de empresa
como `owner` sin necesidad de ser miembro (`getMembership` en
`src/lib/members.ts`).

- Panel: `/admin` (solo administradores).
- Bootstrap: `db/schema.sql` promueve las cuentas del equipo
  (`guillef33@`, `javierdicamillo@` y `matiasoseroff@`) si existen.
- Para promover otra cuenta: `/admin` → rol "Administrador".
- Guardas: no se puede eliminar ni bloquear el propio usuario, y siempre debe
  quedar al menos un administrador.

La gestión de usuarios y contraseñas usa el plugin admin de Better Auth que
Neon Auth expone en `/api/auth/admin/*` (tipado en `src/lib/auth/server.ts`).

## Pendiente en Neon (hacer una vez)

### 1. Rol de aplicación con privilegios mínimos

Hoy `DATABASE_URL` conecta como `neondb_owner`: puede `DROP TABLE`, `ALTER` y
bypassea RLS. Si algún día aparece un SQLi, el daño es total. Creá un rol de
solo DML desde el SQL Editor de Neon:

```sql
create role app_user with login password '<PASSWORD_LARGA>' noinherit;

-- Base de datos real: la que figura en DATABASE_URL
grant connect on database <database> to app_user;
grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant usage, select on all sequences in schema public to app_user;
alter default privileges in schema public
  grant select, insert, update, delete on tables to app_user;

-- addCompanyMember() lee neon_auth."user"
grant usage on schema neon_auth to app_user;
grant select on neon_auth."user" to app_user;

-- Cortar consultas y transacciones colgadas
alter role app_user set statement_timeout = '5s';
alter role app_user set lock_timeout = '3s';
alter role app_user set idle_in_transaction_session_timeout = '10s';
```

Después:

1. Armá el connection string con `app_user` (misma host y `sslmode=require`).
2. Actualizá `DATABASE_URL` en Vercel (Production **y** Preview) y en
   `.env.local`.
3. `DATABASE_URL_UNPOOLED` se queda con el owner: solo lo usa `db:migrate`.
4. Verificá: `npm run build && npm run smoke`.

No se aplicó automáticamente porque cambiar el rol sin actualizar Vercel deja
la app caída.

### 2. RLS (fase 2, solo con datos reales)

Con un pool `pg` único, RLS no aporta: el owner bypassea las policies y un rol
de servicio no tiene identidad por request. Para que RLS sea real hace falta:

1. Rol sin `BYPASSRLS` (el `app_user` de arriba).
2. Inyectar el usuario en cada transacción:

```ts
await client.query("begin");
await client.query("select set_config('request.jwt.claims', $1, true)", [
  JSON.stringify({ sub: session.user.id }),
]);
// ...queries del request...
await client.query("commit");
```

3. Policies por membresía:

```sql
alter table items enable row level security;
alter table items force row level security;

create policy items_by_membership on items
  using (
    company_id in (
      select company_id from company_members
      where user_id = current_setting('request.jwt.claims', true)::json->>'sub'
    )
  );
```

Neon también expone `auth.user_id()` cuando la rama tiene Data API o
`pg_session_jwt` configurado. La variante con `current_setting` no depende de
esa extensión.

Costo: cada request necesita su propia transacción y cliente. No hacerlo con
el pool global actual.

## Pendiente en Vercel

- **Deployment Protection → Standard Protection** (gratis en Hobby). Protege
  las preview URLs, que hoy quedan abiertas.
- **Preview apuntando a una rama de Neon**, no a producción. Si no, cada PR
  escribe en la base real.
- **Firewall → Custom Rules** (gratis en todos los planes): bloquear por
  user-agent vacío, métodos raros sobre `/api/*` y países que no usás.
  DDoS mitigation e IP blocking también son gratis.
- **Rate limiting es pago (Pro).** En Hobby hay que resolverlo en la app:
  un Redis serverless con free tier (Upstash desde el Marketplace) y un
  contador por `ip + ruta` en login y mutaciones. En memoria no sirve: cada
  request puede caer en otra instancia.
- Confirmar que `NEON_AUTH_COOKIE_SECRET` tiene 32+ caracteres aleatorios y que
  no está en el repo.

## Reglas para features futuras

| Si agregás... | Antes tenés que... |
| --- | --- |
| Upload de archivos | Validar tipo real por magic bytes, límite de tamaño, y **no** procesar con librerías nativas en la misma función. |
| Import por URL | Allowlist de esquemas y hosts, bloquear IPs privadas (`10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `::1`), no seguir redirects. |
| Webhook entrante | Verificar firma HMAC con comparación en tiempo constante. |
| Agente de IA con tools | Tratar todo texto del usuario como no confiable; el agente no puede elegir URLs ni SQL. |
| Nuevo endpoint | Sesión + chequeo de empresa + validación de input. Los tres, siempre. |

## Checklist antes de mostrar la app

- [ ] `app_user` creado y `DATABASE_URL` actualizado en Vercel.
- [ ] Standard Protection activo.
- [ ] Preview usa rama de Neon.
- [ ] `npm run build` y `npm run smoke` en verde.
- [ ] Revisar que ningún endpoint nuevo quede en `publicRoutes` de `src/proxy.ts`
      sin sesión en el handler.
