# Pruebas de Hommy en iPhone

## Inicio y seguridad

Capturas de [la ejecución en el simulador de Apple](https://github.com/alejoherrera05-del/Homeeasy/actions/runs/50585052496). Toca cada imagen para abrirla. El simulador tiene los diálogos del sistema en inglés.

| Acceso y opción Face ID | Bloqueo de iOS | Permiso para enviar avisos |
|---|---|---|
| [![Acceso](acceso.png)](acceso.png) | [![Código de respaldo](bloqueo.png)](bloqueo.png) | [![Solicitud](permiso.png)](permiso.png) |

El bloqueo se activó para la prueba al arrancar. iOS pidió el código del dispositivo. La captura comprueba que se presentó la autenticación del sistema. El reconocimiento del rostro sigue pendiente en el iPhone real. La prueba de permisos invocó la función de notificación local desde una compilación de simulador sin iniciar sesión.

## Notificación recibida con la cara de Hommy · compilación 6

[La prueba con XCTest en iPhone 16e con iOS 26.2](https://github.com/alejoherrera05-del/Homeeasy/actions/runs/50655478162) aceptó el permiso, salió a la pantalla de inicio y verificó que apareciera el mensaje de Hommy. Es un aviso local de prueba, programado para 45 segundos en el simulador para permitir la transición a Inicio. La versión distribuida conserva los 10 segundos. No se usó una cuenta ni se envió una notificación remota.

[<img src="aviso.png" width="310" alt="Aviso de Hommy en la pantalla de inicio del simulador">](aviso.png)

## Visor 3D

Capturas del visor de Hommy en Chromium con un ancho de 440 píxeles. La prueba configura 2,15 m de ancho por 2,27 m de alto y pulsa **Colocar en mi ventana**. Un receptor de prueba recoge el archivo USDZ y ambas medidas en el punto en que se entregan a iOS. Los tres archivos pasaron la verificación de integridad ZIP.

| Sheer Elegance | Panel Japonés | Onda Serena |
|---|---|---|
| [![Sheer Elegance](sheer.png)](sheer.png) | [![Panel Japonés](panel.png)](panel.png) | [![Onda Serena](onda.png)](onda.png) |

## Prueba pendiente con una ventana real

1. Selecciona el producto y la tela. Ingresa el ancho y el alto en metros.
2. Toca **Colocar en mi ventana** y permite el acceso a la cámara.
3. Encuadra la ventana con parte de la pared alrededor y mueve el iPhone despacio. Si ARKit identifica una ventana cerca del centro, Hommy coloca ahí el modelo con las dimensiones indicadas.
4. Si la ventana no se reconoce, apunta hacia el centro de la ventana y toca **Usar pared al centro**. Se necesita un plano vertical detectado.
5. Arrastra para ajustar la posición. Comprueba la apariencia y escala desde otro ángulo. La aplicación conserva tus medidas. Usa medidas físicas antes de fabricar.

La detección de marcos y la superposición en la cámara requieren un iPhone compatible. El simulador no puede comprobar la precisión sobre vidrio o superficies reflectantes.
