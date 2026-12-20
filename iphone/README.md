# Hommy para iPhone

Base Homeeasy 377b6f1. Copia la carpeta iphone y el flujo .github/workflows/hommy-ios.yml en la raíz del repositorio. No se reemplazan archivos web. La app contiene una copia local de la interfaz. Los cambios web posteriores requieren regenerar y distribuir la app. Los servicios de datos siguen siendo los de Homeeasy.

## Compilar

Con Node 24, desde iphone, ejecuta `npm ci`, `npm run build` y `npm test`. El resultado se sincroniza con ios/App/App.xcodeproj. En GitHub Actions, Hommy iOS genera una compilación de simulador manualmente desde una rama que incluya el flujo. Para habilitar el botón manual, GitHub requiere que el flujo exista en la rama predeterminada. El ZIP de simulador no se instala en iPhone.

Para TestFlight, registra el identificador provisional co.com.homeeasy.hommy o sustitúyelo en capacitor.config.json y el proyecto Xcode. Configura el equipo de Apple Developer y la firma de distribución en un servicio de macOS, crea la ficha en App Store Connect y distribuye un archivo firmado del esquema App. No guardes claves de firma en Git.

## Pruebas antes de distribuir

- Usar una cuenta de prueba. La app no comparte las cookies ni el almacenamiento de Safari. Verificar Firebase, permisos, solicitudes a Apps Script desde capacitor://localhost, Caja, PDF, enlaces externos y acceso a cámara en un dispositivo.
- En Configuración → Seguridad, activar el bloqueo. Probar cancelar y reintentar, volver del segundo plano y reiniciar. El bloqueo protege la interfaz de este dispositivo con Face ID, Touch ID o código. Las sesiones conservan su almacenamiento web original.
- Activar los avisos y permitir notificaciones. Crear un evento pendiente para dentro de 17 minutos y dejar la app en segundo plano. Comprobar el aviso tras dos minutos. Repetir tras completar o eliminar el evento para verificar que se cancela. Al cerrar sesión se desactivan los avisos.
- La agenda carga los próximos 60 avisos al sincronizarse o guardar cambios. Las horas se interpretan en la zona local del iPhone. Los cambios de otros dispositivos se reflejan al recargar la agenda. No incluye envío remoto APNs.
