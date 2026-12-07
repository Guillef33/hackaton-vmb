# Email — Gestión de stock (2026-12-07)

**Asunto:** 3D · Gestión de stock: ledger, conciliación y cadena de custodia

Hola equipo,

Resumen de lo que quedó implementado hoy en la plataforma en materia de stock.
El cambio de fondo es conceptual: **el stock dejó de ser un número que se edita
y pasó a ser un libro de movimientos con responsables**.

## 1. Saldos por ubicación y estado

Cada producto ya no tiene una sola cantidad. Tiene saldos por ubicación y por
estado: disponible, reservado, en tránsito, en custodia y bloqueado. La tabla
`inventory_balances` es la fuente de verdad e `inventory_ledger` registra cada
movimiento con origen y destino, en modo append-only. `items.stock` quedó como
caché del total y se sincroniza en la misma transacción, así no hay dos
verdades.

## 2. Movimientos con reglas

Se agregó el endpoint de transferencias. Una salida exige saldo suficiente en
el origen: si no alcanza, responde 409 y no mueve nada. Una transferencia entre
ubicaciones no cambia el total; una recepción o un consumo sí. El stock nunca
puede quedar negativo.

## 3. Conteo cíclico con causa raíz

Se puede iniciar un conteo sobre toda la empresa o sobre una ubicación. El
sistema toma una foto de los saldos disponibles, el operario carga la cantidad
contada y, si hay diferencia, elige una causa: recepción, picking, daño, robo,
transferencia no registrada, unidad de medida u otra. Al cerrar, las
diferencias se aplican al ledger como ajuste. La métrica que mostramos es
**exactitud de registro**, no "cuánto faltó".

## 4. Series

Para los ítems de alto valor se puede serializar cada unidad. La serie dice
*cuál* unidad está en cada lugar; el saldo dice *cuántas*. Crear o mover una
serie no altera la cantidad.

## 5. Cadena de custodia

Es el cambio más grande. Una transferencia nace en borrador, pasa a "en
tránsito" cuando se carga y termina "recibida" o "en disputa". Cada traspaso
exige, del lado del servidor:

- escaneo del código de cada bulto;
- foto de la evidencia;
- firma de la contraparte en pantalla;
- ubicación del dispositivo dentro de la geocerca del sitio (300 m por
  defecto);
- nombre del responsable que entrega y del que recibe.

Si falta cualquiera de esos cinco, el traspaso no se registra. Fuera de la
geocerca solo un owner o admin puede autorizar la excepción, y el motivo queda
escrito. Los eventos son inmutables y están encadenados por hash, para que el
registro sirva en un reclamo.

La custodia mueve stock de verdad: al cargar, el stock pasa de disponible a en
tránsito; al recibir, de tránsito a disponible en destino; si falta mercadería,
la diferencia queda bloqueada y la transferencia pasa a disputa.

## 6. Dónde se opera

- `/empresas/[slug]/inventario/control`: saldos, movimientos, conteos y series.
- `/empresas/[slug]/custodia`: transferencias, evidencia y responsables.

## 7. Verificación

La migración se aplicó sobre la base. Al cierre del cambio: 37 saldos, 1.104
unidades y cero diferencias entre el caché y el ledger. El build y las pruebas
de humo pasaron completos.

## 8. Lo que falta

Programación ABC con creación automática de conteos, reservas atadas a pedidos,
custodia entre empresas (dueño del stock distinto del custodio), funcionamiento
offline para campo, almacenamiento de fotos en object storage y RLS en las
tablas nuevas.

El próximo paso recomendado es el escaneo de códigos en el navegador y la
programación ABC: es lo que convierte el conteo manual en un programa de conteo
cíclico.

Saludos,
Equipo 3D
