# V0.9.11 — Control rápido en la bandeja de Windows

Clic en el icono para abrir el menú nativo de Windows; doble clic para abrir el dashboard cuando el servidor está activo. Abre el editor desde el dashboard. Inicia o detén el servidor, consulta conexión, copia el enlace o código de propietario y abre Configuración avanzada. El inicio con Windows es opcional, solo abre el icono. Para la primera instalación, abre Configuración avanzada antes de iniciar. Consulta DESKTOP.md.

# CoStream Studio V0.9.11 — Transiciones de navegación

Fundidos de 250 ms entre dashboard y editor; entrada animada en Mi equipo y Plataformas. Respeta movimiento reducido y no se aplica a OBS, vista previa ni chat.

# CoStream Studio · V0.9.11
Creado por Culyto_

## V0.9.5 — Lienzo inicial vacío
Las instalaciones nuevas y los proyectos nuevos comienzan sin capas, en Full HD. Si el borrador local todavía contiene exactamente los cuatro elementos de demostración originales, se reemplaza por un lienzo vacío. Los borradores modificados y las composiciones publicadas se conservan. Para vaciar una composición existente voluntariamente, usa Nuevo en Preparación; publica solo si deseas limpiar la salida de OBS.

## Inicio en Windows
- Requiere Node.js 22 o superior, Windows PowerShell, Tailscale y OBS Studio. FFmpeg es recomendado. No requiere npm install ni VS Code.
- Sigue la guía PDF de instalación entregada junto con el programa. Configura tu propia cuenta de Tailscale, Serve privado (HTTPS, sin Funnel), permisos y credenciales de Twitch.
- Descomprime todo el ZIP en una carpeta permanente. Abre `CoStream Studio.exe` con doble clic (Windows x64). Aparecerá el icono de CoStream en la bandeja del sistema (flecha de iconos ocultos), sin consola visible. Abre Configuración avanzada desde su menú. Conserva todos los archivos junto al EXE. Si no abre, utiliza `Iniciar CoStream.cmd` como alternativa y mantén abierta su consola.
- En Configuración, introduce el dominio HTTPS del streamer y las credenciales propias de Twitch; guarda y pulsa Iniciar CoStream Studio. YouTube y Kick son opcionales. Para autorización HTTPS, registra la URL de retorno correspondiente en el proveedor.
- En el primer arranque, el lanzador muestra el apartado Primer acceso. Pulsa Copiar o Mostrar para obtener tu código y luego Continuar al dashboard. Entra con el alias que prefieras y el código copiado. Puedes consultar el código posteriormente desde Código de propietario. Si no funciona el dominio HTTPS, utiliza Abrir local. El editor proporciona la URL privada para OBS. Comparte con moderadores solo el acceso al equipo por Tailscale, el dominio HTTPS y el código de invitación de CoStream.
- Al terminar, usa Detener servidor en la bandeja para mantener el icono o Salir de CoStream para cerrar completamente. Confirma y espera el cierre seguro. Cerrar pestañas no detiene el servidor.

## Actualizaciones y datos privados
Si ya tienes una instalación, detén el servidor y conserva `.runtime`, `.backups` y cualquier FFmpeg que hayas añadido en `tools/`. La configuración del lanzador está cifrada con DPAPI de Windows para tu usuario en `%LOCALAPPDATA%\CoStreamStudio\launcher.dpapi`; no se transfiere a otro PC. Una instalación nueva genera sus propios códigos. No compartas la URL privada de OBS, los códigos de propietario, tokens, credenciales ni respaldos. No ejecutes dos servidores sobre los mismos datos.

## Respaldos y recuperación
Con el servidor detenido, usa Crear respaldo en el lanzador. Alternativamente, desde PowerShell en la carpeta del proyecto:

```powershell
npm.cmd run backup -- --offline
npm.cmd run verify-backup -- ".backups\costream-FECHA-ID"
npm.cmd run restore -- --offline ".backups\costream-FECHA-ID"
```

Sustituye la ruta de ejemplo por la carpeta real. No hagas respaldo ni restauración con el servidor en marcha. El respaldo incluye medios y estado, pero no credenciales del lanzador ni borradores del navegador. Contiene datos sensibles sin cifrar; guárdalo en privado. La restauración se hace en una carpeta `.runtime-restored-*` nueva sin sobrescribir la instalación ni reactivar sesiones antiguas. Revisa los códigos y tokens restaurados antes de exponer el servicio; conserva la carpeta original hasta verificar el resultado. Exporta los borradores del editor por separado.

## Si algo falla
- Si el puerto 5173 está ocupado por una instancia externa, detén el servidor anterior desde su propio lanzador o consola. Para actualizar desde V0.9.6, cierra primero su lanzador anterior; si no puedes recuperar la pestaña desde el historial, termina la transmisión y reinicia Windows antes de actualizar.
- Si no abre el EXE, comprueba Node.js y ejecuta Iniciar CoStream.cmd para consultar el diagnóstico. No compartas la URL de control del lanzador.
- Si falla el dominio remoto, comprueba `tailscale serve status`, MagicDNS, HTTPS y permisos de acceso. El lanzador no configura Tailscale automáticamente. Puedes usar Abrir local en el PC del streamer.
- Si falla OAuth, comprueba que la URL de retorno coincide con la registrada y que el dominio y credenciales son correctos.
- Si falla la recuperación de una composición, conserva los archivos actuales y restaura un respaldo válido; no borres `.runtime` para intentar arreglarlo.
- Para diagnóstico manual puedes usar `npm.cmd run dev` con las variables STREAMFORGE habituales.

Esta distribución contiene los archivos de ejecución para Windows. Las pruebas, documentación de desarrollo y configuración de despliegue Railway/Docker se conservan en el proyecto de desarrollo original. La instalación completa en Windows y OBS requiere comprobación en el equipo del streamer.

## Sonido automático de inicio

Abre el dashboard desde el lanzador. Se utilizará un perfil de Chrome independiente en `%LOCALAPPDATA%\CoStreamStudio\chrome-profile`, con reproducción automática habilitada. Puede solicitar iniciar sesión nuevamente con tu código de propietario; no cambia tu código ni las credenciales. Si Chrome no está disponible, se abre el navegador predeterminado y puede requerirse activar sonido. Usa el perfil dedicado solo para CoStream y autorizaciones, porque la reproducción automática se habilita en todas sus pestañas. No compartas el perfil. No afecta OBS ni a los moderadores.

## Ejecutable e icono
El EXE incluye el logo, nombre y versión. Puedes crear un acceso directo en el escritorio; heredará el icono. El ICO separado también está incluido. El EXE requiere Node.js instalado, no es un instalador autónomo y no está firmado digitalmente. Windows puede mostrar una advertencia; verifica su procedencia y no desactives las protecciones. La ejecución real de la nueva bandeja en Windows está pendiente de validación. Consulta DESKTOP.md.


### V0.9.11 — Pantalla de acceso
Textos neutrales para propietarios y moderadores. Sin referencias a la terminal en la pantalla de inicio de sesión. La autenticación no cambia.
