# TrazaX Voice: asistente de voz hands-free para el depósito

## Demo desde el teléfono y VPS

La página principal **https://trazapozo.tech/** proyecta los pedidos recibidos y sus confirmaciones de voz en vivo. El teléfono usa **https://trazapozo.tech/voz/**. Ambos leen el mismo escenario de presentación. Ver el [guion de dos intervenciones](../docs/DEMO-VOZ-PRESENTACION.md).

Después de activar el micrófono una vez, decir **«OK TrazaX, requiero cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente»** y luego **«Sí, confirmo el pedido»**. El navegador continúa escuchando la frase de activación mientras la página permanece abierta; las confirmaciones y correcciones se aceptan durante el turno, sin repetirla.

La versión web se publica en **`https://trazapozo.tech/voz/`**. Utiliza reconocimiento de voz en español y síntesis del navegador; **no requiere tener creado un agente de ElevenLabs**. El teléfono envía el texto reconocido al backend de la VPS, que valida el dataset y devuelve disponibilidad, borrador, confirmación y plan de preparación. El navegador lee `mensaje_voz` y vuelve a escuchar al terminar.

1. Abrir `/voz/` en Chrome del teléfono.
2. Tocar **Iniciar conversación**, permitir micrófono y decir: «¿Cuántas bridas tres hay?».
3. Decir: «Necesito cuatro kits de contención doce y dos eslingas tres para Loma Campana urgente».
4. Revisar o escuchar el plan y decir **confirmo**. Solo entonces se reserva stock operativo.
5. Decir **listo** para avanzar por las paradas. El botón **Detener** interrumpe escucha y voz.

El reconocimiento puede utilizar el servicio de voz del navegador y requiere conexión. Para el demo, mantener la página abierta; solicita mantener encendida la pantalla cuando el dispositivo lo permite. Las frases soportadas son consultas, pedidos, cantidades/variantes, correcciones, confirmación, cancelación y preparación; no es un asistente general. El plan es un recorrido de picking basado en pasillos y ubicaciones del dataset, no una asignación óptima de camiones o ruta vial.

La pantalla identifica los datos como simulados. El dataset permanece en solo lectura; la actividad de voz se registra en `/var/lib/trazax-voice/ops.sqlite`. La sesión del navegador se guarda en una cookie firmada, HttpOnly y restringida al mismo origen; la clave de las herramientas de ElevenLabs no se envía al teléfono. Las solicitudes llevan un identificador para que un reintento de red no duplique el pedido. Los pendientes ambiguos se conservan y bloquean la confirmación.

### Desplegar sobre la VPS actual

Desde la raíz del repositorio en el servidor:

```bash
bash trazax-voice/deploy/install_existing_vps.sh /srv/trazapozo-app/repo trazapozo.tech
```

El instalador crea el servicio `trazax-voice` en `127.0.0.1:8000`, agrega únicamente `/voz` al Caddy existente, valida la configuración antes de recargar y conserva una copia previa. El sitio principal, `/demo` y el directorio mantienen sus rutas. Si el checkout principal restringe acceso al usuario de voz, copia el dataset a `/opt/trazax-voice/data/dispatch.sqlite` con lectura para el grupo del servicio, sin ampliar los permisos del checkout. Genera secretos independientes en `/etc/trazax-voice.env`, con permisos de solo lectura para root; no los imprime ni los incorpora a Git.

Comprobar:

```bash
curl https://trazapozo.tech/voz/health
systemctl status trazax-voice
```

Para conectar ElevenLabs más adelante, crear el agente con el prompt de este directorio y configurar sus herramientas con base URL **`https://trazapozo.tech/voz`**. La clave compartida se toma del entorno privado del servidor. El modo navegador funciona de forma independiente.

### API web de demostración

- `POST /api/session`: crea o reanuda la sesión y establece la cookie.
- `POST /api/message`: recibe `{ "texto": "...", "request_id": "uuid-unico" }`, interpreta la frase y devuelve el mismo sobre de respuesta de las herramientas.
- `GET /api/conversation`: consulta la última respuesta de esa sesión.

Estas rutas se exponen bajo `/voz` en producción. La API web de demostración solo opera sobre pedidos sintéticos del demo y no usa las credenciales del sitio principal. Las herramientas `/tools/*` siguen requiriendo `X-TrazaX-Key`.

---

El operario habla con un agente de **ElevenLabs**. El agente llama por HTTPS a **5 Server Tools** en el VPS. El VPS valida contra el dataset `dispatch.sqlite` del hackathon, decide y devuelve un `mensaje_voz` listo para leer en voz alta.

```
 Operario 🎧 ──voz──▶ ElevenLabs Agent (STT → LLM → TTS)
                          │  POST /tools/<tool>  (JSON + X-TrazaX-Key)
                          ▼
              VPS · Caddy (HTTPS) → FastAPI (1 worker)
              ├─ resolver.py  Smart Orders: texto hablado → SKU (difuso, sinónimos, "a p siete")
              ├─ engine.py    Smart Stock: disponible = físico + ajustes − comprometido
              │               Smart Warehouse: recorrido serpentina + picking guiado
              ├─ adapter.py   ÚNICO archivo que conoce el esquema del dataset (solo lectura)
              └─ store.py     ops.sqlite: pedidos de voz, reservas, ajustes, auditoría
                          │
                          ▼  { ok, estado, mensaje_voz, siguiente_paso, pedido, pendientes, datos }
              ElevenLabs lee mensaje_voz → el operario confirma o corrige
```

**Decisiones clave**
- **El servidor redacta la frase hablada.** El LLM no tiene que interpretar JSON ni inventar números. Solo lee `mensaje_voz` y sigue `siguiente_paso`.
- **El dataset no se toca.** Se abre en modo solo lectura. Reservas, faltantes y pedidos se guardan en `ops.sqlite`.
- **No hace falta recordar el número de pedido.** ElevenLabs inyecta `system__conversation_id` en cada llamada y el servidor usa el pedido abierto de esa conversación.
- **Idempotencia.** Si `crear_pedido` llega dos veces en la misma conversación, reemplaza el borrador anterior.
- **El stock se revalida al confirmar.** Entre el borrador y el "sí" el stock pudo cambiar, así que se vuelve a chequear.
- **Los errores devuelven HTTP 200 con `ok:false` y un mensaje hablable.** Solo una clave inválida devuelve 401.

## 1. Contrato JSON

### Request (ejemplo `crear_pedido`)
```json
{
  "items": [{"producto": "kit de contención 12", "cantidad": 4},
            {"producto": "eslinga 3", "cantidad": 2}],
  "destino": "Pozo Loma Campana",
  "prioridad": "urgente",
  "operario_id": "OP-07",
  "conversation_id": "conv_abc123"
}
```
`items` también acepta texto (`"4 kit de contención 12, 2 eslinga 3"`), por si en tu cuenta de ElevenLabs falla el array de objetos.

| Tool | Body | Cuándo |
|---|---|---|
| `consultar_stock` | `producto` | "¿cuánto hay / dónde está…?" |
| `crear_pedido` | `items[] {producto, cantidad}`, `destino?`, `prioridad?` (normal/alta/urgente) | dictado de pedido nuevo |
| `modificar_pedido` | `pedido_id?`, `cambios[]` (cantidad 0 = quitar), `destino?`, `prioridad?` | correcciones, sustituciones, elegir variante |
| `confirmar_pedido` | `pedido_id?`, `accion` confirmar/cancelar, `aceptar_parcial?` | después de un "sí" explícito |
| `picking` | `pedido_id?`, `accion` listo/repetir/faltante, `cantidad_encontrada?` | durante la preparación |

En todas las tools, `conversation_id` y `operario_id` los inyecta ElevenLabs como variables dinámicas.

### Response (siempre el mismo sobre)
```json
{
  "ok": true,
  "estado": "requiere_aclaracion",
  "mensaje_voz": "Pedido 101: 20 de brida variante 3. De brida variante 3 pediste 20 y hay 16. ¿Llevo 16, o cambio por brida variante 2, que tiene 165?",
  "siguiente_paso": "resolver_pendiente",
  "pedido": {"pedido_id": 101, "estado": "borrador", "prioridad": "normal", "destino": null,
             "lineas": [{"sku": "DEMO-IND-BR-003", "producto": "brida variante 3", "cantidad": 20,
                         "disponible": 16, "ubicacion_voz": "pasillo 3, módulo 1, nivel 3",
                         "requiere_autoelevador": false, "backorder": 0, "preparado": null}],
             "unidades": 20, "peso_total_kg": 0},
  "pendientes": [{"tipo": "stock_insuficiente", "sku": "DEMO-IND-BR-003", "pedido": 20, "disponible": 16,
                  "faltante": 4, "sustituto": {"sku": "DEMO-IND-BR-002", "producto": "brida variante 2",
                                               "disponible": 165}}],
  "datos": {}
}
```

| `estado` | Significado | `siguiente_paso` |
|---|---|---|
| `ok` | consulta de stock resuelta | `responder` |
| `listo_para_confirmar` | borrador válido | `pedir_confirmacion` |
| `requiere_aclaracion` | hay `pendientes` | `resolver_pendiente` |
| `ambiguo` / `no_encontrado` | producto dudoso o desconocido | `pedir_aclaracion` |
| `stock_insuficiente` | al confirmar, el stock no alcanza (`ok:false`) | `resolver_pendiente` |
| `confirmado` / `en_picking` | reservado, dicta parada N | `esperar_operario` |
| `completado` / `cancelado` | fin | `cerrar` |
| `datos_invalidos` / `pedido_no_encontrado` / `error_interno` | `ok:false` | `pedir_aclaracion` / `reintentar` |

Tipos de `pendientes`: `ambiguo` (con `opciones`: top 3 por stock), `no_encontrado`, `falta_cantidad` y `stock_insuficiente` (con `sustituto`, que es la variante de la misma familia con stock suficiente y el mismo tipo de manipulación).

## 2. Agente de ElevenLabs

1. **Create agent → Blank.** Idioma: **Español**. LLM: uno bueno para tool calling (la documentación de ElevenLabs recomienda modelos de alta capacidad). Voz: una voz en español clara, con estabilidad alta.
2. **System prompt:** pegá [`elevenlabs/system_prompt.md`](elevenlabs/system_prompt.md).
3. **First message:** `Traza en línea. ¿Qué necesitás?`
4. **Dynamic variables:** creá `operario_id` con el placeholder `OP-DEMO`. En producción se pasa al iniciar la sesión, con `dynamicVariables: {operario_id: "OP-07"}` en el SDK o `?var_operario_id=OP-07` en el link.
5. **Tools:** generá las 5 con el script. Usa el formato de `POST /v1/convai/tools`:
   ```bash
   TRAZAX_API_KEY=<tu_clave> python elevenlabs/tools.py --base-url https://voz.tudominio.com
   ```
   ```bash
   ELEVENLABS_API_KEY=<xi_key> TRAZAX_API_KEY=<tu_clave> python elevenlabs/tools.py --base-url https://voz.tudominio.com --create
   ```
   El primero solo escribe los JSON en `elevenlabs/tools/`. El segundo además las crea en ElevenLabs. Después agregalas al agente desde **Tools → Add tool**.
   Si preferís cargarlas a mano en el panel, cada JSON tiene los mismos campos: URL, método POST, header `X-TrazaX-Key`, parámetros del body con su descripción, y `conversation_id` y `operario_id` como *Dynamic variable* (`system__conversation_id`, `operario_id`).
   Los ajustes que ya trae cada tool son: `response_timeout_secs: 10`, `tool_call_sound: typing` (el operario oye que se está procesando) y `interruption_mode: disable_during_tool` solo en `confirmar_pedido`, para que nadie confirme dos veces por hablar encima.
6. **Seguridad:** en el panel conviene cambiar el header a tipo **Secret**. En la demo va como texto para que el script funcione sin pasos extra.

> No llegué a confirmar en la documentación de ElevenLabs dos detalles: el formato JSON exacto de un header *Secret* y si `items` admite arrays de objetos. Si el array de objetos te falla, cambiá `items`/`cambios` a array de **strings**: el servidor ya acepta `"4 brida 3"`.

## 3. Correr y desplegar

### Local
```bash
git clone --depth 1 https://github.com/Guillef33/hackaton-vmb.git && python3 hackaton-vmb/dataset/scripts/restore_database.py
```
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```
```bash
mkdir -p data && cp hackaton-vmb/dataset/database/dispatch.sqlite data/
```
```bash
TRAZAX_API_KEY=demo .venv/bin/uvicorn app.main:app --port 8000
```
Para probar con ElevenLabs sin VPS, podés exponer el puerto local con `cloudflared tunnel --url http://localhost:8000`.

### VPS (Ubuntu/Debian, con el DNS ya apuntando al VPS)
```bash
sudo bash deploy/setup_vps.sh voz.tudominio.com
```
El comando conserva el Caddy existente y publica el servicio bajo `/voz`. Genera las claves en el entorno privado del servidor, sin imprimirlas. Ver las instrucciones de despliegue de esta versión al principio del documento.
```bash
curl https://voz.tudominio.com/health
```
- Panel en vivo para proyectar: `https://voz.tudominio.com/panel?key=<clave>`
- Logs: `journalctl -u trazax-voice -f`

### Probar con curl
```bash
curl -s -X POST https://voz.tudominio.com/tools/crear_pedido -H "Content-Type: application/json" -H "X-TrazaX-Key: <clave>" -d '{"conversation_id":"t1","items":[{"producto":"brida 3","cantidad":20}]}'
```
```bash
BASE=https://voz.tudominio.com KEY=<clave> bash scripts/demo_curl.sh
```
```bash
TRAZAX_DB_PATH=data/dispatch.sqlite .venv/bin/python -m pytest -q
```
`demo_curl.sh` recorre los 5 escenarios. `pytest` corre 8 tests end-to-end.

## 4. Adaptar a otro dataset
Solo cambia [`app/adapter.py`](app/adapter.py): `CATALOG_SQL` tiene que devolver una fila por SKU con estas columnas:
`sku, descripcion, familia_id, familia_nombre, bin, zona, pasillo, modulo, nivel, stock_fisico, peso_kg, requiere_grua, requiere_certificado, fragil`.
- Si tus nombres no siguen el patrón "Nombre · variante NN", `variant` queda en `None` y el resolver busca por nombre.
- Si no hay pasillo/módulo/nivel, la ubicación se lee como `ubicación <bin>`.
- El vocabulario del depósito (sinónimos) está en `SYNONYMS`, dentro de [`app/resolver.py`](app/resolver.py). Ahí se agregan términos como "manómetro" o "grasa".
- Para Postgres: mismo esquema de `store.py`, cambiando el driver. Para más de un worker, la reserva tiene que pasar a `SELECT … FOR UPDATE`.

## 5. Plan de prueba (dataset real, depósito D1)

| # | Escenario | El operario dice | Resultado esperado |
|---|---|---|---|
| 1 | Pedido válido + picking | "Cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente." → "Dale." → "Listo." ×2 | Pedido urgente leído. Confirmado con 2 paradas en orden: pasillo 5 y después pasillo 7. Termina en "Pedido completo, 6 unidades, llevalo al muelle". |
| 2 | Falta de stock | "Veinte bridas tres." | "Pediste 20 y hay 16. ¿Llevo 16, o cambio por brida variante 2, que tiene 165?" → "Llevá las que hay y el resto pendiente." → se confirma con backorder de 4. Una consulta posterior ya ve 0 disponibles. |
| 3 | Nombre aproximado / ambiguo | "¿Cuántas balbulas de tapón doce hay?" · "Cinco bridas." · "Un tornillo mariposa." | Encuentra AP-012 (24 u.). Para "bridas" pregunta "¿Qué variante? Las de más stock son la 2, la 13 y la 14" → "La trece" → listo. Para el tornillo: "No encontré…", con un ejemplo de cómo decirlo. |
| 4 | Corrección de cantidad + sustitución | "Diez bridas ocho y tres aceites once." → "No, de la brida eran quince." → "Cambiá el aceite por el ocho." | Brida 8 pasa a 15 (resuelve "la brida" contra el pedido abierto). El lubricante 11 no tiene stock y se propone el 8. Se sustituye y queda listo para confirmar. |
| 5 | Faltante físico en picking | Pedido de 3 herramientas veinte → en la ubicación: "Hay una sola." | Registra 1 de 3, avisa a inventario y crea un ajuste de −2. El disponible queda en 0 y el pedido cierra con backorder de 2. |
| + | Ruido / seguridad | "Quince… no, cincuenta válvulas uno." | El agente repregunta la cantidad ("¿cincuenta, cinco cero?") y avisa "con autoelevador" (AP-001 está en zona de piso). |

**Checklist de la demo:** probar con ruido de fondo real (un video de depósito sonando), con auriculares Bluetooth, y medir la latencia por tool (local: menos de 20 ms; el grueso es STT/LLM/TTS). Proyectar `/panel` al lado mientras se habla.
