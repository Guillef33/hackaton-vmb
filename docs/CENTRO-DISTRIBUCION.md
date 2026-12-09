# Centro de distribución

## Recepción multicanal, consolidación y packing en un solo flujo

| Campo | Detalle |
|---|---|
| Objeto | Demo de 2 minutos: pedidos de varias fuentes → una orden → pallets → transportista |
| Ruta | `/` (home) · `/centro` redirige a la home |
| Alcance | Empresa demo `3d`, centro de distribución en el PIC (sector 1, lote industrial 12) |
| Estado | Demo funcional sobre base real. Conectores de canal y packing avanzado son roadmap |
| Documentos base | `docs/STOCK-CONTROL.md`, `docs/AGENT-HANDOFF.md` |

> **Idea en una frase.** El bot recibe pedidos por mail, WhatsApp, portal, teléfono y planilla, elimina duplicados, consolida todo en una orden, reserva stock real y entrega el manifiesto armado al transportista.

---

## 1. Problema

En un centro de distribución el pedido no entra por un solo lugar. Entra por mail, por WhatsApp, por el portal del cliente, por teléfono y por una planilla que alguien manda el viernes.

Alguien lo copia a mano en el ERP o en un Excel, lo cruza con el stock, decide qué falta, arma el picking y prepara el pallet. En ese camino pasan tres cosas:

1. **Pedidos duplicados.** El mismo requerimiento llega por mail y por portal. Se carga dos veces.
2. **Stock comprometido dos veces.** Dos personas reservan el mismo ítem para dos pedidos distintos.
3. **Despachos incompletos.** El camión sale con lo que había, no con lo que el cliente pidió.

El costo no es administrativo: es un viaje perdido, un cliente que no recibe y un depósito que trabaja de noche para compensar.

---

## 2. Buyer persona

| Rol | Quién es | Qué le importa | Qué firma |
|---|---|---|---|
| **Comprador** | Dueño o gerente de un centro de distribución / operador logístico PyME | Costo por pedido, puntualidad, no perder clientes | El contrato |
| **Usuario diario** | Jefe de depósito o planificador | Que el picking salga bien la primera vez | Nada, pero define si el producto vive |
| **Usuario de campo** | Picker, montacarguista, despachante | Que el pallet esté armado y ubicado | La conformidad del despacho |
| **Beneficiario** | Cliente final que recibe | Que llegue completo y a tiempo | Nada |

**Frase que le habla:** *"Vos no tenés un problema de pedidos: tenés cinco bandejas de entrada y una sola manos."*

---

## 3. El flujo en cinco pasos

| # | Paso | Qué hace | Dónde se ve |
|---|---|---|---|
| 1 | **Recepción** | Junta los mensajes pendientes de todos los canales | Bandeja de entrada |
| 2 | **Normalización** | Convierte cada mensaje en líneas SKU + cantidad | Chips dentro de cada mensaje |
| 3 | **Consolidación** | Agrupa por cliente + destino + fecha y suma duplicados | Pipeline, paso 3 |
| 4 | **Stock y prioridad** | Reserva stock real (`available → reserved`) y calcula prioridad | Pipeline, paso 4 |
| 5 | **Packing y handoff** | Arma pallets por peso y asigna transportista | Pallets + manifiesto |

**Regla de diseño:** el bot no decide por el operador. Reserva, prepara y propone; el humano autoriza el despacho.

---

## 4. Guion de demo (2 minutos)

### 0:00-0:20 — El problema

> "En este centro de distribución el pedido entra por mail, por WhatsApp, por el portal y por planilla. Alguien lo copia a mano y lo cruza con el stock. Ahí nacen los duplicados, el stock reservado dos veces y el camión que sale incompleto."

*[Pantalla: home `/`, bandeja de entrada con los 5 mensajes.]*

### 0:20-0:40 — Recepción y normalización

> "Cinco mensajes, cinco canales. El bot los lee, los convierte en líneas y los pone en la misma cola."

*[Acción: clic en "Procesar lote". Se iluminan los pasos 1 y 2.]*

### 0:40-1:10 — Consolidación

> "Acá está el ahorro: el mail y el portal traen el mismo pedido. El bot detecta tres líneas duplicadas y arma una sola orden. Once líneas se convierten en ocho."

*[Señalar "3 líneas duplicadas eliminadas" en la orden.]*

### 1:10-1:35 — Stock real

> "Reserva las unidades de verdad: pasan de disponible a reservado. El stock total no cambia, pero nadie más puede comprometerlas."

*[Señalar las 108 unidades y el peso.]*

### 1:35-1:50 — Pallets y transportista

> "Arma dos pallets de 176,5 kg en total, asigna el transportista y deja el manifiesto listo. El operador no armó nada a mano."

*[Señalar los dos pallets y el handoff.]*

### 1:50-2:00 — Cierre

> "Un bot, cinco fuentes, una orden. El depósito deja de copiar pedidos y empieza a despachar. ¿Lo probamos con tus canales reales?"

---

## 5. Qué es real y qué no

| Real | Simulado / roadmap |
|---|---|
| Tablas propias y transacción por corrida | Conectores reales de mail, WhatsApp y portal (hoy son mensajes seed) |
| Consolidación por cliente + destino + fecha | Parsing libre de texto (hoy las líneas llegan normalizadas por canal) |
| Reserva de stock con ledger y reversión | Wave planning y optimización de picking |
| Pallets por capacidad de peso | Etiquetas, códigos de barras y balanza |
| Asignación de transportista por destino | API del transportista y tracking |
| Reset transaccional de la demo | Roles y auditoría de autorización de despacho |

**No decir:** "IA que entiende cualquier mensaje", "integrado con tu ERP" ni "optimización de rutas". Nada de eso está construido.

---

## 6. Cómo correrla

```bash
npm install
npm run db:migrate      # crea tablas dc_* y siembra el lote demo
npm run dev
# abrir http://localhost:3000/
```

**Sin Neon (base local).** `npm run db:local` levanta Postgres en PGlite en el puerto de `DATABASE_URL` (127.0.0.1) y guarda los datos en `.pglite/`. Dejarlo corriendo en otra terminal y, con las variables de `.env.development.local`, migrar y sembrar:

```powershell
npm run db:local
node --env-file=.env.development.local scripts/db-migrate.mjs
node --env-file=.env.development.local scripts/db-seed-demo.mjs
```

Crea un esquema `neon_auth` vacío para que el esquema aplique; el ingreso con Neon Auth no funciona contra esta base.

- **Procesar lote:** ejecuta el bot sobre los mensajes `pending`.
- **Reiniciar demo:** revierte las reservas, borra la orden y los pallets, y vuelve los mensajes a `pending`.
- La demo es idempotente: si no hay mensajes pendientes, el bot responde 409 en vez de duplicar stock.

> **Nota de seguridad.** `/api/dc/run` y `/api/dc/reset` son públicos para la demo y solo aceptan requests del mismo origen. Mutan únicamente el lote `dc_*` de la empresa `3d`. No es el patrón para escrituras de producción: esas siguen exigiendo sesión y rol.

### Archivos

| Archivo | Rol |
|---|---|
| `db/schema.sql` | Tablas `dc_*`, pesos de ítems y seed de los 5 mensajes |
| `src/lib/distribution-center.ts` | Consolidación, reserva, packing, estado y reset |
| `src/app/page.tsx` | Home: página demo |
| `src/components/dc/dc-console.tsx` | Consola interactiva |
| `src/app/logistica/page.tsx` | Plataforma logística completa (link desde la demo) |
| `src/app/api/dc/run/route.ts` | Ejecuta el bot |
| `src/app/api/dc/reset/route.ts` | Reinicia la demo |
| `src/lib/plant-layout.ts` | Ubicación → punto de la planta 3D, recorridos de picking y capa de operación |
| `src/components/plant/plant-scene.tsx` | Visor 3D de la planta, compartido con `/plantas/supply-petrolero` |
| `scripts/db-local.mjs` | Base Postgres local con PGlite |

### Planta 3D

La consola muestra la planta del lote industrial 12 del PIC (sitio `Centro de distribución PIC` en `sites`, −38,844134; −68,195691). Cada línea de la orden trae de qué ubicaciones salió la reserva (`picks`, desde `dc_order_lines.allocs`). El visor marca esas ubicaciones en sus racks, dibuja el recorrido pasillo → portón 1 → playa de preparación, apila los pallets frente al portón y une la playa con el semirremolque del transportista. Al reiniciar, la capa desaparece.

`plant-layout.ts` asigna cada código de ubicación a un punto del modelo de Blender (racks A, B y C, recepción, despacho); una ubicación nueva cae en el punto de su `sector`. Las ubicaciones siguen en el sitio Neuquén porque la geocerca de custodia lo usa.

---

## 7. Próximos pasos

1. **Conectores reales:** IMAP para mail, webhook para formulario/portal y WhatsApp Business API.
2. **Parsing asistido:** extraer SKU y cantidades de texto libre, con revisión humana cuando la confianza es baja.
3. **Wave planning:** agrupar pedidos por zona y ventana, no solo por cliente.
4. **Etiquetas y manifiesto:** PDF con QR por pallet y remito de transporte.
5. **Métricas del piloto:** pedidos por hora, líneas duplicadas evitadas, minutos de picking por pallet y despachos incompletos.
