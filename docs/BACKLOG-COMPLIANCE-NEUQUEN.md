# Backlog de compliance y contexto local

## Plataforma logística y de stock para Oil & Gas — Cuenca Neuquina

| Campo | Detalle |
|---|---|
| Para | Javier |
| De | Equipo de producto |
| Fecha | 7 de diciembre de 2026 |
| Estado | Propuesta para priorización |
| Documento base | `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md` |
| Alcance | Argentina. Foco: Neuquén / Vaca Muerta / Cuenca Neuquina |

> Este backlog traduce el análisis legal y local en tickets de desarrollo. Las reglas legales deben validarse con Matías antes de codificarse. La normativa cambia; el motor debe ser configurable y versionado, no hardcodeado.

---

## 1. Resumen para Javier

La plataforma no debe competir como un WMS genérico. El producto que se vende en Vaca Muerta es una **capa de cumplimiento, evidencia y despacho** entre el depósito del proveedor y la locación del pozo.

Cinco ideas fuerzan el rediseño:

1. **El dolor no es el stock, es el papel.** Una observación documental puede retener una factura entre 6 y 12 meses. El ROI es evitar esa retención.
2. **La barrera es el momento de verdad.** Si el sistema no puede decidir en segundos si un camión entra, no sirve.
3. **El objeto de valor es el legajo digital**, no el inventario. Empresa, chofer, vehículo y carga, con evidencia y vencimientos.
4. **El contenido local es el moat.** RIdE, Registro Hidrocarburífero, RePGTyORE/MERE, Compre Neuquino y RIGI 20% no los da ningún SaaS global.
5. **La normativa cambió.** RUTA y LiNTI fueron eliminadas; la Res. 195/97 fue abrogada. Un motor que las exige bloquea a todos los transportistas.

El backlog tiene **35 tickets en 9 categorías**. El MVP son los P0: motor de requisitos, vault documental, gate, remito, field ticket, evidencia, RLS y object storage.

---

## 2. Cómo leer este backlog

### Prioridades

| Código | Significado |
|---|---|
| **P0** | MVP. Sin esto no se puede pilotear en campo |
| **P1** | Siguiente iteración. Completa el caso de uso y la venta |
| **P2** | Después. Verticales, integraciones profundas o reporting avanzado |

### Niveles de bloqueo

| Código | Significado |
|---|---|
| **B** | Bloquea el despacho o el acceso |
| **W** | Advierte y permite override con motivo y responsable |
| **I** | Solo registra información |

### Tamaños relativos

| Código | Complejidad |
|---|---|
| **S** | Días |
| **M** | Una a dos semanas |
| **L** | Más de dos semanas o depende de terceros |

### Definition of Done común

- Tests automatizados del flujo crítico.
- Autorización por rol y por tenant.
- Registro en `audit_log` de toda decisión y override.
- Sin endpoints públicos de datos operativos.
- Documentación de la regla y su fuente legal.
- Validación legal de la regla antes de activarla en producción.

---

## 3. Categorías y tickets

## A. Núcleo de compliance

- **LEG-01 · Motor de requisitos configurable** — `P0` · `L`
  - **Qué:** reemplazar reglas hardcodeadas por una tabla `requirements` versionada por operadora, sitio, tipo de servicio y tipo de carga.
  - **AC:** CRUD, `effective_from`, `severity` (B/W/I), `source` y `legal_review`; el gate consume la tabla; agregar una operadora nueva no requiere deploy.
  - **Por qué:** cada operadora tiene su matriz. El conocimiento regulatorio es el activo, no el código.

- **LEG-02 · Document vault con vencimientos** — `P0` · `M`
  - **Qué:** `documents` con tipo, emisor, número, vigencia, archivo, hash y estado (`pending|valid|expiring|expired|rejected`).
  - **AC:** carga, verificación, alertas a 30/15/7 días e historial de versiones; no se guarda el contenido de aptos médicos, solo estado y hash.
  - **Por qué:** el legajo vencido es la causa principal de rechazo en barrera.

- **LEG-03 · Gate de despacho con override auditado** — `P0` · `M`
  - **Qué:** `can_dispatch(trip)` devuelve B/W/I con motivos.
  - **AC:** un B impide el despacho; un W permite override con rol, motivo y evidencia; todo queda en `audit_log`; el semáforo es una vista, no un `if`.
  - **Por qué:** la decisión tiene que ser explicable ante la operadora y ante un reclamo.

- **LEG-04 · Legajo digital exportable** — `P0` · `M`
  - **Qué:** vista por empresa, chofer y vehículo, lista para la auditoría de la operadora.
  - **AC:** PDF/QR con estado de cada documento, evidencia adjunta y fecha de emisión; mismo output para WhatsApp y para la barrera.
  - **Por qué:** es el artefacto que se vende y el que evita la retención del pago.

- **LEG-05 · Plantillas por operadora** — `P1` · `M`
  - **Qué:** seeds de requisitos para YPF (SRC), PAE (GRO), Vista, Tecpetrol y Pluspetrol.
  - **AC:** al menos una plantilla completa, editable, con marca de “revisión legal pendiente”.
  - **Por qué:** la matriz por operadora es conocimiento propietario y acelera la implementación.

---

## B. Fiscal y documentos

- **FIS-01 · Remito digital con CAI del tenant** — `P0` · `L`
  - **Qué:** rangos de CAI por punto de venta, numeración, PDF/QR, envío al destinatario y conservación dos años.
  - **AC:** no se reutiliza un número; el PDF es inmutable; el emisor fiscal es el tenant, no la plataforma.
  - **Por qué:** RG 5678/2025 permite remito digital sin impresión, pero exige CAI, disponibilidad en el viaje y conservación.

- **FIS-02 · Exportación a facturación y FCEM** — `P1` · `M`
  - **Qué:** del field ticket a los datos de factura; detección del umbral FCEM ($5.549.862) y del plazo de 21 días.
  - **AC:** export CSV/API, sin motor fiscal propio; alerta si la operación es FCEM y el CBU no está registrado.
  - **Por qué:** la FCEM transforma una cuenta a cobrar en un título negociable. Es una palanca de cobro, no un adorno.

- **FIS-03 · Guía de Mineral multi-provincia** — `P1` · `M`
  - **Qué:** documento provincial para áridos/minerales, con número, toneladas, jurisdicción y PDF.
  - **AC:** bloquea el viaje de arena si falta; soporta Neuquén, Río Negro y Entre Ríos; no se confunde con carta de porte.
  - **Por qué:** la carta de porte es de granos; la guía minera es provincial. Modelarlas igual rompe el vertical de arena.

- **FIS-04 · Estado aduanero Vaca Muerta** — `P2` · `M`
  - **Qué:** estado y documentación del Corredor Aduanero Vaca Muerta para insumos importados.
  - **AC:** campo de estado y documento; bloqueo si la carga es importada y falta el respaldo.
  - **Por qué:** OCTG y equipos importados necesitan trazabilidad aduanera.

---

## C. Transporte y mercancías peligrosas

- **TRA-01 · Clasificación ONU y compatibilidad de estiba** — `P0` · `M`
  - **Qué:** campos por SKU: número ONU, clase, grupo de embalaje y compatibilidad.
  - **AC:** validación al cargar; bloqueo si hay incompatibilidad; el listado sigue la Res. 64/2022, no la 195/97.
  - **Por qué:** la normativa vigente es la 17.ª revisión ONU incorporada por Res. 64/2022.

- **TRA-02 · Gate de chofer y vehículo post-RUTA/LiNTI** — `P0` · `M`
  - **Qué:** licencia C/D/E, psicofísico, RTO/VTV, seguro y certificado ANSV para peligrosas.
  - **AC:** no existen campos de RUTA ni LiNTI; sin licencia, RTO/VTV o seguro no hay despacho.
  - **Por qué:** RUTA fue eliminada por Decreto 1109/2024 y LiNTI por Decreto 196/2025.

- **TRA-03 · Pack de emergencia y FDS/MSDS** — `P0` · `S`
  - **Qué:** adjunto automático de Ficha de Emergencia MERCOSUR y FDS al viaje.
  - **AC:** PDF disponible en la app sin señal; versión vigente; bloqueo si la carga es peligrosa y falta.
  - **Por qué:** el chofer debe portar la ficha y la FDS; la operadora lo controla en barrera.

- **TRA-04 · Permisos de carga sobredimensionada y horas de manejo** — `P2` · `M`
  - **Qué:** permiso de Vialidad Provincial y registro de horas/descanso.
  - **AC:** campo por viaje, alerta de vencimiento y reporte para CNRT.
  - **Por qué:** rigs y frac pumps requieren permisos; las horas de manejo son controladas en ruta.

---

## D. Laboral y acceso a yacimiento

- **LAB-01 · RIdE y Registro Hidrocarburífero** — `P0` · `M`
  - **Qué:** documentos de empresa con vigencia anual.
  - **AC:** sin RIdE no se habilita Compre Neuquino; sin Registro Hidrocarburífero no se habilita acceso a yacimiento; alertas de renovación.
  - **Por qué:** son gates locales obligatorios y llave para programas provinciales.

- **LAB-02 · ART con no repetición, seguro de vida y RC** — `P0` · `M`
  - **Qué:** pólizas, límites, asegurado adicional y vencimiento.
  - **AC:** bloqueo si falta o está vencida; distingue obligación legal de exigencia contractual del operador.
  - **Por qué:** la operadora puede responder solidariamente por el contratista y audita por eso.

- **LAB-03 · Wallet de acceso del trabajador** — `P0` · `M`
  - **Qué:** apto, inducción, EPP y certificaciones por persona.
  - **AC:** QR por trabajador; bloqueo en barrera; no se almacena el contenido médico, solo estado, emisor y vencimiento.
  - **Por qué:** el control de ingreso es por persona, no solo por empresa.

- **LAB-04 · Declaración de CCT, sin adjudicación** — `P1` · `S`
  - **Qué:** el empleador declara el convenio; el sistema cruza F931, nómina, recibo y ART.
  - **AC:** solo genera warning; el auditor decide; historial de declaraciones.
  - **Por qué:** el software no debe adjudicar CCT; debe ordenar la evidencia.

---

## E. Ambiental e hidrocarburífero

- **AMB-01 · RePGTyORE + CAE** — `P1` · `M`
  - **Qué:** registro provincial de generadores, transportistas y operadores de residuos especiales.
  - **AC:** número, certificado y vigencia; bloqueo si el transportista de residuos no está habilitado.
  - **Por qué:** Neuquén tiene régimen propio (Ley 1875 y Decreto 2263/2015).

- **AMB-02 · Captura de MERE** — `P1` · `M`
  - **Qué:** número de manifiesto electrónico, generador, transportista, destino y certificado final.
  - **AC:** no se genera un manifiesto propio; se adjunta el MERE; bloqueo si falta para residuo especial.
  - **Por qué:** el manifiesto lo emite el generador; la plataforma lo captura y valida.

- **AMB-03 · Seguro ambiental** — `P1` · `S`
  - **Qué:** póliza de caución o seguro con monto mínimo asegurable.
  - **AC:** documento obligatorio para peligrosos/residuos; alerta de vencimiento; distinto de la RC automotor.
  - **Por qué:** Ley 25.675, art. 22; Decreto 447/2019; Res. 177/2013 para transporte de peligrosos.

- **AMB-04 · Reporte de contenido local Ley 3338 / RIGI 20%** — `P2` · `M`
  - **Qué:** etiqueta de proveedor local, monto y proyecto.
  - **AC:** PDF/CSV auditable; no certifica, solo reporta; preparado para seguimiento bianual del RIGI.
  - **Por qué:** las operadoras necesitan demostrar compras locales; es un argumento de venta.

---

## F. Datos, evidencia y seguridad

- **DAT-01 · RLS y rol de base con mínimo privilegio** — `P0` · `M`
  - **Qué:** aislamiento por tenant a nivel base de datos.
  - **AC:** ninguna consulta cruza empresas; se cierran los endpoints públicos de stock y GPS; test de penetración básico.
  - **Por qué:** hoy hay lecturas públicas de inventario y posiciones. En un SaaS real es un incidente de confidencialidad.

- **DAT-02 · Object storage para evidencia** — `P0` · `M`
  - **Qué:** fotos, firmas y PDFs fuera de Postgres.
  - **AC:** S3/R2 con URLs firmadas, política de retención y borrado; se eliminan los data URLs.
  - **Por qué:** las fotos en base de datos no escalan y complican la retención.

- **DAT-03 · Paquete de evidencia de recepción** — `P0` · `M`
  - **Qué:** OTP + GPS en geocerca + foto + hash + timestamp de TSA.
  - **AC:** verificación de hash, timestamp verificable y auditoría; no se vende como “firma digital”.
  - **Por qué:** la firma dibujada no es firma digital bajo Ley 25.506; la evidencia compuesta sí sirve para disputas.

- **DAT-04 · DPA, privacidad y transferencia internacional** — `P0` · `S`
  - **Qué:** mapa de datos, base legal, retención y cláusulas por Neon/Vercel.
  - **AC:** DPA firmable con cada tenant; checklist de inscripción AAIP; política de geolocalización.
  - **Por qué:** los proveedores cloud están en EE.UU. y se tratan datos de choferes y geolocalización.

---

## G. Producto, UX e integraciones

- **PRO-01 · Intake por WhatsApp con OCR** — `P0` · `L`
  - **Qué:** el chofer manda foto del remito o ticket; OCR propone un borrador; humano confirma.
  - **AC:** idempotencia, deduplicación, fallback a carga manual.
  - **Benchmark:** TMS Agro ya lo hace en granos. Es tabla de entrada, no diferencial.

- **PRO-02 · PWA offline-first** — `P0` · `L`
  - **Qué:** cola de eventos y reintentos para barrera y pozo.
  - **AC:** funciona sin señal, resuelve conflictos y sincroniza al volver.
  - **Benchmark:** RigER y Valbará ofrecen app de chofer offline.

- **PRO-03 · Field ticket + standby** — `P0` · `M`
  - **Qué:** líneas, cantidades, tarifa, intervalos de espera y aprobación.
  - **AC:** PDF con evidencia; estados `draft|submitted|approved|disputed|invoiced`; base para 3-way match.
  - **Benchmark:** RigER y Enverus OpenInvoice.

- **PRO-04 · Dashboard de excepciones** — `P1` · `M`
  - **Qué:** viajes en riesgo, documentos por vencer, demoras en barrera y bloqueos.
  - **AC:** alertas accionables, priorizadas por impacto.
  - **Benchmark:** project44 / FourKites.

- **PRO-05 · 3-way match field ticket / contrato / factura** — `P2` · `L`
  - **Qué:** conciliación automática.
  - **AC:** detecta diferencias de cantidad, tarifa y standby; reporte de disputa.
  - **Benchmark:** Enverus OpenInvoice.

---

## H. Inventario específico Oil & Gas

- **INV-01 · Lotes, colada y MTR** — `P1` · `M`
  - **Qué:** trazabilidad por lote/heat number y certificado de calidad.
  - **AC:** sin MTR no se despacha OCTG; el certificado queda vinculado al lote y al remito.
  - **Por qué:** las operadoras exigen trazabilidad documental por colada.

- **INV-02 · Propietario vs. custodio (VMI/consignación)** — `P1` · `L`
  - **Qué:** stock de una empresa en el predio de otra.
  - **AC:** `owner_company_id` + `custodian_company_id`; balances y custodia cruzada.
  - **Por qué:** el modelo actual tiene un solo `company_id` y no representa consignación en base de operadora.

- **INV-03 · Reservas y SKU por empresa** — `P0` · `S`
  - **Qué:** `unique(company_id, sku)` y reserva al confirmar orden.
  - **AC:** no hay colisión de SKU entre tenants; se libera al cancelar; el stock reservado no se despacha dos veces.
  - **Por qué:** hoy `items.sku` es único global. Es una deuda de multi-tenant.

---

## I. Economía y operación

- **BIZ-01 · Tablero DSO y retención documental** — `P1` · `M`
  - **Qué:** días de “carga → factura”, viajes bloqueados, causas de rechazo y documentos vencidos en barrera.
  - **AC:** una métrica por etapa; exportable para el socio económico.
  - **Por qué:** el ROI se mide en días de cobro, no en cantidad de dashboards.

- **BIZ-02 · Liquidación de arena** — `P2` · `L`
  - **Qué:** guía + toneladas + balanza + standby + tasa provincial.
  - **AC:** conciliación por viaje; diferencias de tonelaje; reporte para el dador de carga.
  - **Por qué:** es el vertical con ROI más claro y el más fácil de explicar.

---

## 4. Orden sugerido de sprints

| Sprint | Tickets | Objetivo |
|---|---|---|
| 1 | LEG-01, LEG-02, LEG-03, DAT-01, DAT-02, FIS-01 | Motor, vault, gate, seguridad y remito |
| 2 | TRA-01, TRA-02, TRA-03, LAB-01, LAB-02, LAB-03, PRO-01, PRO-02, PRO-03 | Transporte, acceso, WhatsApp, offline y field ticket |
| 3 | AMB-01, AMB-02, AMB-03, FIS-02, FIS-03, INV-01, INV-02, INV-03 | Residuos, FCEM, guía minera y modelo O&G |
| 4 | LEG-04, LEG-05, PRO-04, BIZ-01, AMB-04 | Legajo, plantillas, excepciones y métricas |
| Después | FIS-04, TRA-04, PRO-05, BIZ-02 | Aduana, sobredimensionados, 3-way match y arena |

---

## 5. Dependencias críticas

| Ticket | Depende de | Motivo |
|---|---|---|
| LEG-03 | LEG-01 | El gate necesita el motor de requisitos |
| LEG-04 | LEG-02, DAT-02 | El legajo necesita documentos y storage |
| LEG-05 | LEG-01 | Las plantillas son datasets del motor |
| FIS-01 | Datos de CAI por tenant | Sin rango de CAI no se numera |
| TRA-01 | Clasificación de SKU | Sin ONU no hay compatibilidad |
| PRO-02 | DAT-02 | La cola offline necesita storage de evidencia |
| INV-02 | Cambio de esquema | Requiere owner/custodian en balances |
| BIZ-01 | LEG-03, PRO-03 | Sin gate ni ticket no hay métricas |

---

## 6. Riesgos de implementación

1. **Reglas legales cambiantes.** Versionar `requirements` y `rule_sets`; no hardcodear.
2. **Requisitos por operadora.** Cada una tiene su matriz y su portal; el producto debe configurarse, no programarse.
3. **Integración fiscal.** El CAI es del tenant; no convertirse en emisor ni en proveedor fiscal.
4. **Datos sensibles.** No almacenar contenido médico; minimizar geolocalización y definir retención.
5. **WhatsApp.** Política de Meta, plantillas y costos; no es un canal garantizado.
6. **Responsabilidad por bloqueo.** El contrato debe declarar soporte de decisión, responsabilidad del tenant y override auditado.
7. **Deuda actual.** `items.sku` global, endpoints públicos y fotos en Postgres deben resolverse antes del piloto.

---

## 7. Métricas de éxito del MVP

- Porcentaje de viajes con legajo completo al primer intento.
- Porcentaje de viajes bloqueados por documentación y causa raíz.
- Tiempo desde carga hasta emisión de field ticket.
- Días desde field ticket hasta factura.
- Horas de standby capturadas y facturadas.
- Tasa de rechazo documental en la barrera.
- DSO de las empresas piloto.

---

## 8. Fuera de alcance del MVP

- RUTA y LiNTI (eliminadas).
- Adjudicación de CCT.
- Motor de facturación fiscal propio.
- Pagos de fletes o intermediación financiera.
- Manifiesto ambiental propio.
- RFID, visión artificial, drones.
- Marketplace o torre de control multi-proveedor.
- Ruteo optimizado.

---

## 9. Referencias

- `docs/MEMO-COMPLIANCE-NEUQUEN-2026.md` — análisis legal y local completo.
- Decreto 1109/2024 (RUTA).
- Decreto 196/2025 (LiNTI).
- Res. 64/2022 (mercancías peligrosas).
- RG 5678/2025, RG 5866/2026 y RG 5893/2026 (remito y facturación).
- Ley 27.440 y Res. 424/2026 (FCEM).
- Ley 25.675, Decreto 447/2019 y Res. 177/2013 (seguro ambiental).
- Ley 1875 y Decreto 2263/2015 (residuos especiales, Neuquén).
- Decreto 1342/2015 y Res. 138/2025 (Registro Hidrocarburífero).
- Ley 3468, Decreto 984/2025 y Res. 9/2026 (RIdE).
- Ley 3338 (Compre Neuquino) y Ley 27.742 / Decreto 1366/2026 (RIGI).
- Ley 20.429 y Ley 27.192 (ANMAC).
- Ley 25.326 y Ley 25.506.
