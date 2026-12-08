# De WMS genérico a capa de cumplimiento neuquino

## Memorando legal y económico para Matías

| Campo | Detalle |
|---|---|
| Para | Matías — economista, perfil legal |
| De | Equipo de producto |
| Fecha | 7 de diciembre de 2026 |
| Estado | Borrador para revisión legal y económica |
| Alcance | Argentina. Foco: Neuquén / Vaca Muerta / Cuenca Neuquina |
| Objeto | Convertir un sistema de stock genérico en una plataforma de compliance, evidencia y despacho para Oil & Gas |

> **Aviso:** este documento es un insumo de producto, no un dictamen legal. Las normas citadas cambian con frecuencia. Cada regla debe validarse contra el texto oficial y con asesoría legal antes de codificarse. Las fuentes y el estado de verificación están al final.

---

## 1. Resumen ejecutivo

El sistema actual resuelve bien una parte del problema: ledger de doble entrada, control de stock, custodia con geocerca y trazabilidad. Pero un comprador de Vaca Muerta no paga por "ver el stock". Paga por tres cosas concretas:

1. **Que el camión entre a la barrera** sin perder un turno de equipo.
2. **Que la factura no se trabe** por una observación documental.
3. **Que la operadora pueda auditar** la cadena de responsables sin perseguir carpetas.

La diferencia entre un WMS genérico y un producto neuquino es una **capa de cumplimiento**: requisitos, evidencia, bloqueo y registro de excepciones. Esa capa es el producto, no un módulo accesorio.

> **Nota de estado:** esta conclusión es una **propuesta de producto**, no una decisión del equipo. Matías y Javier no la discutieron todavía. Las opciones y los tradeoffs están en el Anexo A de `docs/PRODUCT-DEFINITION.md`.

El checklist que revisamos tiene buena dirección, pero contiene **tres errores duros** y **un error de modelo**:

- **RUTA**: eliminada por Decreto 1109/2024. No existe más.
- **LiNTI**: eliminada por Decreto 196/2025. No existe más.
- **Res. ST 195/97**: abrogada por Res. 64/2022 (17.ª revisión ONU, MERCOSUR).
- **Carta de porte vs. guía minera**: no son el mismo documento. La guía de áridos/minerales es provincial.

Y le faltan **cinco gates locales** que son los que realmente pide Neuquén:

- **RIdE** (Registro Informático de Empleadores).
- **Registro Provincial de Empresas Hidrocarburíferas**.
- **RePGTyORE + CAE + MERE** (residuos especiales).
- **Seguro ambiental** (Ley 25.675, art. 22).
- **ANMAC** (explosivos, si se incluyen en el alcance).

La oportunidad económica está en tres palancas: **plazo de cobro** (FCEM y retención documental), **NPT evitado** (barrera y standby) y **contenido local** (Ley 3338 y RIGI 20%).

---

## 2. Tesis: por qué el stock solo no alcanza

Un WMS responde "¿dónde está el ítem?". El producto que necesita la cuenca responde:

- ¿Puede este chofer entrar a esta locación, hoy, con este vehículo y esta carga?
- ¿Qué documento falta, quién lo emite y hasta cuándo vale?
- ¿Qué evidencia queda si la operadora discute la recepción o el standby?
- ¿Qué pasa si el papel está vencido y el equipo queda parado?

El objeto de valor no es el inventario. Es el **legajo digital** de la empresa, el chofer, el vehículo y la carga, más el **gate** que decide si el viaje sale. El inventario sigue existiendo, pero pasa a ser un módulo del sistema operativo logístico, no el centro.

### 2.1 Quién compra, quién usa, quién audita

| Actor | Rol | Qué necesita |
|---|---|---|
| PyME proveedora / contratista | Compra el SaaS | No perder pagos, ordenar el legajo, cobrar más rápido |
| Chofer / operario | Usa la app o WhatsApp | Cargar evidencia con mínima fricción y sin señal |
| Guardia de barrera / site supervisor | Usa el gate | Decidir en segundos si el camión entra |
| Operadora | Audita | Verificar responsables y trazabilidad sin perseguir carpetas |
| Transportista | Usa el TMS | Asignar viajes sin que lo bloqueen por un papel |

El comprador y el usuario no son la misma persona. El diseño tiene que servir a los dos.

---

## 3. Correcciones normativas críticas

### 3.1 Los tres errores duros

| Ítem del checklist | Estado en 2026 | Norma vigente | Qué hacer en el producto |
|---|---|---|---|
| RUTA vigente | Eliminada | Decreto 1109/2024 (BO 19/12/2024) | Quitar el bloqueo. La CNRT sigue controlando en ruta. Para cargas internacionales, permiso de la CNRT |
| LiNTI con categoría para peligrosas | Eliminada | Decreto 196/2025 (BO 18/03/2025) | Validar licencia profesional C, D o E con psicofísico. Para peligrosas, certificado de formación de la ANSV |
| Res. ST 195/97 | Abrogada | Res. 64/2022 (Decisión MERCOSUR 15/2019, 17.ª revisión ONU) | Usar Anexo S del Decreto 779/95 + Res. 64/2022 + Ficha de Emergencia MERCOSUR |

**Consecuencia práctica:** un motor que exige RUTA o LiNTI bloquea a todos los transportistas. No es rigor: es un defecto funcional.

### 3.2 El error de modelo: carta de porte vs. guía minera

- **Carta de porte electrónica**: régimen de granos.
- **Guía de Mineral**: documento provincial para áridos y minerales. La emite la autoridad minera provincial, no ARCA.
- **Arena de fractura**: además de la guía, hay tasas provinciales. Entre Ríos fijó **$2.250/tonelada** por Decreto 1136/2025 (aproximadamente $74.000 por camión de 33 toneladas).

Si el sistema modela todo como "carta de porte", falla en todos los viajes de arena. La guía es multi-provincia y debe tratarse como un documento con jurisdicción, no como un campo libre.

---

## 4. Los cinco frentes, corregidos

| Frente | Normas clave | Regla operativa | Evidencia | Bloqueo |
|---|---|---|---|---|
| Fiscal | RG 5678/2025; RG 5866/2026; RG 5893/2026; Ley 27.440 | Remito con CAI antes del traslado; factura según conclusión del servicio; FCEM cuando corresponda | Remito PDF/QR, CAI, CAE, FCEM | Sin remito no hay despacho |
| Transporte | Decreto 779/95 Anexo S; Res. 64/2022; Decreto 1109/2024; Decreto 196/2025 | ONU, compatibilidad, ficha de emergencia, licencia, RTO/VTV, seguro | Documentos del vehículo, chofer y carga | Sin licencia, RTO/VTV o seguro no hay despacho |
| Ambiental / hidrocarburo | Ley 27.742; Ley 3338; Decreto 1342/2015; Ley 1875; Decreto 2263/2015; Ley 25.675 | Registro provincial, contenido local, MERE, seguro ambiental | Certificados, manifiesto, póliza | Sin registro o MERE no hay operación |
| Laboral / sindical | CCT 644/12; CCT 40/89; CCT 545/08; Ley 3468; Decreto 984/2025 | RIdE, ART, seguro de vida, apto, inducción, EPP | F931, nómina, pólizas, constancias | Sin ART o apto no hay ingreso a yacimiento |
| Datos / evidencia | Ley 25.326; Ley 25.506 | Multi-tenant, DPA, transferencia internacional, hash, timestamp | Evidencia de recepción y auditoría | No es bloqueo de despacho; es requisito contractual |

### 4.1 Fiscal

**Lo que está bien:** remito digital con CAI, emitido antes del traslado, disponible en el viaje, enviado al destinatario y conservado dos años (RG 5678/2025).

**Lo que falta:**

- **Facturación electrónica:** RG 5866/2026 (vigente desde 1/07/2026) y RG 5893/2026 (vigente desde 1/11/2026). Para servicios, se factura cuando se concluyen o se cobran, lo que ocurra primero. El **field ticket** es la prueba de la conclusión.
- **FCEM:** obligatoria para MiPyME que factura a empresa grande por **$5.549.862 o más**, desde el 14/04/2026. Plazo de aceptación tácita: **21 días corridos**, prorrogado hasta el 31/10/2027 por Res. 424/2026.
- **Aduana:** Corredor Aduanero Vaca Muerta (Res. DGA 16/2022 y 19/2022) para insumos importados.
- **No intermediar pagos:** si la plataforma paga fletes, puede quedar como agente de retención (SIRTAC, IIBB, IVA, Ganancias). En Fase 1, evitar.

**Rol fiscal de la plataforma:** el emisor del remito y de la factura es el tenant. El CAI pertenece al tenant. La plataforma es herramienta de emisión, no sujeto fiscal. Esto debe quedar escrito en el contrato.

### 4.2 Transporte

**Lo que está bien:** clasificación ONU, compatibilidad de estiba, MSDS/FDS, ficha de emergencia, RTO/VTV, seguro.

**Correcciones:**

- **RUTA y LiNTI eliminadas.** Reemplazar por licencia profesional + RTO/VTV + seguro + certificado ANSV para peligrosas.
- **Res. 64/2022**, no 195/97. La ficha es **Ficha de Emergencia MERCOSUR**.
- **Habilitación específica para sustancias peligrosas:** no alcanza con la RTO. Para cisternas y a granel hay revisión específica y, según el operador, certificado de limpieza/desgasificación.
- **Horas de manejo y descanso:** CNRT. Si no se capturan, no se puede probar que el viaje era legal.
- **Pesos y dimensiones:** para equipos sobredimensionados, permiso de tránsito de Vialidad Provincial.
- **Explosivos:** ANMAC, no solo ONU. Inscripción de usuario, polvorín habilitado y permiso de tránsito.

### 4.3 Ambiental e hidrocarburífero

**Lo que está bien:** Ley 27.742, Ley 3338, Ley 24.051, manifiesto, MTR.

**Correcciones:**

- **Neuquén tiene régimen propio:** Ley 1875 (T.O. 2267), Decreto 2263/2015, RePGTyORE, CAE y MERE. La Ley 24.051 es subsidiaria.
- **MERE:** el manifiesto es electrónico y lo emite el generador. La plataforma debe capturar el número, validar transportista habilitado y adjuntar el certificado de disposición final. No debe emitir su propio manifiesto.
- **Seguro ambiental:** obligatorio para actividades riesgosas (Ley 25.675, art. 22; Decreto 447/2019). Para transporte de peligrosos, Res. 177/2013 fija montos mínimos.
- **Registro Hidrocarburífero:** gate de empresa, renovación anual, Tasa Hidrocarburífera. Sin registro no hay homologación.
- **RIGI:** 20% de proveedores locales (art. 176 inc. l, Ley 27.742; Decreto 1366/2026). Oportunidad de reporte auditable.
- **ENARGAS:** regula gas. Para válvulas, bridas y OCTG, el marco es API/IRAM y la especificación del operador (API 6A/6D, 5CT, Q1). No usar ENARGAS como requisito universal.

### 4.4 Laboral y sindical

**Lo que está bien:** CCT 644/12, 40/89 y 545/08; ART con no repetición; seguro de vida; RC ampliada; aptos; inducción; EPP.

**Correcciones:**

- **CCT 644/12:** el ámbito oficial es **Río Negro y Neuquén**. La Pampa aparece en el nombre del sindicato y en algunas actas, pero la ficha del Ministerio registra RN y NQN. No hardcodear La Pampa.
- **No adjudicar el convenio.** Guardar el CCT declarado por el empleador, cruzar F931, recibo, ART y nómina, y dejar la decisión al auditor.
- **La razón económica es la responsabilidad solidaria:** la operadora puede responder por obligaciones del contratista (art. 30 LCT; Ley 22.250 en construcción). Por eso audita.
- **RIdE:** registro obligatorio de empleadores. Es llave para Compre Neuquino, Emplea Neuquén, Ley Kimun y proveedores del Estado.
- **Aptos médicos:** no guardar el contenido. Guardar estado, vencimiento, emisor y hash. Es dato sensible (Ley 25.326).

### 4.5 Datos y evidencia

**Lo que está bien:** multi-tenant, NDA, GPS, timestamp, hash.

**Correcciones:**

- **Un dibujo en pantalla no es firma digital.** La Ley 25.506 exige certificado para firma digital. Para el field ticket, construir una **constancia de recepción**: OTP, GPS en geocerca, foto, timestamp de TSA y hash del documento.
- **Transferencia internacional:** Neon y Vercel están en EE.UU. Si se guardan datos de choferes, geolocalización o documentos, aplica Ley 25.326. Se necesita base legal, cláusulas contractuales o consentimiento, inscripción de la base ante la AAIP y DPA con cada tenant.
- **Retención:** remitos dos años; laborales y fiscales, plazos mayores. Configurar por tipo de documento.
- **Secretos comerciales:** precios, consumo por pozo y ubicación exacta son información ultrasensible. NDA, control de acceso y auditoría de lecturas.

---

## 5. Gates locales de Neuquén

| Gate | Norma | Evidencia | Bloqueo | Observación |
|---|---|---|---|---|
| RIdE | Ley 3468, art. 7; Decreto 984/2025; Res. 9/2026 | Constancia de empadronamiento | Sin RIdE no hay Compre Neuquino ni proveedor del Estado | Empadronamiento dentro de 20 días de iniciada la actividad. Más de 3.300 empresas registradas |
| Registro Provincial de Empresas Hidrocarburíferas | Decreto 1342/2015; Res. 138/2025 | Certificado anual y pago de Tasa Hidrocarburífera | Sin registro no se opera como empresa del sector | Trámite 100% online desde 19/05/2026 |
| RePGTyORE + CAE + MERE | Ley 1875 (T.O. 2267); Decreto 2263/2015 | Inscripción, CAE, MERE y certificado de disposición final | Sin MERE no se mueve residuo especial | El generador emite el manifiesto; la plataforma lo captura |
| Seguro ambiental | Ley 25.675, art. 22; Decreto 447/2019; Res. 177/2013 | Póliza de caución o seguro | Sin póliza no debería operar el transportista de peligrosos | Es garantía de recomposición, no RC automotor |
| ANMAC | Ley 20.429; Ley 27.192; Decreto 302/83 | Inscripción de usuario, polvorín, permiso de tránsito | Sin habilitación no se transporta explosivo | Si no se quiere el universo, dejar explosivos fuera del MVP |

### 5.1 Compre Neuquino y RIGI

- **Ley 3338:** certificación del Centro PyME-ADENEU. Según la reglamentación difundida, 65 puntos y rangos A/B, con preferencia de 9% o 6%. Verificar el texto vigente y el puntaje aplicable.
- **Dato de mercado:** alrededor de 800 a 900 empresas certificadas hacia 2026 (dato periodístico, a confirmar con ADENEU).
- **RIGI:** 20% de compras a proveedores locales sobre el monto destinado a proveedores de bienes y obras. Decreto 1366/2026 amplía la definición de proveedor local. Las operadoras necesitan medirlo y demostrarlo.

La plataforma no certifica. **Ordena la evidencia** para que la certificación y la auditoría sean más rápidas.

---

## 6. Matriz mínima de requisitos

Niveles: **B** = bloquea el despacho; **W** = advierte y permite override con motivo; **I** = informativo.

### 6.1 Empresa

| Documento | Base | Evidencia | Nivel |
|---|---|---|---|
| Constancia de inscripción ARCA | Fiscal | PDF vigente | B |
| RIdE | Ley 3468 | Constancia | B para Compre Neuquino; W para operación |
| Registro Hidrocarburífero | Decreto 1342/2015 | Certificado anual | B para operar en yacimiento |
| Compre Neuquino | Ley 3338 | Certificado y rango | I / W |
| ART | Ley 24.557 | Póliza y nómina | B |
| Seguro de vida obligatorio | Decreto 1567/74 | Póliza | B |
| RC automotor | Ley 24.449 | Póliza | B |
| Seguro ambiental | Ley 25.675 | Póliza | B para peligrosos/residuos |
| F931 y nómina | Laboral | Constancia mensual | B |
| CCT declarado | Laboral | Declaración jurada | W |
| Programa HSE | Contractual | Documento | W / B según operador |
| ISO/API | Contractual | Certificado | I / W |

### 6.2 Vehículo

| Documento | Base | Evidencia | Nivel |
|---|---|---|---|
| Título y cédula | Registral | PDF | B |
| RTO / VTV | Nacional / provincial | Certificado vigente | B |
| Seguro RC | Ley 24.449 | Póliza | B |
| Habilitación para peligrosas | Res. 64/2022 | Certificado | B si aplica |
| Revisión de cisterna | Res. 64/2022 | Certificado | B si aplica |
| Permiso de tránsito | Vialidad Provincial | Permiso | B si sobredimensionado |
| GPS / telemetría | Contractual | API o dispositivo | W |

### 6.3 Chofer

| Documento | Base | Evidencia | Nivel |
|---|---|---|---|
| Licencia profesional C/D/E | Ley 24.449 | Licencia vigente | B |
| Psicofísico | Provincial | Certificado | B |
| Certificado ANSV para peligrosas | ANSV | Certificado | B si aplica |
| ART | Ley 24.557 | Constancia | B |
| Seguro de vida | Decreto 1567/74 | Póliza | B |
| Apto médico | Provincial / operador | Estado y vencimiento | B |
| Inducción de seguridad | Operador | Constancia | B |
| Entrega de EPP | Res. 299/2011 / operador | Recibo | B |
| Horas de manejo | CNRT | Registro | W |

### 6.4 Carga

| Documento | Base | Evidencia | Nivel |
|---|---|---|---|
| Remito con CAI | RG 5678/2025 | PDF/QR | B |
| Clasificación ONU | Res. 64/2022 | Ficha | B si peligrosa |
| MSDS / FDS | SGA / operador | PDF | B si peligrosa |
| Ficha de emergencia | Res. 64/2022 | PDF | B si peligrosa |
| Compatibilidad de estiba | Res. 64/2022 | Validación | B |
| MTR / certificado de calidad | API/IRAM / operador | PDF con colada | B para OCTG |
| Guía de Mineral | Provincial | PDF | B para áridos/minerales |
| MERE | Ley 1875 | Número y PDF | B para residuos |
| Documentación aduanera | ARCA | PDF | B si importado |

### 6.5 Operación

| Documento | Base | Evidencia | Nivel |
|---|---|---|---|
| Field ticket | Contractual / RG 5866 | PDF con evidencia | W / B para facturar |
| Constancia de recepción | Ley 25.506 / contractual | OTP, GPS, foto, hash | W |
| Standby | Contractual | Intervalos y firma | W |
| Gate in/out | Contractual | Geocerca y timestamp | I |
| Certificado de disposición final | Ley 1875 | PDF | B para residuos |

> La matriz es una base. Cada operadora agrega requisitos propios. Por eso el motor debe ser configurable por operadora, sitio, tipo de servicio y tipo de carga.

---

## 7. Implicancias de producto

### 7.1 Módulos

1. **Compliance vault:** documentos, vencimientos, evidencia y verificación.
2. **Gate de despacho:** evalúa requisitos y decide B/W/I.
3. **Remito digital:** CAI del tenant, PDF/QR, envío y conservación.
4. **Field ticket:** servicio, cantidades, standby, evidencia y constancia de recepción.
5. **Legajo digital:** vista exportable por empresa, chofer y vehículo.
6. **Contenido local:** reporte Ley 3338 y RIGI 20%.
7. **Logística inversa:** MERE, transportista habilitado y certificado final.

### 7.2 Modelo de datos mínimo

```text
parties            (empresa, CUIT, rol, registros)
documents          (tipo, emisor, número, vigencia, archivo, hash, estado)
requirements       (operadora, sitio, servicio, carga, documento, severidad)
rule_sets          (versión, vigencia, fuente, revisión legal)
assets             (vehículo, acoplado, cisterna, equipo)
people             (chofer, operario, certificaciones)
trips              (origen, destino, carga, estado, remito)
trip_stops         (geocerca, gate in/out, espera)
field_tickets      (servicio, período, estado, aprobación)
ticket_lines       (ítem/servicio, cantidad, unidad, tarifa)
standby_intervals  (inicio, fin, motivo, tarifa)
remitos            (punto de venta, número, CAI, PDF, QR)
mineral_guides     (provincia, número, toneladas, PDF)
waste_manifests    (MERE, generador, transportista, destino)
audit_log          (actor, acción, antes/después, IP, timestamp)
overrides          (regla, motivo, rol, evidencia, hash)
```

### 7.3 Máquina de estados

```text
draft → docs_pending → ready → dispatched → at_gate → unloading → closed → invoiced
```

La transición a `ready` se evalúa con `requirements`. Si hay un `B` pendiente, no avanza. Si hay un `W`, avanza con override registrado. El estado no se hardcodea: se deriva de las reglas vigentes.

### 7.4 Qué tenemos y qué falta

| Activo | Estado | Gap |
|---|---|---|
| Ledger de doble entrada | Implementado | Falta lote/serie, reservas, propietario vs. custodio |
| Custodia con geocerca y hash | Implementado | Falta OTP, offline y custodia por unidad |
| Mapa territorial | Implementado | Falta convertirlo en geocercas operativas |
| Multi-tenant | Básico | Falta RLS, SKU por empresa y cerrar endpoints públicos |
| Compliance | No existe | Es el módulo que vende |
| Field ticket / remito | No existe | Es el módulo que cobra |
| Order-to-delivery | No existe | `deliveries` solo está seedeado |
| Facturación | No existe | Integrar, no construir |

---

## 8. Impacto económico

### 8.1 Retención documental

Una observación documental puede retener el pago entre 6 y 12 meses (caso Procarg, noviembre de 2026). El costo para la PyME es el costo de capital de ese capital de trabajo:

```text
costo = monto de la factura × tasa mensual × meses de demora
```

Si una PyME factura $100 millones por mes y el 10% queda retenido seis meses, el impacto es directo sobre su liquidez. El SaaS se paga con una sola factura destrabada.

### 8.2 FCEM

La FCEM permite transformar una cuenta a cobrar en un título negociable. Con aceptación tácita a 21 días, el proveedor puede descontarla antes. La plataforma puede:

- Verificar si la operación supera el monto mínimo.
- Generar el field ticket que prueba la conclusión del servicio.
- Exportar los datos para la FCEM o integrarse con el sistema de facturación.

### 8.3 NPT y standby

El NPT se evita con dos cosas: que el camión entre y que la espera se mida. El field ticket con intervalos de standby y constancia de recepción convierte horas perdidas en facturación. La fórmula es:

```text
recupero = horas de standby × tarifa horaria × tasa de aceptación del cliente
```

Matías debe validar la tarifa y la tasa de aceptación con casos reales.

### 8.4 Arena de fractura

- Guía minera provincial.
- Tasa por tonelada (Entre Ríos: $2.250/tn; ~$74.000 por camión).
- Balanza y merma.
- Standby en cantera y en pozo.

Es el vertical con ROI más claro y el más fácil de explicar.

### 8.5 Contenido local

- Compre Neuquino: preferencia en contrataciones.
- RIGI: 20% de proveedores locales, con seguimiento bianual.
- La plataforma puede emitir un reporte auditable de compras locales por proyecto.

### 8.6 Modelo de ingresos sugerido

- Suscripción por empresa.
- Módulo por vehículo activo.
- Precio por field ticket o por viaje.
- Servicios de implementación y carga inicial del legajo.

Evitar el precio por transacción de pago en Fase 1: acerca a la plataforma al rol de agente de retención.

---

## 9. Riesgos legales y contractuales

1. **Responsabilidad por bloqueo.** Si la plataforma bloquea un viaje y el cliente pierde un turno, ¿quién responde? El contrato debe declarar que la plataforma es soporte de decisión, que el tenant es responsable de la veracidad documental y que todo override queda auditado.
2. **Rol fiscal.** El emisor del remito y la factura es el tenant. La plataforma no es sujeto fiscal. Debe quedar escrito.
3. **Datos personales.** DPA con cada tenant, base legal para transferencia internacional, minimización de datos sensibles, retención definida.
4. **CCT.** No adjudicar el convenio. Guardar la declaración y la evidencia.
5. **Portales de operadoras.** SRC, GRO y portales propios tienen términos de uso. La integración requiere autorización escrita.
6. **WhatsApp.** Política de Meta, opt-in, plantillas aprobadas y costos. No es un canal garantizado.
7. **Seguros.** Distinguir entre obligación legal (ART, vida, RC, ambiental) y exigencia contractual del operador (RC ampliada, no repetición, additional insured).
8. **Explosivos.** Si se incluyen, el régimen ANMAC es propio y de alto riesgo. Si no, dejar fuera del MVP.

---

## 10. Preguntas para Matías

1. ¿La plataforma, al generar remitos con el CAI del tenant, asume alguna responsabilidad fiscal o solo es herramienta de emisión? ¿Cómo se redacta el contrato?
2. ¿La plataforma es "intermediaria" bajo Ley 3338? ¿Debe certificarse o solo facilitar la certificación?
3. ¿Cómo se trata el SaaS en Ingresos Brutos de Neuquén: 3% general, 2% transporte o 5% plataformas? ¿Aplica Convenio Multilateral?
4. Si la plataforma cobra fletes, ¿se convierte en agente de retención? ¿Cómo evitarlo?
5. ¿Qué base legal usamos para la transferencia internacional de datos (Neon/Vercel) y para la geolocalización de choferes?
6. ¿La constancia de recepción con OTP, GPS y hash es suficiente para disputas de standby, o se necesita firma digital certificada?
7. ¿Cómo documentamos que la plataforma no reemplaza el MERE ni el Registro Hidrocarburífero?
8. ¿Qué exposición hay si la plataforma bloquea un despacho y el cliente pierde un turno de equipo?
9. ¿Cómo se trata la FCEM si el field ticket se disputa?
10. ¿Qué requisitos de seguro son legales y cuáles son contractuales del operador?

---

## 11. Fuentes y estado de verificación

### Verificadas en fuente oficial

- Decreto 1109/2024 (eliminación RUTA), BO 19/12/2024.
- Decreto 196/2025 (eliminación LiNTI), BO 18/03/2025.
- Res. 64/2022 (mercancías peligrosas, 17.ª revisión ONU), BO 25/08/2022.
- RG 5678/2025 (remito digital), ARCA.
- RG 5866/2026 y RG 5893/2026 (facturación electrónica).
- Ley 27.440 y Res. 424/2026 (FCEM).
- Ley 25.675, Decreto 447/2019 y Res. 177/2013 (seguro ambiental).
- Ley 1875 (Neuquén) y Decreto 2263/2015 (residuos especiales).
- Decreto 1342/2015 y Res. 138/2025 (Registro Hidrocarburífero).
- Ley 3468, Decreto 984/2025 y Res. 9/2026 (RIdE).
- Ley 27.742 y Decreto 1366/2026 (RIGI 20%).
- Ley 20.429 y Ley 27.192 (ANMAC).
- Ley 25.326 y Ley 25.506.
- CCT 644/12 (ámbito Río Negro y Neuquén).
- Decreto 779/95, Anexo S.
- Corredor Aduanero Vaca Muerta (Res. DGA 16/2022 y 19/2022).

### A verificar antes de codificar

- Puntaje y rangos exactos de Compre Neuquino (Ley 3338 y Decreto 2471/2022).
- Cantidad actual de empresas certificadas y de empresas en RePGTyORE.
- Plazos y condiciones de la memoria anual de residuos.
- Disposición ANSV vigente para el certificado de mercancías peligrosas.
- Frecuencia y alcance de RTO/VTV después del Decreto 196/2025.
- Requisitos específicos de cada operadora (SRC, GRO, portales propios).

### Enlaces de referencia

- [Eliminación del RUTA](https://www.argentina.gob.ar/noticias/el-gobierno-nacional-elimino-el-registro-unico-de-transporte-automotor-cargas)
- [Fin de la LiNTI](https://www.argentina.gob.ar/noticias/fin-de-la-linti-las-jurisdicciones-otorgaran-las-licencias-para-conductores-profesionales)
- [Res. 64/2022](https://www.boletinoficial.gob.ar/detalleAviso/primera/270218/20220825)
- [RG 5678/2025](https://www.argentina.gob.ar/noticias/el-gobierno-simplifica-los-tramites-para-el-traslado-de-mercaderia)
- [RG 5866/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/343656/20260629)
- [RG 5893/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/346598/20260831)
- [FCEM](https://www.argentina.gob.ar/servicio/emitir-una-factura-de-credito-electronica-mipyme)
- [Seguro ambiental](https://www.argentina.gob.ar/jefatura/ambiente/evaluacion-y-control-ambiental/seguro-ambiental)
- [Ley 1875 Neuquén](https://ambiente.neuquen.gov.ar/ley-1875-t-o-2267)
- [Registro Hidrocarburífero](https://www.contadurianeuquen.gob.ar/decreto-no-1342-2015-registro-provincial-de-empresas-hidrocarburiferas/)
- [RIdE](https://mintrabajoydh.neuquen.gob.ar/empadronamiento)
- [RIGI](https://www.argentina.gob.ar/economia/rigi/que-es)
- [ANMAC explosivos](https://www.argentina.gob.ar/seguridad/anmac/tramites/importadoresexportadores-explosivos)
- [CCT 644/12](https://www.oitcinterfor.org/sites/default/files/disposiciones_fp_convenios/CCT644_12.pdf)
- [Decreto 779/95 Anexo S](https://servicios.infoleg.gob.ar/infolegInternet/anexos/30000-34999/30389/texactdto779-1995-anexoS.htm)

---

## 12. Anexo: glosario

- **CAI:** Código de Autorización de Impresión. Lo obtiene el emisor del remito.
- **CAE:** Código de Autorización Electrónico. Se usa en facturas electrónicas.
- **FCEM:** Factura de Crédito Electrónica MiPyME.
- **MERE:** Manifiesto Electrónico de Residuos Especiales de Neuquén.
- **RePGTyORE:** Registro Provincial de Generadores, Transportistas y Operadores de Residuos Especiales.
- **RIdE:** Registro Informático de Empleadores de Neuquén.
- **NPT:** Non-Productive Time. Tiempo de equipo parado.
- **Legajo digital:** conjunto verificable de documentos de una empresa, chofer, vehículo o carga.
- **Gate:** regla que decide si un viaje puede despacharse.
- **Override:** excepción autorizada a un bloqueo, con motivo y responsable.
