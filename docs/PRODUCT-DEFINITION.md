# Definición de producto y método de limpieza

## Plataforma logística y de stock para Oil & Gas — Cuenca Neuquina

| Campo | Detalle |
|---|---|
| Versión | 1.0 |
| Fecha | 7 de diciembre de 2026 |
| Estado | Vigente para el equipo |
| Alcance | Producto, alcance, priorización y limpieza |
| Documentos base | `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md`, `docs/BACKLOG-COMPLIANCE-NEUQUEN.md`, `docs/SPRINT-1-COMPLIANCE.md` |

> Este documento define qué es el producto, qué no es, cómo se decide qué entra y cómo se limpia. Es el corte que evita que el proyecto se sobredimensione. Si un ticket no pasa el filtro de la sección 6, no entra.

---

## 1. Propósito

El proyecto creció más rápido que su capacidad de mantenimiento. El backlog tiene 35 tickets y cada uno abre nuevos frentes. Eso no es una base: es una lista de deseos con formato de Jira.

Este documento fija tres cosas:

1. **El spine del producto:** los objetos y flujos que sí son la base.
2. **El filtro:** cómo se decide qué se construye, qué se integra, qué se congela y qué se borra.
3. **El método de limpieza:** cómo se retira superficie sin romper lo que funciona.

La limpieza no es una fase posterior. Es una práctica de cada sprint.

---

## 2. Tesis del producto

No competimos como un WMS genérico. Vendemos una **capa de cumplimiento, evidencia y despacho** entre el depósito del proveedor y la locación del pozo.

El comprador de Vaca Muerta no paga por "ver el stock". Paga por tres resultados:

1. **Que el camión entre a la barrera** sin perder un turno de equipo.
2. **Que la factura no se trabe** por una observación documental.
3. **Que la operadora pueda auditar** la cadena de responsables sin perseguir carpetas.

El objeto de valor es el **legajo digital** de la empresa, el chofer, el vehículo y la carga, más el **gate** que decide si el viaje sale. El inventario sigue existiendo, pero es un módulo de soporte, no el centro.

### 2.1 Por qué un producto de logística se explica con facturas

Un albañil no cobra por poner ladrillos: cobra cuando el director de obra le firma el certificado de avance. Si nadie firma, la pared existe pero la plata no.

En Vaca Muerta pasa lo mismo. El proveedor hace el trabajo — lleva el material, descarga, espera, se retira — y para cobrar necesita dos cosas:

1. Que el cliente le certifique el avance de obra (el "Habilita").
2. Que la factura no tenga observaciones documentales.

Eso lo produce la operación logística: el remito, la firma de quien recibió, la foto de la descarga, la hora de entrada y salida, el intervalo de espera. Es logística, y a la vez es la prueba que destraba el pago.

**El error de lectura es creer que hablamos de facturación.** No hablamos de emitir facturas. Hablamos de la evidencia que la operación produce y que hace que una factura sea aceptada.

| Sí hacemos | No hacemos |
|---|---|
| Producir la evidencia de que el viaje ocurrió y se recibió | Emitir la factura fiscal del cliente |
| Que esa evidencia sea aceptable para habilitar el pago | Cobrar, pagar fletes ni mover dinero |
| Remito digital con CAI del tenant (obligación legal) | Ser un ERP contable |
| Medir standby para que se facture | Reemplazar el sistema de facturación |

La cadena completa es:

```text
viaje → evidencia → certificación → factura aceptada → cobro
```

El producto **se opera** en la logística y **se vende** desde el cobro. No son dos productos: es el mismo producto contado desde el resultado en vez de desde la función. Si le vendemos "ordeno tu stock", la respuesta es "ya tengo un Excel". Si le vendemos "te destrabo el cobro", el cliente escucha.

### 2.2 Consecuencia para el producto y para la demo

- La primera pantalla que ve un comprador no es un dashboard de inventario: es un **expediente de viaje con su estado de cobro**.
- Ninguna feature entra si no mejora la evidencia, la certificación o el cobro. El inventario, el mapa y el 3D son soporte.
- Una demo que muestra cuatro módulos sueltos no vende. Una demo que cuenta **un viaje de punta a punta** — bloqueo, excepción, remito, recepción, field ticket, expediente — vende sola.

---

## 3. El spine del producto

La base no son 35 tickets. Son **4 objetos, 3 flujos y una capa transversal**.

### 3.1 Objetos

| Objeto | Para qué sirve | Mínimo indispensable | No incluye |
|---|---|---|---|
| **Party** | Empresa, chofer, vehículo y transportista | Identidad, rol, CUIT/DNI, registros, vigencia | Legajo laboral completo, liquidación de sueldos |
| **Document** | Evidencia de cumplimiento | Tipo, emisor, número, vigencia, archivo, hash, estado | Gestión documental genérica o DMS |
| **Trip** | Viaje y despacho | Origen, destino, carga, vehículo, chofer, estado | Ruteo optimizado, planificación de flota |
| **Field ticket** | Servicio y cobro | Líneas, cantidades, tarifa, standby, aprobación | Facturación fiscal, cobranzas |

### 3.2 Flujos

1. **Legajo:** cargo el documento, valido vigencia y evidencia.
2. **Gate:** evalúo requisitos y decido `ready`, `warning` o `blocked`.
3. **Remito / ticket:** emito el documento de traslado y el parte de servicio.

### 3.3 Capa transversal

- **Tenancy:** aislamiento por empresa, RLS y permisos por rol.
- **Evidencia:** archivo, hash, timestamp, geocerca y auditoría.
- **Reglas:** requisitos versionados por operadora, sitio, servicio y carga.

Todo lo demás es un **vertical pack** (arena, residuos, OCTG) o una capacidad posterior (ruteo, marketplace, RFID).

---

## 4. Qué es y qué no es

| Es | No es |
|---|---|
| Capa de cumplimiento y evidencia para operar en Vaca Muerta | Un WMS completo o un ERP |
| Legajo digital por empresa, chofer, vehículo y carga | Un sistema de RRHH o liquidación de sueldos |
| Gate de despacho con reglas configurables | Un motor de ruteo o planificación de flota |
| Remito digital con CAI del tenant | Un motor de facturación fiscal propio |
| Field ticket con standby y evidencia | Un marketplace de cargas o una torre de control multi-proveedor |
| Trazabilidad de documentos y activos | Un gemelo digital 3D del depósito |
| Integración con ARCA, MERE, WhatsApp y ERP | Reemplazo de ARCA, del MERE o del ERP del cliente |

---

## 5. Principios

1. **El dolor manda.** Si no destraba un pago o evita NPT, no es prioridad.
2. **Legal B primero.** Lo que bloquea el despacho por norma o por operadora se construye antes que lo "nice to have".
3. **Reglas como datos, no código.** Una operadora nueva no debería requerir un deploy.
4. **Integrar antes que construir.** Facturación, mapas, OCR, firma y mensajería se integran.
5. **Evidencia antes que dashboard.** Un PDF con hash vale más que un gráfico lindo.
6. **Cada feature nueva reemplaza o retira algo.** Si solo suma, no entra.
7. **Si no lo necesitás para cerrar el primer piloto, no es base: es deseo.**
8. **No adjudicar CCT, no emitir factura, no pagar fletes.** Esas son fronteras legales y operativas.

---

## 6. Filtro de tickets

Todo ticket nuevo pasa por cuatro preguntas:

| Pregunta | Si la respuesta es "no" |
|---|---|
| ¿Es obligación legal B para el piloto? | No es base |
| ¿Destraba pago o evita NPT? | Es *nice to have* |
| ¿Lo usa el cliente todas las semanas? | Es ocasional |
| ¿Es moat local o commodity? | Se integra o se compra |

### 6.1 Decisiones posibles

| Decisión | Cuándo |
|---|---|
| **Build** | Legal B + piloto + uso semanal |
| **Partner** | Commodity o integración: facturación, mapas, OCR, firma, mensajería |
| **Freeze** | Wow de demo o funcionalidad existente que no se toca |
| **Kill** | Legacy, duplicado o nadie lo pidió |

### 6.2 Regla de entrada

Un ticket solo entra al sprint si:

- Tiene un usuario y un caso de uso concreto.
- Tiene criterio de aceptación verificable.
- Tiene dueño de la regla legal, si aplica.
- Reemplaza, retira o simplifica algo existente.
- Cabe en el presupuesto de deuda del sprint.

---

## 7. Decisiones de alcance actuales

| Categoría | Decisión | Ejemplos |
|---|---|---|
| Núcleo de compliance | **Build** | Vault, requisitos, gate, legajo, remito, field ticket |
| Seguridad y tenancy | **Build** | RLS efectivo, `app_user`, storage externo, auditoría |
| Fiscal | **Partner** | Facturación electrónica, FCEM, ARCA |
| Transporte | **Build** lo mínimo; **Partner** lo profundo | ONU, ficha de emergencia, ANSV; ruteo y telemetría se integran |
| Laboral | **Build** el legajo; **Kill** la adjudicación | RIdE, ART, apto, EPP; no decidir CCT |
| Ambiental | **Build** la captura; **Partner** el sistema provincial | MERE, RePGTyORE, CAE; no reemplazar el manifiesto |
| Datos y evidencia | **Build** | Hash, TSA, object storage, DPA |
| Producto y UX | **Build** lo del spine; **Freeze** el wow | Legajo, gate, remito; 3D y mapa territorial congelados |
| Inventario O&G | **Build** lo que el piloto pida | Lotes/MTR, owner vs. custodian, reservas |
| Economía | **Freeze** hasta el piloto | DSO, liquidación de arena, reporte RIGI |

---

## 8. Lista de congelamiento y borrado

### 8.1 Congelar

- **Planta 3D:** queda como demo; no se extiende.
- **Mapa territorial:** queda como dato; no se convierte en producto.
- **Custodia con hash:** se mantiene; no se amplía hasta que el piloto la pida.
- **Ledger de doble entrada:** se mantiene; no se agregan verticales de inventario sin demanda.

### 8.2 Borrar

- `shipments` legacy y su API.
- Endpoints públicos de stock y GPS que ya fueron cerrados.
- Código muerto, seeds sin uso y tablas que no tienen flujo.
- `deliveries`, `workers`, `shifts` si no se conectan al spine en el próximo sprint.

### 8.3 No construir

- Marketplace o torre de control multi-proveedor.
- Ruteo optimizado.
- RFID, visión artificial o drones.
- Motor de facturación fiscal propio.
- Adjudicación de CCT.
- Gestión de explosivos y ANMAC en el MVP.
- App nativa; la PWA alcanza.

---

## 9. Método de limpieza

### 9.1 Deletion-first

Para cada feature existente, la pregunta es:

> Si la borro, ¿el piloto falla?

- Si la respuesta es **sí**, se queda y se mantiene.
- Si la respuesta es **no**, se congela o se borra.

### 9.2 Presupuesto de deuda

- **20% de cada sprint** a limpieza, tests, borrado y simplificación.
- Un ticket de limpieza no necesita justificación de negocio; la justificación es el costo de mantener.

### 9.3 Regla de reemplazo

Cada feature nueva debe:

- Reemplazar una existente, o
- Retirar una existente, o
- Simplificar una existente.

Si solo agrega superficie, no entra.

### 9.4 Revisión trimestral

Cada tres meses:

- Listar features por uso real.
- Marcar las que no se usaron.
- Congelar o borrar.
- Actualizar el `definition of no`.

---

## 10. Cadencia de trabajo

| Etapa | Duración | Salida |
|---|---|---|
| Workshop de definición | 90 minutos | Spine, filtro, kill list y vertical elegido |
| Sprint de hardening | 1-2 semanas | RLS efectivo, storage, tests, CUIT/domicilio, CAI |
| Vertical pack | 2-4 semanas | Un vertical cerrado end-to-end |
| Piloto | 4 semanas | 2-3 clientes, métricas y feedback |
| Kill review | 1 sesión | Qué se usó, qué no, qué se borra |

### 10.1 Agenda del workshop

1. **10 min:** qué vendemos y a quién.
2. **20 min:** recorrer el spine (4 objetos, 3 flujos).
3. **20 min:** clasificar los 35 tickets con el filtro.
4. **20 min:** elegir un vertical y sus métricas.
5. **20 min:** acuerdos, dueños y fecha de kill review.

---

## 11. Definition of Done y Definition of No

### 11.1 Definition of Done

Un ticket está terminado cuando:

- Tiene tests automatizados del flujo crítico.
- Valida sesión, membresía y tenant.
- Registra la decisión en `audit_log`.
- Tiene la regla legal documentada y revisada.
- No agrega endpoints públicos.
- Actualiza la documentación del sprint.

### 11.2 Definition of No

No se hace:

- Facturación fiscal propia.
- Adjudicación de CCT.
- Pagos de fletes o intermediación financiera.
- Manifiesto ambiental propio.
- Marketplace antes de tener red.
- Ruteo optimizado antes de tener viajes.
- 3D, RFID o visión antes de tener volumen.

---

## 12. Roles y gobierno

| Rol | Responsabilidad |
|---|---|
| Product owner | Decide el corte, dice "no" y protege el spine |
| Owner de contenido regulatorio | Mantiene requisitos, normas y vigencia legal |
| Tech lead | Arquitectura, tenancy, calidad y deuda técnica |
| Owner de piloto | Cliente, métricas y feedback de campo |

### 12.1 Registro de decisiones

Cada decisión de alcance se registra en una tabla simple:

| Fecha | Decisión | Dueño | Estado |
|---|---|---|---|
| 2026-12-07 | Congelar 3D y mapa territorial | Producto | Vigente |
| 2026-12-07 | No construir marketplace ni ruteo | Producto | Vigente |
| 2026-12-07 | Priorizar legajo, gate y remito | Producto | Vigente |

---

## 13. Métricas del piloto

- Días desde carga hasta field ticket.
- Días desde field ticket hasta factura.
- DSO de las empresas piloto.
- Porcentaje de viajes bloqueados por documentación.
- Porcentaje de documentos vencidos en barrera.
- Horas de standby capturadas y facturadas.
- Tasa de rechazo documental.
- Porcentaje de legajos completos al primer intento.

---

## 14. Decisiones abiertas

| Decisión | Estado | Dueño |
|---|---|---|
| Vertical del primer corte: transportista general o arena | Pendiente | Producto |
| Rol `app_user` y RLS efectivo | Pendiente | Tech lead |
| Driver S3/R2 para evidencia | Pendiente | Tech lead |
| Edición de CUIT y domicilio para el remito | Pendiente | Producto |
| UI de administración de rangos de CAI | Pendiente | Producto |

---

## 15. Referencias

- `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md` — marco legal y local.
- `docs/BACKLOG-COMPLIANCE-NEUQUEN.md` — 35 tickets y dependencias.
- `docs/SPRINT-1-COMPLIANCE.md` — implementación del primer sprint.
