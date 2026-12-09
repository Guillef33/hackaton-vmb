# Pitch de 2 minutos

> **Documento del posicionamiento anterior (capa de cumplimiento).** El pivote
> vigente es el centro de distribución: ver
> [`docs/CENTRO-DISTRIBUCION.md`](CENTRO-DISTRIBUCION.md). Este guion se conserva
> como referencia, no como discurso del demo actual.

## Transportista PyME de Vaca Muerta — guion, persona y Q&A de alcance

| Campo | Detalle |
|---|---|
| Objeto | Guion de pitch de 2 minutos, buyer persona y respuestas de alcance |
| Duración | 2:00 — 0:30 problema, 1:00 solución, 0:30 beneficio y cierre |
| Base | `docs/PLAYBOOK-COMERCIAL-2026.md`, `docs/GTM-CUENCA-NEUQUINA-2026.md`, `docs/PRODUCT-DEFINITION.md` (Anexo A) |
| Estado | **Borrador para ensayo.** Asume la Opción A del Anexo A: capa de cumplimiento, no WMS |
| Regla | Si el equipo elige otra opción, este guion se reescribe. No mezclar discursos en el escenario |

> **Cómo se usa.** La columna "Relato" se dice casi literal: está medida en palabras para entrar en el tiempo. Lo que está entre corchetes no se dice, es una marca para quien presenta. El Q&A de la sección 5 no se lee: se tiene a mano para las preguntas del jurado.

---

## 1. Buyer persona

**Nombre interno:** "el que ya factura y no cobra".

| Rol | Quién es | Qué le importa | Qué firma |
|---|---|---|---|
| **Comprador** | Dueño o socio gerente de PyME transportista o proveedora neuquina. 15-80 empleados, USD 2-15 M/año | Liquidez, no perder el contrato, no sumar administrativos | El contrato y el pago |
| **Usuario diario** | Administrativa/o de legajos y facturación. Vive en un Excel, una carpeta de Drive y un grupo de WhatsApp | Que no se le venza nada y que no le rechacen el "Habilita" | Nada, pero define si el producto vive o muere |
| **Usuario de campo** | Chofer, operador de hidrogrúa, despachante | Que la app no lo haga perder tiempo en la barrera | La conformidad del viaje |
| **Gatekeeper** | Contador o estudio jurídico del proveedor | Que la evidencia sea defendible | Recomienda o bloquea |
| **Beneficiario** | Operadora o Tier-1 que contrata | Que el proveedor no le genere pasivo | Nada en esta etapa |

**Lo que hay que tener claro antes de hablar:**

- El comprador **no compra cumplimiento**. Compra que le paguen. El compliance es el mecanismo, no la propuesta de valor.
- La PyME decide en tres reuniones y paga con su caja. La operadora tarda 12-24 meses en homologar: es canal de validación, no primer pagador.
- Un caso testigo con nombre: Procarg (Natalia Amerio) declaró que una observación documental puede estirar el cobro entre seis meses y un año. Es un caso, no un plazo general. Decirlo así.

**Frase que le habla:** *"Cada mes tenés entre 6 y 12 meses de caja frenados por una observación que se resuelve con un PDF. Te damos el PDF antes de que te lo pidan."*

---

## 2. Mapa de tiempos

| Tiempo | Bloque | Objetivo | Palabras |
|---|---|---|---|
| 0:00-0:30 | Problema | Que el jurado sienta el costo de la demora en la caja del transportista | ~90 |
| 0:30-1:30 | Solución | Cuatro pasos concretos, un objeto por paso | ~145 |
| 1:30-2:00 | Beneficio y cierre | Tres resultados medibles y una pregunta que abre el piloto | ~75 |

**Regla de ensayo:** si te pasás de 2:00, el recorte es en el bloque de solución. Se saca la frase del reporte final. No se recorta el problema ni el cierre: ahí está el pitch.

---

## 3. Guion literal

### 0:00-0:30 — El problema

> "Un transportista de Añelo termina el servicio, factura y espera. Treinta, sesenta, noventa días. Si Compras le observa un papel —la ART del chofer, el RTO del camión, una firma— la espera se estira a seis meses o a un año. El trabajo está hecho, la plata no entra, y sigue pagando sueldos y combustible con su caja.
>
> No le falta un sistema de stock: le falta la prueba de que el viaje salió en regla y de que el servicio se terminó. Hoy esa prueba la arma a mano, en Excel y WhatsApp."

*[Marca: acá se nombra a la persona, no al mercado. Un transportista, no "las PyMEs".]*

### 0:30-1:30 — La solución

> "Construimos esa prueba en cuatro pasos.
>
> **Uno: el legajo.** Empresa, chofer y vehículo, cada documento con su vigencia y un hash.
>
> **Dos: la barrera.** Antes de que el camión salga, el sistema evalúa los requisitos de esa operadora, ese sitio y esa carga: listo, con advertencia o bloqueado. Si deciden salir igual, queda el nombre, el motivo y la hora. El sistema no decide por vos: te deja el antecedente.
>
> **Tres: el viaje.** Remito digital con CAI propio y QR verificable, y cadena de custodia con foto, firma y GPS en cada traspaso.
>
> **Cuatro: el field ticket.** Ítems, horas de espera y la conformidad de quien recibe. Esa es la prueba de que el servicio se concluyó.
>
> Y todo cierra en un reporte que se manda a Compras tal como está."

*[Marca: los cuatro pasos se cuentan con los dedos. Si el jurado no puede repetirlos, el pitch falló.]*

### 1:30-2:00 — Beneficio y cierre

> "Con eso pasan tres cosas. Facturás antes, porque la evidencia viaja con el viaje. Las horas de espera que hoy regalás se facturan con respaldo. Y cuando te observan, respondés con un expediente, no con un mail.
>
> No reemplazamos tu SAP ni tu Excel: producimos el PDF que hace que te paguen.
>
> Un solo mes de cobro destrabado paga el año. ¿Lo medimos con tus números en cuatro semanas?"

*[Marca: la última frase es una pregunta, no un "gracias". Se cierra pidiendo el piloto, no aplausos.]*

---

## 4. Qué no se dice

| Se puede decir | No se puede decir todavía |
|---|---|
| Legajo con vencimientos y hash SHA-256 | "Alertas automáticas por mail/WhatsApp": no hay notificación |
| Gate con severidad B/W/I y override con usuario, motivo y hora | "audit_log": la tabla no existe; el registro está en `dispatch_checks` y en los eventos de custodia |
| Remito digital con CAI del tenant, QR y verificación pública | "Conservación automática por 2 años": es obligación legal, no función implementada |
| Field ticket con ítems, espera, foto, firma, GPS y hash | "OTP al receptor": no está construido |
| Custodia con geocerca de 300 m, foto, firma y cadena de hash | "Geocerca en el gate": la geocerca es de custodia |
| Multiempresa con RLS y roles | "Integrado con SRC/GRO/SAP": no hay integración; hay exportación |

**Regla:** si un claim no está en la columna izquierda, no entra en el escenario. Si el jurado lo pide, se anota como roadmap.

---

## 5. Cinco preguntas del jurado

### P1. "¿Esto está construido o es una demo?"

> "Está construido y corriendo en producción. Legajo con vencimientos y hash, gate con severidad, remito con CAI y QR, custodia con geocerca, field ticket con firma y GPS. Lo que no está: alertas automáticas, offline y los reportes Ley 3338/RIGI. La demo es la base real con datos seed, no un mockup."

**Resuelto:** legajo, gate, remito, custodia, field ticket, multiempresa con RLS.
**No resuelto:** notificaciones, offline, reportes regulatorios, integraciones.

### P2. "¿Se integra con SAP, el SRC de YPF o el GRO de PAE?"

> "Hoy no. Exportamos PDF y CSV. Integrar con un portal de operadora requiere autorización escrita de esa operadora y es un proyecto aparte, no un switch. No lo prometemos."

**Resuelto:** exportación PDF/CSV.
**No resuelto:** API con SRC, GRO, SAP Ariba.

### P3. "¿Y si el chofer no tiene señal en el pozo?"

> "El offline no está construido. La evidencia se captura donde hay señal: en la barrera, en el depósito o al volver a cobertura. Foto y firma quedan en el teléfono y suben después. En el piloto medimos cuántos viajes quedan sin registrar; si el número es alto, el offline entra como desarrollo pagado."

**Resuelto:** captura diferida de foto y firma.
**No resuelto:** offline-first completo.

### P4. "¿Qué pasa si el sistema me bloquea un camión y pierdo el turno?"

> "El sistema no bloquea solo. Vos configurás qué documento es bloqueante y cuál es solo advertencia. Si falta uno bloqueante, te avisa; la decisión de salir es tuya. Si autorizás, queda con tu nombre, el motivo y la hora. La plataforma es soporte de decisión: la responsabilidad documental es del tenant y eso queda en el contrato."

**Resuelto:** severidad configurable, override auditado, tope de responsabilidad en contrato.
**No resuelto:** nada pendiente acá. Es una decisión de producto, no una feature.

### P5. "¿La operadora acepta esta evidencia?"

> "Es el riesgo principal y no lo voy a maquillar. La evidencia está armada sobre los requisitos que la operadora ya pide —ART, RTO, inducción, registro hidrocarburífero— y el remito sigue la RG 5678/2025. Que Compras la acepte se valida con el primer piloto, no en este pitch. Si no la acepta, esto vale menos."

**Resuelto:** la evidencia cubre los requisitos documentados.
**No resuelto:** la aceptación formal de cada operadora. Es la hipótesis a validar.

### Si preguntan por el resto

| Pregunta | Respuesta corta |
|---|---|
| ¿Emiten FCEM? | "No. Producimos el field ticket que prueba la conclusión del servicio. La aceptación tácita a 21 días la corre el cliente." |
| ¿Es un marketplace de fletes? | "No. No intermediamos fletes ni pagos. Esa es una frontera legal." |
| ¿Cuánto sale? | "Piloto de 4 semanas: USD 900. Base: USD 290/mes hasta 5 vehículos. Son hipótesis a validar, no un compromiso." |
| ¿Reemplaza mi ERP? | "No. Tu ERP lleva el costo; nosotros producimos la evidencia de que el viaje salió y el servicio se terminó." |
| ¿Por qué no empezar por la operadora? | "Porque tarda 12-24 meses en homologar y no paga el piloto. La PyME decide en tres reuniones y paga con su caja." |

---

## 6. Checklist de ensayo

- [ ] Cronometrar las tres veces: 0:30, 1:30, 2:00. Sin cronómetro no hay pitch.
- [ ] Los cuatro pasos se dicen en orden y con los dedos.
- [ ] La demo abre en `/empresas/3d/viajes`, no en la home.
- [ ] **No abrir** la home, la planta 3D ni el mapa territorial: refuerzan el posicionamiento viejo.
- [ ] Video de respaldo grabado por si falla la red.
- [ ] Llevar los números del cliente o decir explícitamente que son supuestos.
- [ ] Cerrar con la pregunta del piloto, no con "gracias".
- [ ] El Q&A se responde en menos de 20 segundos por pregunta. Si se estira, se pierde el escenario.

---

## 7. Lo que falta decidir en el equipo

Este guion depende de tres respuestas que siguen abiertas en el Anexo A:

1. ¿Posicionamiento: capa de cumplimiento (A), WMS/3D (B) o híbrido (C)?
2. ¿Primer vertical: transportista de cargas generales/peligrosas o arena de fractura?
3. ¿Se aprueba el discurso de cobro y el pricing del playbook?

Sin esas tres respuestas, el pitch lo defiende una sola persona y el resto del equipo no puede sostener las preguntas.
