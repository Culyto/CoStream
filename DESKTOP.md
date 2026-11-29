# CoStream Studio 0.9.11 — System Tray Integration

## Uso en Windows x64
Node.js 22 o superior sigue siendo obligatorio. El ejecutable permanece en la bandeja del sistema, en la flecha de iconos ocultos si Windows no lo muestra directamente. Clic izquierdo o derecho abre el menú; doble clic abre el dashboard cuando el servidor está activo. El EXE no abre una página ni inicia el servidor automáticamente. Una segunda ejecución recupera la instancia residente de la misma instalación.

- Configuración avanzada abre el Easy Launcher local (credenciales, dominio HTTPS, respaldos y apertura local). En una instalación nueva, configura primero el dominio y las credenciales allí. Iniciar servidor abre el panel de primer acceso si corresponde; copia el código y pulsa Continuar al dashboard. En los arranques posteriores, inicia sin abrir el navegador.
- Abrir dashboard usa el perfil independiente de Chrome con sonido automático, o el navegador habitual si Chrome no está disponible. El editor se abre desde el dashboard. Se conserva el menú nativo de Windows.
- Verde: servidor activo. Amarillo: conexión inicial, operación en curso o puerto externo ocupado. Rojo: detenido o control desconectado. El tooltip indica el estado exacto. Estado de conexión consulta Tailscale y FFmpeg; no valida la configuración de Serve ni el acceso remoto. Copiar enlace copia la dirección configurada (si es local, solo funciona en el equipo).
- Copiar código de propietario requiere confirmación; no muestra el código en notificaciones. El portapapeles de Windows puede conservarlo en historial o sincronizarlo; evita mostrarlo durante el directo y limpia el portapapeles cuando termines. Puedes consultarlo en Configuración avanzada.
- Detener servidor solicita confirmación y mantiene el icono. Salir de CoStream solicita confirmación, realiza el cierre seguro y retira el icono. Si el control se pierde, se indica que el servidor podría seguir activo; no se fuerzan procesos ajenos. Cerrar pestañas no detiene el servidor. Si cierras el lanzador web desde su botón Cerrar lanzador, el icono puede quedar desconectado; abre Configuración avanzada para reconectar o usa Salir.
- Iniciar con Windows es opcional, desactivado inicialmente; registra el EXE para tu usuario en HKCU Run, sin permisos de administrador. Solo abre el icono, no el servidor. Desactívalo antes de mover o eliminar la carpeta.
- Actualiza con el servidor y lanzador anteriores cerrados, preservando .runtime, .backups y tools/. No copies archivos privados a otros usuarios. Mantén todos los archivos del ZIP junto al EXE. Si el icono no aparece, usa Iniciar CoStream.cmd para diagnóstico. El EXE no está firmado y no es un instalador autónomo; no desactives las protecciones de Windows.

## Compilación de desarrollo
Go 1.23+, Python, Pillow, CairoSVG y clang son necesarios solo para compilar:

```sh
python desktop/build_resources.py
cd desktop
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags='-s -w -H=windowsgui' -o '../CoStream Studio.exe' .
cd ..
python desktop/verify_exe.py
node --test tests/*.test.mjs
```

La API Shell_NotifyIconW presenta el icono y el menú nativo de Windows. El puente Node usa stdio privado, el puerto de control existente limitado a loopback y el registro de instancia cifrado con DPAPI. No se añade ningún servicio de red. El mutex nativo limita a una instancia de bandeja por ruta de datos y usuario. El apagado usa el IPC existente y no fuerza la salida de procesos ajenos. El icono tiene cuatro grupos de siete resoluciones cada uno.

## Validación
Compilación cruzada x64 y verificación de los recursos PE y subsistema gráfico. 20 pruebas Node superadas, incluida la integración de control de bandeja con un servidor real local, inicio inicial, código, dashboard, reconexión y cierre. La interfaz nativa, registro de inicio, portapapeles, notificaciones y comportamiento de clics deben validarse en Windows; no se ejecutó el binario en Windows.
