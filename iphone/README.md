# Hommy para iPhone

Base Homeeasy 377b6f1. Copia la carpeta iphone y el flujo .github/workflows/hommy-ios.yml en la raíz del repositorio. No se reemplazan archivos web. La app contiene una copia local de la interfaz. Los cambios web posteriores requieren regenerar y distribuir la app. Los servicios de datos siguen siendo los de Homeeasy.

## Compilar

Con Node 24 ejecuta `npm ci`, `npm run build` y `node tests.mjs` desde iphone. En macOS con Xcode, `bash ipa.sh` genera build/Hommy.ipa sin firma para AltStore Classic. GitHub Actions realiza estos pasos al subir cambios a ios/hommy-altstore.

Para TestFlight, registra el identificador provisional co.com.homeeasy.hommy o sustitúyelo en capacitor.config.json y el proyecto Xcode. Configura el equipo de Apple Developer y la firma de distribución en un servicio de macOS, crea la ficha en App Store Connect y distribuye un archivo firmado del esquema App. No guardes claves de firma en Git.

## Pruebas antes de distribuir

- Usar una cuenta de prueba. La app no comparte las cookies ni el almacenamiento de Safari. Verificar Firebase, permisos, solicitudes a Apps Script desde capacitor://localhost, Caja, PDF, enlaces externos y acceso a cámara en un dispositivo.
- En Configuración → Seguridad, activar el bloqueo. Probar cancelar y reintentar, volver del segundo plano y reiniciar. El bloqueo protege la interfaz de este dispositivo con Face ID, Touch ID o código. Las sesiones conservan su almacenamiento web original.
- Activar los avisos y permitir notificaciones. Crear un evento pendiente para dentro de 17 minutos y dejar la app en segundo plano. Comprobar el aviso tras dos minutos. Repetir tras completar o eliminar el evento para verificar que se cancela. Al cerrar sesión se desactivan los avisos.

## Avisos a partir de la compilación 7

En Configuración → Seguridad → Este iPhone, activa **Avisos del equipo y la agenda**. La primera sincronización fija un punto de partida. Después se consulta la actividad al regresar a la app y aproximadamente cada minuto en una pantalla activa con sesión validada. La app agrupa los cambios y enseña hasta dos descripciones del lote, sin montos, nombres de clientes ni notas. Al salir de la cuenta, se eliminan los avisos y hay que activarlos otra vez.

- Se necesitan auditoria.read y el permiso de lectura de cada módulo. GET_AUDITORIA devuelve hasta los últimos 200 registros. Si hay más novedades entre dos consultas, pueden perderse las más antiguas. Se usan los campos de HomeEasy para Órdenes / CREAR, Abonos / REGISTRAR y Cotizaciones / CREAR. Se omiten operaciones propias, fallidas o revertidas. Como el historial devuelve el operador sin un UID específico, dos personas con el mismo nombre pueden resultar indistinguibles.
- Con agenda.read se consultan los eventos compartidos de EVENTOS_TODOS y se actualizan los 60 próximos avisos pendientes en el iPhone. La hora de aviso es 15 minutos antes, en hora local. Deben haberse sincronizado antes de ese momento. Un aviso programado puede sonar con la app cerrada. Si otro dispositivo cancela o cambia la visita, Hommy necesita volver a sincronizar para actualizar el aviso.
- Esta entrega usa notificaciones locales. Para recibir actividad nueva con la app cerrada en iOS se necesita distribución firmada con la capacidad de notificaciones push, registro de dispositivos y envío remoto autorizado desde el servidor mediante APNs.

Para comprobar la recepción con dos cuentas, deja la primera con los avisos activos y espera a que indique que la sincronización terminó. Cuando otra persona haga una operación legítima desde la web, vuelve a Hommy. Comprueba el nombre y el tipo de operación, y que el aviso no se repita al reabrir la app.

## Compilación 8

En Mi perfil o en Configuración → Seguridad, busca Diagnóstico de Hommy. Pulsa Activar, reproduce el problema y vuelve para pausar y revisar el informe. El registro conserva en el dispositivo hasta 120 eventos técnicos. Compartir informe abre la hoja de iOS para que elijas el destino. Borrar elimina los registros y cerrar sesión también desactiva la captura. Los estados de cámara, biometría, profundidad y avisos describen la disponibilidad al consultar el informe. Comprueba los sensores con una ventana física y un iPhone compatible.

En iOS, si falta el consecutivo de una cotización, pedido o abono, pulsa Reintentar junto al número antes de procesar el documento.
