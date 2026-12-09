# Guion de presentación: teléfono y PC

## Preparar antes de ponerse los guantes

1. En la PC que se proyecta, abrir **https://trazapozo.tech/presentacion**. También se accede desde **Pedidos por voz en vivo** en la portada. Esta vista enfoca el panel compartido; el gemelo digital del equipo sigue en la página principal, que también incluye el mismo panel al pie.
2. Si hay ensayos anteriores, pulsar **Nueva presentación**. Oculta el ensayo anterior, cancela reservas abiertas de prueba y conserva el historial. No modifica el dataset original.
3. En el teléfono, abrir **https://trazapozo.tech/voz/** o escanear el QR de la página principal.
4. Pulsar **Activar manos libres** y permitir el micrófono. El teléfono debe decir **Traza equis listo**. Es la activación inicial exigida por el navegador; hacerla antes de colocarse los guantes.
5. Mantener Chrome abierto, la pantalla encendida y conexión a Internet. Ver el estado **En espera. Decí «OK TrazaX»**. La PC debe indicar **Depósito conectado**.

Desde este momento el pedido y la confirmación se realizan por voz. No es necesario tocar el teléfono ni refrescar la PC. «OK TrazaX» funciona dentro de esta sesión web activada; no es un asistente del sistema con el teléfono bloqueado.

## Demostración principal: dos intervenciones

Pronunciar la marca **Traza equis**, hablar cerca del teléfono y decir el pedido de corrido. Esperar siempre a que termine el audio antes de confirmar. Si hay mucho ruido, usar primero este guion corto:

> OK Traza equis, necesito cuatro kits de contención doce.

> Sí, confirmo el pedido.

La PC mostrará cuatro unidades, su stock y la ubicación A05-B04-L3. El guion de dos productos a continuación permite mostrar dos paradas de preparación.

El presentador explica: «El operario tiene guantes. Pide desde el teléfono y el depósito valida el inventario. Lo vemos en la pantalla principal».

### 1. El operario dice, en una sola petición

> OK TrazaX, requiero cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente.

El teléfono lee el pedido y pregunta **¿Confirmo?**. La PC, sin pulsar nada, muestra:

- Un pedido nuevo, prioridad urgente, destino Loma Campana y **6 unidades**.
- **4 kits de contención, variante 12**: pasillo **5**, módulo **4**, nivel **3** (`A05-B04-L3`).
- **2 eslingas, variante 3**: pasillo **7**, módulo **1**, nivel **3** (`A07-B01-L3`).
- Disponibilidad y stock libre actual, junto con el recorrido de preparación.
- Estado **Stock validado · esperando tu voz**.

### 2. Esperar a que termine de hablar y responder

> Sí, confirmo el pedido.

El teléfono indica **Operación registrada en la pantalla principal**, confirma la reserva y dicta la primera ubicación. En la PC aparecen **Confirmado y reservado** y **Confirmación recibida por voz desde el teléfono**.

El presentador cierra: «La misma operación que pidió el operario quedó registrada en la VPS y visible en la plataforma. La pantalla se actualizó sola».

La operación demostrada es el alta y reserva del pedido. No representa una entrega física ya realizada ni una ruta de transporte optimizada.

## Opcionales, si queda tiempo

Para volver a escuchar el recorrido:

> OK TrazaX, decime el plan.

Para simular la preparación de las dos ubicaciones, esperar cada respuesta y decir:

> Listo.

Repetir **Listo** una segunda vez. La PC pasa a **Preparación completada**. Si pasó más de un minuto desde la respuesta anterior, decir **OK TrazaX, listo**.

Para mostrar manejo de faltantes, hacer otro pedido:

> OK TrazaX, requiero veinte bridas tres.

El sistema informa el stock disponible del momento y pide una decisión; la PC muestra **Requiere aclaración**. No se reserva automáticamente una cantidad superior al stock.

Para detener el turno y que vuelva a esperar la frase de activación:

> Silencio.

## Funcionamiento de este demo

Se utiliza la voz del navegador del teléfono. La interpretación, el stock, los pedidos y sus confirmaciones se resuelven en la VPS. La PC consulta el mismo escenario compartido aproximadamente cada 1,2 segundos. El modo de presentación es de un solo operario y utiliza exclusivamente datos simulados. No requiere ElevenLabs ni compartir la cookie del teléfono con la PC.
