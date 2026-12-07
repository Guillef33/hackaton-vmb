# Cadena de custodia

La visibilidad dice **dónde** está un bulto. La custodia dice **quién responde**
por él. Esta implementación agrega lo segundo: cada traspaso exige evidencia,
queda asociado a un responsable y se registra en una cadena inmutable.

Página: `/empresas/[slug]/custodia` y `/empresas/[slug]/custodia/[id]`
(requiere sesión + membresía; escritura para operator o superior).

## Ciclo de vida

```
draft ──load──> in_transit ──receive──> received
                    │                      │
                    └──────dispute─────────┘
                              │
                              v
                          disputed
```

| Estado | Qué significa | Quién responde |
| --- | --- | --- |
| `draft` | Documento creado, todavía en el depósito | La empresa creadora |
| `in_transit` | Cargado con evidencia, en poder del transporte | Chofer / transportista |
| `received` | Recibido con evidencia y sin diferencias | Receptor |
| `disputed` | Hay diferencia o reclamo abierto | Queda registrado, no se cierra |

Un traspaso no se puede saltar: `load` solo desde `draft`, `receive` solo desde
`in_transit`. El cierre no es un botón de "ok": es un evento con evidencia.

## Evidencia por traspaso

Cada evento de carga o recepción exige, del lado del servidor:

1. **Escaneo del código** de cada línea. El código se genera al crear la
   transferencia (`CUS-XXXXXX-01`, `-02`, …) y debe coincidir exactamente.
2. **Foto** de la evidencia (cámara del tablet/celular, comprimida en el
   cliente a JPEG ~1000 px).
3. **Firma** dibujada en pantalla por la contraparte.
4. **Ubicación** del dispositivo dentro de la geocerca del sitio.
5. **Nombre y rol** de quien opera y de la contraparte.

Si falta cualquiera de los cinco, la API responde 400 y no registra nada.

## Geocerca como control

- Se resuelve el sitio de la ubicación (`locations.site_id → sites.lat/lng`).
- Radio por defecto: **300 m** (`CUSTODY_GEOFENCE_METERS`).
- Cargar valida contra el sitio de origen; recibir, contra el de destino.
- Fuera de la zona la API responde **422** y no cierra el traspaso.
- Solo `owner`/`admin` pueden autorizar una excepción, y queda escrita en el
  evento (`geofence_override_reason`).
- Si el sitio no tiene coordenadas, no hay geocerca posible: se registra
  `geofence_ok = null`. Cargá lat/lng en los sitios para que el control exista.

## Recuperabilidad

Los eventos son **append-only** y se encadenan por hash:

```
hash_n = sha256( hash_{n-1} | payload_n )
```

`payload_n` incluye acción, actor, contraparte, coordenadas, distancia, líneas y
timestamp. Si alguien altera un evento, el hash deja de cerrar. No hay endpoint
de edición ni de borrado. Eso es lo que hace que el registro sirva en un
reclamo: se puede reconstruir quién tenía el bulto y cuándo.

## Integración con el ledger

La custodia mueve stock de verdad, no solo documentos:

- **Carga:** `origen/available → origen/in_transit` por cada línea.
- **Recepción:** `origen/in_transit → destino/available`.
- **Faltante:** `origen/in_transit → origen/blocked` con motivo
  `custodia:faltante`. El bulto no desaparece: queda bloqueado y en disputa.

Si la recepción tiene cualquier diferencia, la transferencia pasa a `disputed`
automáticamente.

## Modelo de datos

| Tabla | Rol |
| --- | --- |
| `custody_transfers` | Documento: recorrido, chofer, vehículo, precinto, estado, custodio actual |
| `custody_lines` | Bultos: código escaneable, cantidad declarada/cargada/recibida, diferencia |
| `custody_events` | Evidencia append-only con hash, foto, firma, geocerca y responsables |

## API

| Método | Ruta | Qué hace |
| --- | --- | --- |
| `GET` | `/api/custody/transfers?companyId=` | Lista transferencias |
| `POST` | `/api/custody/transfers` | Crea el documento y genera códigos |
| `GET` | `/api/custody/transfers/[id]` | Detalle con líneas y eventos |
| `POST` | `/api/custody/transfers/[id]/events` | Registra `load`, `receive` o `dispute` |

## Uso en tablet

La página de detalle está pensada para tablet/celular:

- `input type="file" capture="environment"` abre la cámara trasera.
- La firma se dibuja con pointer events (dedo o mouse).
- `navigator.geolocation` captura la posición con alta precisión.
- Botones grandes por acción y estado visible del responsable actual.

No es una app nativa: es la web responsive. Para uso intensivo en campo falta
PWA instalable y cola offline (ver pendientes).

## Pendientes

1. **Offline real.** Hoy si se corta la conexión en el yacimiento no se puede
   registrar. Falta service worker + cola idempotente por `client_event_id`.
2. **OTP al receptor.** FarEye usa OTP además de la firma. Agregar código de 6
   dígitos enviado al receptor para confirmar identidad.
3. **Custodia a nivel unidad.** Hoy es por línea (SKU + cantidad). Falta atar
   `stock_units` a la línea para saber qué serie exacta viaja.
4. **Custodia entre empresas.** `company_id` es una sola: falta separar dueño
   del stock y custodio de la ubicación.
5. **Evidencia en object storage.** Las fotos se guardan como data URL en
   Postgres (tope ~900 KB por foto). Para producción: S3/R2 con URL firmada y
   retención.
6. **Firma con valor legal.** Hoy es una firma dibujada. Para Argentina, una
   firma electrónica con validez probatoria requiere Ley 25.506 y un proveedor
   certificado; esto es evidencia operativa, no firma digital.
7. **Notificaciones.** Avisar al receptor cuando el camión sale y al emisor
   cuando se recibe o se disputa.
8. **RLS** en las tres tablas nuevas.
