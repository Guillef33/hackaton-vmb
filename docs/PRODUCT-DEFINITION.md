# Definición de producto y método de limpieza

## Plataforma logística y de stock para Oil & Gas — Cuenca Neuquina

| Campo | Detalle |
|---|---|
| Versión | 1.1 (borrador) |
| Fecha | 8 de diciembre de 2026 |
| Estado | **Borrador para revisión del equipo.** Ninguna decisión de este documento está aprobada por Matías ni por Javier |
| Alcance | Producto, alcance, priorización, limpieza y propuesta de posicionamiento |
| Documentos base | `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md`, `docs/BACKLOG-COMPLIANCE-NEUQUEN.md`, `docs/SPRINT-1-COMPLIANCE.md` |

> **Cómo leer este documento.** Las secciones 1 a 6 son método de trabajo y fueron usadas para ordenar el backlog. Las secciones 7, 8, 12 y el **Anexo A** contienen **propuestas** de alcance y de posicionamiento que el equipo todavía no discutió. Nada de eso es una decisión tomada: está escrito para que Matías y Javier lo analicen, lo corrijan o lo rechacen.
>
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

## 2. Tesis del producto (propuesta, no decisión)

> **Estado:** esta sección es la hipótesis que el equipo viene usando para priorizar. No fue validada en una reunión con Matías y Javier. Se escribe como propuesta para que puedan aceptarla, ajustarla o reemplazarla.

La propuesta es no competir como un WMS genérico. Vendemos una **capa de cumplimiento, evidencia y despacho** entre el depósito del proveedor y la locación del pozo.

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

> **Estado:** propuestas de alcance, no acuerdos del equipo. La columna "Decisión" describe lo que este documento recomienda, no lo que ya se resolvió. El registro formal está en 12.1.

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
- Registra la decisión con trazabilidad: `override_reason`, `overridden_by` y `overridden_at` en el gate, o un evento en `document_events` / `custody_events`. No existe una tabla `audit_log` genérica y no hay que prometerla.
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

Cada decisión de alcance se registra en una tabla simple. **Una fila solo pasa a "Vigente" cuando Matías, Javier y el product owner la discutieron.** Hasta entonces es una propuesta.

| Fecha | Propuesta | Dueño | Estado |
|---|---|---|---|
| 2026-12-07 | Congelar 3D y mapa territorial | Producto | A revisar |
| 2026-12-07 | No construir marketplace ni ruteo | Producto | A revisar |
| 2026-12-07 | Priorizar legajo, gate y remito | Producto | A revisar |
| 2026-12-08 | Reposicionar el producto como capa de cumplimiento (Anexo A, Opción A) | Equipo | A revisar |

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
| Posicionamiento: capa de cumplimiento, WMS/3D o híbrido (Anexo A) | **Pendiente de discusión** | Matías, Javier y producto |
| Vertical del primer corte: transportista general o arena | Pendiente | Producto |
| Rol `app_user` y RLS efectivo en custodia e inventario | Pendiente | Tech lead |
| Driver S3/R2 para evidencia | Pendiente | Tech lead |
| Edición de CUIT y domicilio para el remito | Pendiente | Producto |
| UI de administración de rangos de CAI | Pendiente | Producto |

---

## 15. Referencias

- `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md` — marco legal y local.
- `docs/BACKLOG-COMPLIANCE-NEUQUEN.md` — 35 tickets y dependencias.
- `docs/SPRINT-1-COMPLIANCE.md` — implementación del primer sprint.

---

# Anexo A — Propuesta de posicionamiento y pitch

> **Estado: propuesta para revisión. No aprobada.**
> Autor: equipo de producto. Fecha: 8 de diciembre de 2026.
> Destinatarios: Matías (económico / legal) y Javier (técnico / operativo).
> **Qué se pide:** leer, corregir y decidir. Nada de este anexo debe usarse como si ya estuviera acordado.

## A.1 Las tres preguntas que hay que responder

1. **¿Cómo nos posicionamos?** Capa de cumplimiento, WMS con vista 3D, o híbrido.
2. **¿Cuál es el primer vertical?** Transportista de cargas generales/peligrosas, o arena de fractura.
3. **¿Aprobamos el discurso de cobro y el pricing?** Ver `docs/PLAYBOOK-COMERCIAL-2026.md`.

Sin estas tres respuestas, el pitch del miércoles queda a cargo de una sola persona y el resto del equipo no puede defenderlo.

## A.2 Las tres opciones

### Opción A — Capa de cumplimiento (la que este documento recomienda)

El producto es el legajo, el gate, el remito y el field ticket. El inventario, el 3D y el mapa pasan a soporte.

| A favor | En contra |
|---|---|
| Ataca un dolor con fuente: cobro retenido 6-12 meses (Procarg) y "Habilita" que frena la factura (CEISA) | Mercado más chico: PyMEs, no multinacionales |
| Diferenciación real frente a SAP, WMS y portales de operadora | Depende de que la operadora acepte la evidencia |
| Precio más alto y menos competencia | Venta educativa: hay que explicar el problema |
| Ya está construido: gate, remito, custodia, field ticket | El 3D queda como costo hundido |

**Riesgo principal:** si ninguna operadora acepta la evidencia como suficiente, el moat se cae y queda un vault documental más.

### Opción B — WMS / planta 3D como producto principal

El producto sigue siendo el inventario con vista 3D; el cumplimiento es un módulo.

| A favor | En contra |
|---|---|
| Demo visual fuerte para hackatón | Compite contra Excel, SAP y cualquier WMS: commodity |
| No depende de la operadora | Precio bajo y comparación directa |
| Ya existe y funciona | No resuelve el dolor de cobro que financia la compra |

**Riesgo principal:** el jurado y el cliente lo ven como "otro sistema de stock" y pierde la única ventaja defendible.

### Opción C — Híbrido

Se vende el WMS al depósito y el compliance como puerta de entrada.

| A favor | En contra |
|---|---|
| No pierde la inversión en 3D | Dos productos, dos discursos y dos ciclos de venta |
| Dos puertas de entrada | Contradice el método de limpieza de este documento |
| El inventario sostiene el uso diario | El cliente compra inventario y no paga compliance |

**Riesgo principal:** foco partido. Se termina manteniendo dos productos a medias.

### Comparación rápida

| Criterio | A | B | C |
|---|---|---|---|
| ¿Se puede cerrar un piloto sin construir? | Sí | Sí | Sí, más lento |
| ¿Se diferencia de SAP? | Sí | No | Parcial |
| ¿Qué pasa si la operadora no acepta la evidencia? | Muere el moat | No aplica | Queda el WMS |
| ¿Cuánto código hay que tirar? | Poco | Mucho | Nada |
| ¿Cuánto foco exige? | Alto | Bajo | Muy alto |

**Recomendación del autor:** Opción A, con el 3D y el mapa como demo de soporte y no como producto. Es una recomendación, no una decisión.

## A.3 Si se elige la Opción A: el spine

**Una frase:** 3D es la capa de evidencia que decide si un camión puede salir y que prueba que el servicio se hizo.

| Objeto | Qué representa | Tabla real |
|---|---|---|
| Party | Empresa, chofer, vehículo, transportista | `companies`, `vehicles`, `company_members` |
| Document | Evidencia con vigencia, archivo y hash | `documents`, `document_events`, `app_files` |
| Trip | El viaje: gate, remito, custodia, evidencia | `trips`, `dispatch_checks`, `remitos`, `custody_transfers` |
| Field Ticket | Servicio concluido, ítems y espera | `field_tickets`, `field_ticket_lines`, `standby_intervals` |

**Tres flujos:**

1. Legajo: documento con vigencia y hash.
2. Gate: requisitos por operadora, sitio y carga → listo / advertencia / bloqueado.
3. Remito y ticket: traslado con CAI y recepción con evidencia.

**Qué no somos:** no reemplazamos SAP ni el ERP, no somos marketplace ni ruteador, no emitimos factura, no intermediamos pagos. El 3D y el mapa son soporte.

## A.4 Beneficio económico (fórmulas, no promesas)

**a) NPT en barrera**

```text
ahorro = rechazos_evitados × costo_del_turno_perdido
```

El diferencial es no bloquear por normas derogadas (RUTA, Decreto 1109/2024; LiNTI, Decreto 196/2025) y validar lo vigente: RIdE, Registro Hidrocarburífero, ART con no repetición, RTO/VTV, licencia C/D/E, FDS MERCOSUR (Res. 64/2022).

**b) DSO y liquidez**

```text
costo = facturación_mensual × % observado × meses_de_demora × tasa_mensual
```

Fuente: una observación documental puede extender el cobro entre 6 y 12 meses (Procarg, noviembre 2026) y el certificado "Habilita" puede impedir que empiece a correr el plazo de pago (CEISA, octubre 2026).

Ejemplo con supuestos explícitos —no son datos del mercado—: ARS 100 M/mes, 10% observado, 6 meses, 4% mensual → ARS 2,4 M/mes de costo financiero.

**c) Standby**

```text
recupero = horas_de_espera × tarifa_hora × tasa_de_aceptación
```

La tarifa y la aceptación las define cada cliente. El producto mide; no inventa el número.

**FCEM:** la aceptación tácita es a 21 días (Res. 424/2026). La plataforma no emite FCEM: produce el field ticket que prueba la conclusión del servicio. Esa distinción hay que decirla tal cual.

## A.5 Mapa de clientes

| Rol | Quién es | Qué le importa | Firma |
|---|---|---|---|
| Comprador (beachhead) | Dueño o socio gerente de PyME proveedora o transportista, 15-80 empleados | Liquidez y no perder el contrato | Sí |
| Usuario administrativo | La persona que persigue vencimientos en Excel y WhatsApp | Que no le rechacen el "Habilita" | No, pero define el churn |
| Usuario de campo | Despachante, chofer, receptor en pozo | Que la app no le haga perder tiempo | Conformidad del viaje |
| Guardia de barrera | Seguridad de la locación | Decidir en segundos | No |
| Gatekeeper | Contador o estudio jurídico | Que la evidencia sea defendible | Recomienda o bloquea |
| Expansión (Enterprise) | Operadoras y Tier-1 | Responsabilidad solidaria (art. 30 LCT), VMI, Ley 3338, RIGI | Contrato marco |

La PyME es el primer cliente porque decide en tres reuniones y paga con su caja. La operadora tarda 12-24 meses en homologar: es canal de validación, no primer pagador.

## A.6 Guion de demo (3 minutos)

Preparación: login hecho, seed corrido, pestaña abierta en `/empresas/3d/viajes`, teléfono listo, plan B grabado en video.

| Tiempo | Pantalla | Acción | Relato |
|---|---|---|---|
| 0:00-0:20 | — | — | "Un papel vencido puede frenar el cobro seis meses. Un camión rechazado, un equipo. No vendemos stock: vendemos que el viaje salga y que se cobre." |
| 0:20-0:40 | `/viajes` | Mostrar los 4 estados | "Cuatro viajes, cuatro situaciones: cerrado, bloqueado, listo y despachado con excepción." |
| 0:40-1:10 | V-0002 | Abrir el bloqueado | "Este no sale: RTO y licencia vencidas. El gate lo detectó antes de la tranquera." |
| 1:10-1:35 | V-0004 | Abrir el expediente | "Gate con excepción auditada, remito con CAI, custodia en tránsito y field ticket pendiente." |
| 1:35-1:50 | V-0004 | Conformar el ticket | "El cliente conforma el servicio. Esto es la prueba de conclusión que pide la FCEM." |
| 1:50-2:20 | Remito | Abrir y escanear el QR | "Remito digital con CAI del tenant, RG 5678/2025." |
| 2:20-2:45 | `/barrera` | Evaluar un despacho | "Patente, chofer, semáforo. Si falta algo, excepción con nombre, motivo y hora." |
| 2:45-3:00 | — | Cierre | "Cuatro objetos, tres flujos, una evidencia que la operadora acepta." |

**No abrir en la demo:** la home (posiciona como stock), la planta 3D ni el mapa territorial. Refuerzan el producto que la Opción A quiere dejar atrás.

## A.7 Claims: qué se puede decir y qué no

| Se puede decir | No se puede decir todavía |
|---|---|
| Legajo con vencimientos y hash SHA-256 | Alertas automáticas por mail o WhatsApp |
| Gate con severidad B/W/I y override con usuario, motivo y hora | Tabla `audit_log` genérica |
| Remito con CAI del tenant y QR verificable | Conservación automática por dos años |
| Field ticket con foto, firma, GPS y hash | OTP al receptor |
| Custodia con geocerca de 300 m y cadena de hash | Geocerca en el gate |
| Field ticket como respaldo de la conclusión del servicio | Emisión o integración de FCEM |
| Multiempresa con RLS forzado en el spine de compliance | RLS en todas las tablas |

**Regla:** si no está en la columna izquierda, no se dice en la reunión. Se anota como roadmap y se cotiza aparte.

## A.8 Preguntas para el equipo

**Para Matías (legal y económico):**

1. ¿La plataforma puede emitir remito con el CAI del tenant sin asumir rol de sujeto fiscal? ¿Cómo se redacta el contrato?
2. ¿La constancia de recepción con hash alcanza en una disputa o hace falta firma digital certificada (Ley 25.506)?
3. ¿Cómo tributa el SaaS en Ingresos Brutos de Neuquén?
4. ¿Qué exposición hay si el gate bloquea y el cliente pierde un turno?
5. ¿La plataforma es intermediaria bajo Ley 3338 o solo facilita la certificación?

**Para Javier (técnico y operativo):**

1. ¿Aceptamos pilotear con RLS parcial (custodia e inventario filtran por `company_id`, sin RLS)?
2. ¿El offline-first es P0 para el piloto o se puede medir primero cuántos viajes quedan sin registrar?
3. ¿El 3D se congela o se retira de la navegación pública para no reforzar el posicionamiento viejo?
4. ¿Quién mantiene el rule set cuando cambie una norma y con qué frecuencia se revisa?
5. ¿Cuál es el costo de infraestructura si entran 50 tenants con evidencia fotográfica?

## A.9 Cómo se decide

1. Reunión de 45 minutos con Matías, Javier y producto.
2. Se recorren las tres opciones y los criterios de A.2.
3. Cada uno marca A, B o C y escribe el motivo.
4. Si no hay unanimidad, decide el product owner y queda registrado el disenso.
5. La decisión se anota en la tabla 12.1 con fecha, dueño y estado "Vigente".

Hasta que eso pase, este anexo es una propuesta.
