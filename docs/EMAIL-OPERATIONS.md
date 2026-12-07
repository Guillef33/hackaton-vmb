# Email — Operación punta a punta (2026-12-07)

**Asunto:** 3D · Cómo opera una empresa de punta a punta

Hola,

Este es el recorrido completo de una empresa en la plataforma: desde el alta
hasta el pedido entregado y conciliado. Incluyo dónde aparece cada persona y
qué queda registrado en cada paso.

## Roles

| Rol | Alcance |
| --- | --- |
| Administrador de plataforma | Crea empresas y usuarios, cambia roles y contraseñas, entra a cualquier empresa |
| Owner / admin de empresa | Configura la empresa, miembros, plano y distribución |
| Operator | Carga productos y stock, publica pedidos, edita sitios y camiones, crea transferencias y conteos |
| Viewer | Solo lectura |
| Chofer / receptor | No necesitan cuenta: firman en el tablet y quedan registrados por nombre en el evento |

## Paso 1 — Alta de la empresa

Un administrador de plataforma crea la empresa desde el panel de
administración con nombre, slug y modo de distribución (propia, externa o
mixta). El sistema crea automáticamente un sitio base y las diez ubicaciones
estándar de la planta (repuestos, insumos, herramientas, maquinaria, recepción,
despacho, equipos y sus estanterías), y deja al creador como owner.

## Paso 2 — Configuración y assets

En la página de la empresa se define la descripción, el operador logístico y el
plano de planta. El plano se puede cargar como URL o como archivo de imagen de
hasta 1,5 MB (PNG, JPEG o WebP). Después se cargan los sitios reales con sus
coordenadas y los camiones con patente, capacidad y sitio actual. Los sitios
con coordenadas son los que habilitan la geocerca de la custodia.

## Paso 3 — Catálogo y stock inicial

Cada producto se crea con SKU, nombre, categoría, unidad de medida, stock
mínimo y ubicación. La cantidad inicial no se escribe como un número suelto:
entra como **saldo de apertura** en el ledger. A partir de ahí, el stock se
mueve con entradas y salidas desde el panel de inventario (con motivo) o con
transferencias entre ubicaciones. Todo movimiento queda en el ledger.

## Paso 4 — Pedido

Un operator publica el pedido desde la página de la empresa con cliente, carga,
toneladas, prioridad, ventana horaria, destino y la actividad de la que
depende. El pedido nace en estado `pending`. Los estados definidos son
pendiente, programado, en tránsito, entregado, postergado y cancelado.

Aclaración importante: hoy la creación del pedido está en la interfaz, pero
**el cambio de estado todavía no tiene pantalla**. El movimiento físico se
gestiona con la cadena de custodia, que es la que mueve el stock. Unir pedido y
transferencia es el siguiente paso.

## Paso 5 — Preparación y carga

Se crea una transferencia de custodia con origen, destino, chofer, vehículo,
precinto y los bultos con sus cantidades. El sistema genera un código
escaneable por bulto. En el depósito, el operario abre la transferencia en el
tablet y para cada línea:

1. escanea (o ingresa) el código;
2. carga la cantidad que sube;
3. saca una foto;
4. toma la ubicación del dispositivo;
5. hace firmar al chofer.

Al confirmar, la transferencia pasa a `in_transit` y el stock pasa de
disponible a en tránsito. Ahí el responsable es el chofer.

## Paso 6 — Tránsito

El camión sale con el precinto y el manifiesto. La posición del vehículo se
puede seguir desde el mapa. En este tramo el stock está "en tránsito" y no
disponible para otro pedido.

## Paso 7 — Recepción

En destino, el receptor repite la evidencia: escaneo, cantidad recibida, foto,
ubicación y firma. La geocerca valida que esté en el sitio. Si todo coincide, la
transferencia pasa a `received` y el stock queda disponible en destino. Si hay
diferencia, pasa a `disputed`, la cantidad faltante queda **bloqueada** con
motivo "faltante en custodia" y el caso queda abierto.

## Paso 8 — Cierre y conciliación

Con la operación cerrada se corre el conteo cíclico: el sistema compara lo
registrado contra lo contado, exige una causa por diferencia y ajusta el
ledger. La exactitud de registro queda como indicador. Las diferencias
recurrentes se leen por causa, no por número suelto.

## Dónde aparece el humano

| Momento | Quién actúa | Qué deja registrado |
| --- | --- | --- |
| Alta de empresa | Admin de plataforma | Empresa, sitio base y ubicaciones |
| Configuración | Owner / admin | Plano, distribución, miembros |
| Catálogo y stock | Operator | Producto y saldo de apertura |
| Pedido | Operator | Pedido con ventana y prioridad |
| Carga | Operario + chofer | Escaneo, foto, firma, geocerca |
| Tránsito | Chofer | Posición del vehículo |
| Recepción | Receptor | Escaneo, foto, firma, diferencia |
| Conteo | Operario que cuenta | Cantidad contada y causa |

## Qué está automatizado y qué no

Automatizado: ledger y saldos, validación de stock, geocerca, evidencia
obligatoria, hash de eventos, ajuste por conteo y borrado en cascada de una
empresa.

Manual o pendiente: transición de estados del pedido, reserva de stock al
confirmar un pedido, generación automática de conteos por criticidad,
funcionamiento sin conexión y envío de notificaciones al salir y al recibir.

## Cadencia sugerida

Diario: cargas y recepciones con evidencia. Semanal: conteo de los ítems de
mayor valor y revisión de diferencias. Mensual: conciliación completa y
revisión de causas recurrentes.

Saludos,
Equipo 3D
