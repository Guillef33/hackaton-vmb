# Playbook comercial 2026

## Cerrar los primeros pilotos pagos en Neuquén / Añelo

| Campo | Detalle |
|---|---|
| Objeto | Pitch, beachhead, pricing, objeciones y guion de cierre |
| Base | Producto implementado al 8/12/2026 + `docs/GTM-CUENCA-NEUQUINA-2026.md` |
| Estado | **Propuesta para revisión. No usar como plan vigente** |
| Condición de uso | Solo aplica si el equipo aprueba la Opción A del Anexo A de `docs/PRODUCT-DEFINITION.md` |

> **Aviso.** Este playbook asume un posicionamiento (capa de cumplimiento) y un beachhead (transportista) que **Matías y Javier todavía no discutieron**. Está escrito como opción para que lo analicen, no como decisión del equipo. Si eligen otra opción del Anexo A, este documento se reescribe o se descarta.
>
> Los precios son hipótesis a validar con los primeros tres pilotos. Ningún número de este documento es un compromiso comercial.

---

## 0. Semáforo de claims

Antes del pitch: esto es lo que el producto **hace hoy** y lo que **no**. Decir de más en la primera reunión es la forma más rápida de perder el piloto en la semana dos.

| Se puede decir | No se puede decir todavía |
|---|---|
| Legajo digital con vencimientos y hash SHA-256 | "Alertas automáticas por mail/WhatsApp": el estado se ve al abrir el legajo, no hay notificación |
| Gate con severidad B/W/I y override con usuario, motivo y hora | "audit_log": no existe esa tabla; el registro está en `dispatch_checks` y en los eventos de custodia |
| Remito digital con CAI del tenant, QR y verificación pública | "Conservación automática por 2 años": es la obligación legal, no una función implementada |
| Field ticket con ítems, espera, foto, firma, GPS y hash | "OTP al receptor": no está construido |
| Custodia con geocerca de 300 m, foto, firma y cadena de hash | "Geocerca en el gate": la geocerca es de custodia |
| Reporte de viaje con toda la evidencia en pantalla | "Reporte Ley 3338 / RIGI": no está construido |
| Field ticket como respaldo de la conclusión del servicio | "Emitimos o integramos FCEM": no lo hacemos, y no debemos decirlo |
| Multiempresa con RLS y roles | "Integrado con SRC/GRO/SAP": hoy no hay integración; hay exportación |

**Regla:** si un claim no está en la columna izquierda, no entra en la reunión. Si el cliente lo pide, se anota como roadmap y se cotiza aparte.

---

## 1. Pitch

### 1.1 Un minuto (apertura, dueño o gerente)

> "Te hago una pregunta y me contestás con un número: ¿cuántos días pasan desde que terminás un servicio hasta que podés facturarlo?
>
> En Vaca Muerta la respuesta normal es 30, 60, 90 días. Y cuando Compras te observa un papel, se estira a seis meses o un año. El trabajo está hecho, la plata no entra, y vos seguís pagando sueldos, seguros y combustible.
>
> Nosotros no somos un sistema de stock ni un ERP. Somos la capa que produce la evidencia del viaje: el legajo del chofer y del camión al día, el remito con CAI, la recepción firmada en locación y el field ticket con las horas de espera. Todo con foto, GPS y hash.
>
> El resultado es uno: el día 5 facturás, no el día 25. Y si te observan, tenés el PDF que te saca la observación.
>
> ¿Te muestro cómo se ve un viaje de punta a punta con tus propios números?"

### 1.2 Cinco minutos (reunión con el que decide)

**Minuto 1 — el dolor con nombre propio.**

> "El problema no es que te falte un sistema. Es que tu factura nace con observaciones y nadie te avisa. Una observación documental te puede frenar el cobro entre seis meses y un año. Mientras tanto el capital de trabajo lo ponés vos."

**Minuto 2 — por qué el papel no alcanza.**

> "Hoy el legajo vive en una carpeta de Drive, un Excel y un grupo de WhatsApp. Cuando la operadora te pide la ART del chofer, la mandás por mail y queda en la casilla de alguien. No hay versión, no hay vigencia, no hay responsable. Si te la observan, discutís de memoria."

**Minuto 3 — qué hacemos.**

> "Ordenamos cuatro cosas: empresa, chofer, vehículo y carga. Cada documento tiene vigencia, archivo y hash. Con eso, el gate decide si el viaje sale: bloqueado, con advertencia o con excepción autorizada. La excepción queda con nombre, motivo y hora. No la autoriza el sistema: la autorizás vos.
>
> Después el viaje se emite con remito digital, CAI propio y QR verificable. En destino, la recepción se firma con foto y GPS. Y el field ticket junta ítems y horas de espera. Eso es lo que hoy no tenés: la prueba de que el servicio se concluyó."

**Minuto 4 — la plata.**

> "Con eso pasan tres cosas. Uno: facturás antes. Dos: las horas de espera que hoy regalás se facturan con respaldo. Tres: cuando te observan, respondés con un expediente, no con un mail.
>
> Un solo mes de cobro destrabado paga el año de suscripción. No te pido que me creas: lo medimos en cuatro semanas con tus propios números."

**Minuto 5 — el pedido.**

> "Te propongo un piloto de cuatro semanas con dos camiones y una operadora. Ponemos la línea base esta semana: cuántos días tardás en facturar, qué porcentaje te observan, cuántas horas de espera por mes. En cuatro semanas comparamos. Si no movemos al menos dos de esas métricas, no seguimos y no pagás el segundo mes.
>
> ¿Arrancamos la semana que viene o la siguiente?"

---

## 2. Beachhead: transportista vs. arena

### 2.1 Comparación comercial

| Criterio | (A) Transportista general / peligrosas | (B) Arena de fractura |
|---|---|---|
| Fit con el producto de hoy | Alto: gate, remito, custodia, field ticket y standby existen | Bajo: falta guía de mineral multi-provincia y balanza |
| Qué habría que construir antes | Nada crítico | Guía con jurisdicción, balanza, merma y tasas |
| Dolor | Rechazo en barrera, espera no facturada, observación documental | Tasa provincial, merma, guía mal emitida |
| Ticket potencial | 20-60 vehículos | Alto por viaje, pero concentrado en pocos proveedores |
| Ciclo de venta | 3-6 semanas | 6-10 semanas |
| Riesgo del piloto | Bajo | Alto: se convierte en desarrollo, no en validación |
| Historia de ROI | Buena | Excelente, pero hoy no demostrable |

### 2.2 Recomendación

**Atacar (A) primero.** Tres razones:

1. **Se puede pilotear esta semana.** Todo lo que el transportista necesita ya está construido. La arena exige construir dos módulos antes de la primera factura, y un piloto que empieza con desarrollo no valida demanda: valida tu capacidad de construir.
2. **El dolor es diario y medible.** Rechazos en barrera y horas de espera se cuentan por semana. La merma de arena se discute por viaje y depende de la balanza del cliente, que no controlás.
3. **El transportista te abre la operadora.** El mismo contacto de Compras que te valida como proveedor de transporte sirve después para la guía de arena y para el reporte de contenido local.

### 2.3 Dos advertencias

- **No incluir residuos especiales en el piloto A.** Requieren MERE y RePGTyORE, que no están construidos. El piloto es cargas generales y peligrosas (combustibles, químicos), no residuos.
- **No usar la tasa de $2.250/tn en un pitch neuquino.** Es de Entre Ríos (Decreto 1136/2025). Sirve para explicar la categoría, no como número local. Decir un número de otra provincia en Añelo te quema la credibilidad.

### 2.4 Cuándo abrir arena

Cuando estén la guía multi-provincia y la balanza (estimado 4-6 semanas de producto). Usar el caso del piloto A como referencia: "con este transportista bajamos X días de facturación" vale más que cualquier demo de arena.

---

## 3. Pricing y empaquetado

### 3.1 Estructura

| Componente | Precio | Incluye |
|---|---|---|
| **Piloto 4 semanas** | USD 900 único | 2 vehículos, 1 operadora, setup, línea base y cierre. Acreditable 100% al contrato anual |
| **Base** | USD 290 / mes | Hasta 5 vehículos, 1 operadora, 300 field tickets/mes, legajo ilimitado |
| **Vehículo activo** | USD 18 / mes | Desde el 6º vehículo |
| **Pack extra** | USD 75 | 250 field tickets adicionales |
| **Onboarding** | USD 1.200 único | Carga de 40 documentos, configuración de reglas y 2 capacitaciones |
| **Enterprise** | Desde USD 2.500 / mes | Operadora o Tier-1: auditoría de proveedores y reportes |

**Condiciones comerciales:** facturación en ARS al tipo de cambio del día, ajuste trimestral, pago a 30 días. Contrato anual con salida a los 90 días.

### 3.2 Qué no se cobra

- Por pago, transferencia o intermediación de fletes. Es una frontera legal, no una decisión comercial.
- Por usuario.
- Por viaje individual durante el piloto.

### 3.3 Cálculo de ROI para mostrar en la reunión

Usar los números del cliente, no los nuestros. La estructura es siempre la misma:

```text
capital_inmovilizado = facturación_mensual × % observado × meses de demora
costo_financiero      = capital_inmovilizado × tasa_mensual
recupero_standby      = horas_espera_mes × tarifa_hora × tasa_aceptación
recupero_rechazos     = rechazos_mes × costo_turno_perdido
ahorro_total          = costo_financiero + recupero_standby + recupero_rechazos
```

**Ejemplo con supuestos explícitos** (reemplazar por los del cliente):

| Variable | Supuesto | Resultado |
|---|---|---|
| Facturación mensual | ARS 450 M | — |
| Observado | 8% | ARS 36 M |
| Demora | 3 meses | ARS 36 M inmovilizados |
| Costo financiero | 4% mensual | ARS 1,44 M/mes |
| Espera no facturada | 20 h/mes a ARS 90.000 | ARS 1,8 M/mes |
| Rechazos | 3/mes a ARS 600.000 | ARS 1,8 M/mes |
| **Ahorro identificable** | | **ARS 5,04 M/mes** |
| Recupero conservador (30%) | | ARS 1,51 M/mes |
| Costo del plan (20 vehículos) | USD 650/mes | — |
| **Retorno** | | **2,3x con el 30%** |

**Regla de anclaje:** el precio anual tiene que ser menor al costo financiero de **una** factura retenida. Si no lo es, el vendedor no tiene nada que decir.

---

## 4. Objeciones

### 4.1 "Ya usamos SAP / el portal SRC de YPF / GRO de PAE"

> "Perfecto, no los reemplazo. El portal te da el turno; SAP te lleva el costo. Yo te doy la evidencia de que el viaje salió en regla y que el servicio se concluyó, que es lo que hoy armás a mano para mandarle a Compras. Hoy exporto PDF y CSV; si después querés integración con tu ERP, se cotiza aparte del piloto."

No prometer API con SRC ni GRO: no existe y requiere autorización escrita de la operadora.

### 4.2 "Mis choferes no tienen señal en el pozo y no van a usar una app"

> "Tenés razón, y no te voy a vender offline si todavía no lo tengo. Lo que sí tenemos: la evidencia se captura en la barrera, donde hay señal, o al volver a cobertura. La foto y la firma quedan en el teléfono y suben después.
>
> En el piloto medimos exactamente eso: cuántos viajes quedan sin registrar. Si el número es alto, el offline entra como desarrollo pagado y no como promesa."

Esta objeción es la más peligrosa. No improvisar: el offline no está construido.

### 4.3 "¿Quién se hace responsable si su sistema me bloquea un camión y pierdo un turno?"

> "El sistema no bloquea solo. La severidad la configurás vos: qué documento es bloqueante y cuál es solo advertencia. Si falta uno bloqueante, el sistema te avisa; la decisión de salir es tuya. Si autorizás, queda registrado con tu nombre, el motivo y la hora.
>
> En el contrato queda escrito que es soporte de decisión y que la responsabilidad documental es del tenant. Y en el piloto, el tope de responsabilidad es lo que pagaste."

### 4.4 "Ya manejo los papeles por WhatsApp y Excel"

> "Y te funciona para operar. No te funciona para cobrar. Tu Excel no lo acepta Compras como evidencia. Esto produce el PDF con hash y la línea de tiempo que sí. No te pido que dejes WhatsApp: te pido que el documento que mandás por WhatsApp sea el bueno."

### 4.5 "Es caro / no tengo presupuesto"

> "¿Cuánto te costó la última factura que te observaron? Ese número es el presupuesto. Si no lo tenés, lo calculamos ahora con tu facturación y tus días de demora. Si el ahorro no es al menos tres veces lo que pagás, no te lo vendo."

### 4.6 "No tengo tiempo para cargar documentos"

> "Los primeros 40 los cargamos nosotros. Después son cinco minutos por semana: subir lo que vence y confirmar. Si tu administrativa hoy dedica más de eso al legajo, el piloto le libera horas, no se las saca."

---

## 5. Reunión de descubrimiento y cierre (30 minutos)

### Paso 1 — Marco (3 min)

> "No vengo a mostrarte un software. Vengo a ver si te destrabo el cobro. Si al final de la reunión no ves un número, decime que no y quedamos amigos."

### Paso 2 — Diagnóstico (7 min)

Seis preguntas, en este orden. Anotar los números en el momento.

1. ¿Cuánto facturás por mes y qué porcentaje te observan?
2. ¿Cuántos días pasan desde que terminás el servicio hasta que podés emitir la factura?
3. ¿Cuántos camiones te rechazaron en barrera el último mes? ¿Qué pasó con ese turno?
4. ¿Cómo cobrás hoy el standby? ¿Quién lo firma y en qué papel?
5. ¿Qué te pide cada operadora y cómo se lo demostrás hoy?
6. ¿Quién carga los papeles y cuántas horas por semana le lleva?

**Regla:** si no hay números, no hay propuesta. Se propone una segunda reunión para traerlos.

### Paso 3 — Demo del viaje (10 min)

No mostrar módulos. Mostrar un viaje:

1. Barrera: patente, chofer, semáforo.
2. Bloqueo por documento vencido y excepción con motivo.
3. Remito con CAI y QR escaneado en el teléfono.
4. Recepción con foto, firma y GPS.
5. Field ticket con dos horas de espera.
6. Expediente: todo en una pantalla, con hashes y línea de tiempo.

### Paso 4 — Piloto (7 min)

| Condición | Definición |
|---|---|
| Duración | 4 semanas |
| Alcance | 2 vehículos, 1 operadora, 1 tipo de carga |
| Precio | USD 900, acreditable al anual |
| Qué aporta el cliente | Acceso a 3 meses de facturas y remitos, 1 administrativa, 2 choferes |
| Qué aportamos | Onboarding, configuración de reglas y reunión semanal de 30 min |
| Salida | Si no mueve 2 de 4 métricas, no se cobra el mes 2 |

### Paso 5 — Cierre (3 min)

> "Quedamos así: el lunes hacemos la línea base con tus últimas facturas, el miércoles cargamos el legajo y el viernes sale el primer viaje. ¿Quién de tu equipo va a ser el contacto?"

Pedir la firma de la hoja de una página en la reunión. Sin firma, no hay piloto.

---

## 6. Métricas del piloto

| Métrica | Cómo se mide | Target |
|---|---|---|
| Días de fin de servicio a field ticket firmado | Fecha del ticket contra fecha de fin | -50% |
| % de legajos completos al primer intento | Documentos válidos / requeridos en el gate | > 90% |
| % de facturas observadas | Observadas / emitidas del período | -30% |
| Horas de standby facturadas / reales | Suma de intervalos conformados | > 70% |
| Rechazos en barrera | Conteo semanal | Medir y bajar |
| Horas administrativas semanales | Declaración del usuario | -40% |

**Línea base:** últimos tres meses de facturas y remitos del cliente. Sin línea base no hay piloto, hay demo.

---

## 7. Hoja de piloto (una página)

```text
PILOTO 3D — CAPA DE EVIDENCIA Y DESPACHO
Cliente: ______________________  Operadora: ______________
Período: 4 semanas desde ___/___/____
Alcance: 2 vehículos · 1 tipo de carga · 1 operadora
Precio: USD 900 (acreditable 100% al contrato anual)

LÍNEA BASE (últimos 3 meses)
Días a facturar: ____   % observado: ____   Standby/mes: ____ h
Rechazos/mes: ____     Horas admin/semana: ____

COMPROMISOS DEL CLIENTE
- 3 meses de facturas y remitos
- 1 administrativa y 2 choferes disponibles
- Reunión semanal de 30 minutos

COMPROMISOS DE 3D
- Carga inicial de 40 documentos
- Configuración de reglas por operadora
- Soporte directo durante el piloto

CRITERIO DE ÉXITO
Mover al menos 2 de estas 4 métricas:
[ ] Días a field ticket -50%
[ ] % observadas -30%
[ ] Standby facturado > 70%
[ ] Legajo completo al primer intento > 90%

Si no se cumple: no se factura el mes 2 y el cliente sale sin costo.

Firma cliente: ____________   Firma 3D: ____________
```
