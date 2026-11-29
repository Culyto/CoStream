<div align="center">
  <img src="src/logo.svg" alt="CoStream Studio" width="96" />
  <h1>CoStream Studio</h1>
  <p><strong>Tu transmisión. Tu equipo. Un mismo lienzo.</strong></p>
  <p>Editor colaborativo de overlays y herramientas multimedia para streamers y moderadores.</p>
  <p>
    <img alt="Versión 0.9.11" src="https://img.shields.io/badge/versi%C3%B3n-0.9.11-9060ff?style=flat-square" />
    <img alt="Estado: beta" src="https://img.shields.io/badge/estado-beta-eab308?style=flat-square" />
    <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" />
    <img alt="Node.js 22+" src="https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square" />
    <img alt="OBS Studio" src="https://img.shields.io/badge/OBS-Studio-242424?style=flat-square" />
  </p>
  <p><a href="#características">Características</a> · <a href="#instalación">Instalación</a> · <a href="#integración-con-obs-studio">OBS</a> · <a href="#desarrollo">Desarrollo</a></p>
  <sub>Creado por Culyto_</sub>
</div>

---

## ¿Qué es CoStream Studio?

**CoStream Studio** es una aplicación de control multimedia colaborativo diseñada para que un streamer y su equipo de moderadores puedan intervenir visual y sonoramente en una transmisión en directo desde un espacio de trabajo compartido.

El programa funciona en el computador del streamer y permite que los moderadores autorizados manipulen overlays, reproduzcan sonidos y editen elementos gráficos desde sus propios navegadores. Los cambios se reflejan en una fuente de navegador de OBS Studio, sin necesidad de que los moderadores tengan acceso directo al software de transmisión.

El objetivo es centralizar el trabajo creativo del equipo, reducir la carga operativa del streamer y ofrecer una experiencia interactiva durante el directo, conservando el control de la infraestructura y los accesos en manos del propietario.

## Características

| Módulo | Funcionalidades |
| --- | --- |
| **Editor colaborativo** | Lienzo transparente, capas, textos, figuras, imágenes, videos, transformaciones, opacidad y edición simultánea. |
| **Preparación y En directo** | Borradores locales antes de publicar o edición compartida de la composición activa. |
| **Herramientas de dibujo** | Pincel, borrador, color, grosor, opacidad y trazos editables. |
| **Biblioteca multimedia** | Gestión de imágenes, videos y audios compartidos. |
| **Soundboard** | Reproducción de efectos de sonido en OBS y control de audio de videos. |
| **Referencia visual** | Compartir pantalla y consultar una referencia de la transmisión desde el editor, sin incorporarla al overlay de OBS. |
| **Chat integrado** | Ventana flotante de actividad y chat de plataformas compatibles, de solo lectura. |
| **Mi equipo** | Gestión de accesos de moderadores, sesiones y permisos de edición. |
| **Aplicación de Windows** | Icono residente, control del servidor, acceso al dashboard, conexión y configuración avanzada. |
| **Persistencia** | Guardado de composiciones, sesiones, biblioteca y herramientas de respaldo y recuperación. |

El lienzo empieza vacío en instalaciones nuevas, con resolución predeterminada de 1920 × 1080. También admite otras resoluciones horizontales, verticales y cuadradas.

### Plataformas de streaming

| Plataforma | Alcance actual |
| --- | --- |
| Twitch | Chat y eventos compatibles mediante OAuth y EventSub, sujetos a los permisos concedidos por Twitch. |
| YouTube | Lectura de chat de transmisiones en vivo mediante YouTube Data API v3. Requiere configuración OAuth e ID del directo. |
| Kick | Consulta de metadatos del canal. Chat y eventos todavía no disponibles. |

Las integraciones externas son opcionales. El editor y la salida de OBS pueden utilizarse sin vincular una plataforma de streaming.

## ¿Cómo funciona?

```mermaid
flowchart LR
    S[Streamer] --> D[Dashboard y editor]
    M[Moderadores] -->|Red privada Tailscale| N[Servidor Node.js local]
    D --> N
    N -->|Actualizaciones en directo| D
    N -->|HTTP + SSE| O[Fuente de navegador OBS]
    O --> T[Transmisión en vivo]
```

Cada instalación administra **un streamer y un espacio de trabajo compartido**. El propietario controla el servidor y los accesos; los moderadores autorizados trabajan desde el navegador. OBS recibe la composición mediante una URL privada y no necesita acceso a las credenciales de las plataformas.

## Instalación

### Requisitos del streamer

| Herramienta | Uso |
| --- | --- |
| Windows 64 bits | Ejecución del lanzador de escritorio. |
| [Node.js 22 o superior](https://nodejs.org/) | Servidor de CoStream Studio. |
| [OBS Studio](https://obsproject.com/) | Integración de overlays y sonido en la transmisión. |
| [Tailscale](https://tailscale.com/download) | Acceso remoto privado de moderadores. No es necesario para uso exclusivamente local. |
| [Google Chrome](https://www.google.com/chrome/) | Recomendado para el perfil dedicado y la reproducción automática de la intro. |
| [FFmpeg](https://ffmpeg.org/) | Opcional; genera vistas previas compatibles para determinados archivos multimedia. |

No se requiere instalar dependencias npm ni herramientas de compilación para ejecutar la distribución de Windows.

### 1. Descargar e iniciar

1. Descarga la distribución completa del proyecto y descomprime todos sus archivos en una carpeta permanente. Si el repositorio publica versiones, estarán disponibles en [Releases](../../releases).
2. Ejecuta `CoStream Studio.exe`.
3. Localiza el icono del programa en la bandeja del sistema de Windows (también puede estar entre los iconos ocultos).
4. Abre **Configuración avanzada** para establecer el dominio HTTPS y las credenciales de plataformas, si las necesitas.
5. Selecciona **Iniciar servidor**. En el primer arranque, copia tu código de propietario desde el panel de primer acceso y continúa al dashboard.
6. Ingresa con tu alias y código de acceso. En posteriores arranques, utiliza **Abrir dashboard** desde la bandeja.

El ejecutable es un lanzador nativo para Windows x64, no un instalador autónomo. Mantén los archivos del proyecto junto al EXE. No está firmado digitalmente; verifica la procedencia del archivo y conserva las protecciones de Windows. Si necesitas diagnosticar un problema de inicio, ejecuta `Iniciar CoStream.cmd`.

### 2. Configurar acceso remoto con Tailscale

Para trabajar con moderadores desde otros computadores, instala Tailscale en el equipo del streamer y en los equipos de los moderadores. En la red del streamer, habilita MagicDNS y certificados HTTPS, y ejecuta en PowerShell:

```powershell
tailscale serve --bg http://127.0.0.1:5173
tailscale serve status
```

Utiliza el dominio HTTPS que devuelve Tailscale en la configuración avanzada de CoStream. Comparte únicamente el equipo anfitrión con los moderadores autorizados y limita su acceso al puerto HTTPS mediante la política de acceso de Tailscale. No necesitas exponer el puerto 5173 a Internet ni activar Funnel.

Para uso local, el dashboard está disponible en `http://localhost:5173/` cuando el servidor está activo.

Consulta [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve) para los requisitos de HTTPS y la configuración de red.

### 3. Vincular Twitch (opcional)

1. Registra una aplicación de tipo Confidential en la [consola de desarrolladores de Twitch](https://dev.twitch.tv/console/apps).
2. Registra la URL de retorno exacta del dominio de tu propia instalación, por ejemplo:

   ```text
   https://TU-EQUIPO.TU-RED.ts.net/api/streaming/callback/twitch
   ```

   Si también vas a autorizar localmente, registra `http://localhost:5173/api/streaming/callback/twitch`.
3. Introduce el Client ID y Client Secret en Configuración avanzada, guarda y arranca el servidor.
4. Desde el dashboard del propietario, abre **Plataformas de streaming** y autoriza Twitch.

Nunca compartas las credenciales de tu aplicación OAuth. YouTube tiene su propio cliente OAuth y callback `/api/streaming/callback/youtube`; los requisitos de dominios, permisos y cuotas dependen del proveedor.

## Integración con OBS Studio

1. Abre el dashboard de CoStream e ingresa al editor.
2. Pulsa **URL OBS** y copia la dirección privada de la fuente.
3. En OBS Studio, añade una **Fuente de navegador** (*Browser Source*).
4. Pega la URL y configura el ancho y alto según la resolución del lienzo (1920 × 1080 por defecto).
5. Activa **Controlar audio a través de OBS** si quieres recibir y mezclar los sonidos de CoStream.
6. Mantén desactivadas las opciones de apagar la fuente cuando no esté visible y refrescarla al activar la escena, si necesitas conservar la continuidad de los medios.
7. Publica una composición desde Preparación o activa En directo para trabajar sobre la salida compartida.

La resolución y los FPS deben ajustarse a la capacidad del equipo y de OBS. La fluidez efectiva depende también de la carga multimedia y de la conexión entre los participantes.

## Acceso para moderadores

El moderador no necesita instalar CoStream, Node.js ni OBS. Para unirse de forma remota:

1. Instala Tailscale y acepta el acceso compartido al equipo del streamer.
2. Recibe del propietario el enlace HTTPS y el código de acceso de moderador disponible en **Mi equipo**.
3. Abre el enlace desde un navegador e ingresa con tu alias y código.
4. Accede al editor desde el dashboard y trabaja de acuerdo con los permisos asignados.

Los códigos y sesiones de CoStream no sustituyen cuentas individuales verificadas. Los permisos se aplican a sesiones; si se revoca una sesión pero su usuario conserva el código compartido vigente, podría iniciar otra sesión. Rota el código cuando necesites impedir su reutilización.

## Control desde Windows

| Acción | Descripción |
| --- | --- |
| Abrir dashboard | Entrada principal al espacio de trabajo y al editor. |
| Iniciar / Detener servidor | Control del servicio local; detenerlo requiere confirmación. |
| Estado de conexión | Consulta indicadores de Tailscale y FFmpeg. |
| Copiar enlace de acceso | Copia la dirección configurada de CoStream. |
| Copiar código de propietario | Copia el código privado previa confirmación. |
| Configuración avanzada | Abre el lanzador web local. |
| Iniciar con Windows | Abre el icono al iniciar sesión en Windows; no arranca el servidor. |
| Salir de CoStream | Solicita confirmación, detiene el servidor y cierra la aplicación residente. |

Cerrar las pestañas del navegador **no detiene el servidor**. El icono cambia de estado: verde (activo), amarillo (operación en curso o conexión/puerto pendiente) y rojo (detenido o control desconectado). El texto al pasar el cursor informa del estado concreto. La detección de Tailscale no garantiza por sí sola que los moderadores puedan acceder.

## Desarrollo

### Tecnologías

- **Frontend:** HTML5, CSS3 y JavaScript, con SVG y Web Audio.
- **Backend:** Node.js 22+, módulos ES y servidor HTTP.
- **Colaboración:** Server-Sent Events (SSE), deltas de edición y control de conflictos.
- **Escritorio:** Go y API Win32 para el lanzador y la bandeja del sistema.
- **Red privada:** Tailscale Serve (HTTPS).
- **Streaming:** fuente de navegador OBS y conexiones OAuth a plataformas compatibles.

### Ejecutar desde el código fuente

Desde la raíz del repositorio, con Node.js 22 o superior:

```powershell
npm.cmd run dev
```

Abre `http://localhost:5173/`. Para iniciar el lanzador local desde el código fuente:

```powershell
npm.cmd run launcher
```

Utiliza solo uno de los métodos de inicio del servidor a la vez. Para ejecutar las pruebas del repositorio de desarrollo:

```powershell
npm.cmd test
```

En sistemas donde corresponda, puede utilizarse `npm` en lugar de `npm.cmd`. Las pruebas automatizadas no sustituyen la validación de una transmisión real, la integración con OBS o el funcionamiento de la interfaz nativa de Windows.

### Estructura del repositorio

```text
CoStreamStudio/
├── CoStream Studio.exe       # Lanzador nativo de Windows
├── CoStream Studio.ico       # Icono de la aplicación
├── Iniciar CoStream.cmd      # Inicio alternativo y diagnóstico
├── desktop/                  # Código Go y recursos del ejecutable
├── launcher/                 # Interfaz de configuración avanzada
├── src/                      # Editor, dashboard, chat, estilos y logo
├── tests/                    # Pruebas automatizadas
├── dashboard.html
├── index.html
├── streaming.html
├── server.mjs                # Servidor y colaboración
├── launcher.mjs              # Gestión del proceso local
├── streaming.mjs             # Integraciones con plataformas
├── maintenance.mjs           # Respaldo y restauración
├── reliability.mjs           # Persistencia y recuperación
├── package.json
└── README.md
```

La distribución de usuario puede omitir las pruebas y herramientas de compilación. Para recompilar el ejecutable, consulta [DESKTOP.md](DESKTOP.md) en la versión de desarrollo.

## Seguridad, actualizaciones y respaldos

- Mantén `.runtime/`, `.backups/`, `.runtime-restored*/`, archivos `.env` y credenciales fuera del repositorio. El archivo `.gitignore` incluye estas exclusiones; comprueba también el historial de Git antes de publicar.
- No compartas el código de propietario, la URL privada de OBS, las sesiones ni los tokens OAuth. Los respaldos contienen información privada sin cifrar.
- La configuración del lanzador para Windows utiliza DPAPI de la cuenta de usuario; esto no significa que todos los datos de `.runtime` estén cifrados.
- Antes de actualizar, usa **Salir de CoStream** y conserva `.runtime/`, los respaldos y cualquier herramienta local necesaria. No copies esos datos a una instalación de otra persona.
- Los respaldos y restauraciones deben realizarse con el servidor detenido. La restauración crea una carpeta nueva sin sobrescribir automáticamente la actual.

```powershell
npm.cmd run backup -- --offline
```

CoStream Studio está diseñado para una red privada. No se recomienda exponer directamente el servidor a Internet. El proyecto no cuenta con una auditoría integral de seguridad.

## Estado del proyecto y roadmap

**Versión actual: v0.9.11 — Tray Refinement (beta previa a la versión estable).**

| Etapa | Estado |
| --- | --- |
| Editor colaborativo, multimedia y Soundboard | Implementado |
| Gestión del equipo e integración OBS | Implementado |
| Tutorial, lanzador y primer acceso | Implementado |
| Ejecutable Windows e integración de bandeja nativa | Implementado |
| Acceso al editor desde el dashboard | Implementado en v0.9.11 |
| Validación integral en Windows, OBS y transmisiones reales | Pendiente |
| v1.0.0 — Primera versión estable | Planificada |
| Motion Studio, Widget Studio, Interactive Studio y Automation Studio | Exploración futura |

Las funciones futuras no están incluidas en la versión actual y pueden cambiar durante el desarrollo.

## Autor

**CoStream Studio — Creado por Culyto_**

Proyecto de desarrollo enfocado en la colaboración creativa y el control multimedia de transmisiones en vivo.

Si encuentras un problema, puedes reportarlo en [Issues](../../issues) si están habilitados, indicando la versión, el sistema operativo y los pasos para reproducirlo. No adjuntes códigos de acceso, URLs privadas, tokens ni carpetas de datos.

---

<div align="center">
  <strong>CoStream Studio</strong><br />
  <sub>Tu transmisión. Tu equipo. Un mismo lienzo.</sub>
</div>
