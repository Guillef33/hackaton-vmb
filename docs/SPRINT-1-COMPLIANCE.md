# Sprint 1 — Compliance, gate y remito digital

## Alcance

Tickets implementados:

- **LEG-01** — Motor de requisitos configurable.
- **LEG-02** — Vault documental con vencimientos.
- **LEG-03** — Gate de despacho con override auditado.
- **DAT-01** — Aislamiento por tenant y cierre de lecturas públicas.
- **DAT-02** — Abstracción de storage para evidencia.
- **FIS-01** — Remito digital con CAI del tenant.

## Qué quedó implementado

### Base de datos

Nuevas tablas en `db/schema.sql`:

- `document_types` — catálogo de 25 documentos con alcance, severidad y fuente legal.
- `rule_sets` — versión de la matriz de requisitos por empresa.
- `requirements` — requisitos por operadora, sitio, servicio o tipo de carga.
- `documents` — legajo documental con vigencia, hash, archivo y estado.
- `document_events` — auditoría de creación, verificación y baja.
- `dispatch_checks` — resultado del gate con snapshot y motivos.
- `cai_ranges` — rangos de CAI por punto de venta.
- `remitos` — remitos emitidos con numeración y QR.
- `app_files` — evidencia binaria detrás de una interfaz de storage.

Seeds:

- Un `rule_set` “Base Neuquén 2026” por empresa.
- Requisitos mínimos: RIdE, Registro Hidrocarburífero, ART, seguro de vida, RC, licencia, RTO/VTV, apto, inducción, EPP, remito, FDS y ficha de emergencia.
- Un rango de CAI de demo por empresa (`PV 1`, CAI `12345678901234`, 1–1000).

### Librerías

- `src/lib/tenant.ts` — `withTenant()` abre una transacción y setea `app.company_id` con `set_config(..., true)`.
- `src/lib/storage.ts` — `putObject`, `getObject`, `deleteObject`, hash SHA-256 y límite de 8 MB.
- `src/lib/compliance.ts` — tipos, overview, alta de documentos, requisitos, evaluación de gate y emisión de remitos.

### APIs

- `GET/POST /api/compliance/documents`
- `PATCH/DELETE /api/compliance/documents/[id]`
- `GET/POST /api/compliance/requirements`
- `GET/POST /api/compliance/gate`
- `GET/POST /api/remitos`
- `GET /api/remitos/[id]`
- `GET /api/files/[id]`

Todas validan sesión y membresía. Las mutaciones requieren rol `owner`, `admin` u `operator`.

### UI

- `/empresas/[slug]/cumplimiento` — tablas y formularios de documentos, requisitos, gate y remitos.
- `/empresas/[slug]/remitos/[id]` — remito imprimible con QR y botón “Imprimir / Guardar PDF”.
- Nueva pestaña “Cumplimiento” en el header de empresa.

## Decisiones de diseño

1. **Las reglas son datos, no código.** `requirements` tiene severidad, vigencia y fuente legal. Agregar una operadora no requiere deploy.
2. **El gate no bloquea por RUTA ni LiNTI.** Esas normas fueron eliminadas. El bloqueo se basa en licencia profesional, RTO/VTV, seguro y certificado ANSV para peligrosas.
3. **El emisor fiscal es el tenant.** La plataforma numera contra el CAI del cliente; no emite factura ni asume rol fiscal.
4. **La evidencia no vive en `custody_events`.** Los archivos nuevos van a `app_files` detrás de una interfaz. El siguiente paso es S3/R2.
5. **El remito se imprime desde el navegador.** El PDF se obtiene con “Guardar como PDF”; no se agregó un motor de PDF en este sprint.

## Seguridad y RLS

- Se agregaron políticas RLS y `FORCE ROW LEVEL SECURITY` a las tablas nuevas.
- **Limitación actual:** la conexión usa `neondb_owner`, que tiene `rolbypassrls = true`. Por eso las políticas no se aplican todavía.
- Mitigación implementada: todas las consultas del módulo usan `withTenant()` y filtran por `company_id`; además, cada endpoint valida membresía.
- Pendiente: crear un rol `app_user` sin `BYPASSRLS`, grants mínimos y una `APP_DATABASE_URL` para el pool de la aplicación.
- Se cerraron lecturas públicas de inventario, movimientos y posiciones GPS. Ahora requieren sesión y membresía.

## Cómo probar

```bash
npm run db:migrate
npm run dev
```

1. Ingresar a `/empresas/3d/cumplimiento`.
2. Cargar documentos (PDF/PNG/JPEG/WebP) para empresa, vehículo, persona o carga.
3. Crear o revisar requisitos.
4. Evaluar un despacho con vehículo, chofer y tipo de carga.
5. Emitir un remito contra el rango de CAI y abrir la vista imprimible.

Prueba realizada en el entorno local:

- 13 documentos cargados.
- Gate `ready` con legajo completo.
- Gate `blocked` con chofer sin documentos.
- Remito `R-1-00000001` emitido, con QR y CAI.
- Archivo servido con `Content-Type: application/pdf` y `Cache-Control: private, no-store`.

## Pendientes del próximo sprint

- Rol `app_user` y RLS efectivo.
- Driver S3/R2 para `app_files`.
- Edición de CUIT y domicilio de la empresa para el remito.
- UI para administrar rangos de CAI.
- Tests automatizados de gate y numeración.
- Verificación pública del QR por URL.
- Integración con ARCA/MERE en lugar de captura manual.
