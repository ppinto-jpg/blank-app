# Pista

App web para la pulsera **H59** (la de QWatch Pro), pensada para atletismo. Se abre en iPhone con **Bluefy**, un navegador gratuito con Bluetooth. No hay cuentas, servidores ni costos: los datos quedan en el teléfono.

## Usarla
1. Instalá [Bluefy](https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055) y abrí ahí la dirección de la app (tiene que ser HTTPS).
2. Cerrá QWatch Pro: la pulsera habla con una sola app a la vez.
3. Cargá tu perfil, tocá **Conectar** y elegí la H59.

`?demo=peak`, `?demo=build` y `?demo=ill` muestran la app con datos inventados.

## Qué hace
Preparación diaria, batería corporal, estrés, HRV, SpO₂, sueño detallado, pulso en vivo con zonas, VO₂ máx, puntaje de rendimiento contra tu baseline, fitness/fatiga/forma, puesta a punto para competencias, marcas, aviso de posible enfermedad, grabación con GPS y vueltas, detección de entrenamientos y exportación TCX para subir a mano a Strava.

## Con la pantalla apagada
iOS suspende las páginas web al bloquear el teléfono, así que **no hay sincronización en segundo plano ni notificaciones**. Se compensa así:
- **La pulsera mide sola** (pulso cada 5 min, sueño, estrés, HRV, SpO₂, pasos) y guarda unos 7 días. Al abrir la app se descarga todo y se detectan los entrenamientos.
- **Modo bolsillo**: durante un entrenamiento deja la pantalla negra y el táctil bloqueado, con pulso en vivo y GPS activos.
- Si el teléfono se bloquea igual, el tramo de pulso que falta se completa con la memoria de la pulsera (el recorrido GPS no).
- **Ícono de inicio**: `icono.html`, agregada desde Safari, abre la app en Bluefy con `bluefy://open?url=…`. El `#volver` final evita recargar si ya estaba abierta (recargar corta el Bluetooth). Los pasos están en Ajustes.
- **Automatización de Atajos**: "cuando se detiene la alarma → Abrir URL" con esa misma dirección.
- **Recargar la página corta el Bluetooth** (límite de iOS). La app reconecta sola si el navegador recuerda el permiso; si no, con un toque.
- **Intervalos de la pulsera**: pulso cada 5 min; estrés y HRV cada 30; oxígeno cada hora. Sólo el del pulso se puede elegir. En Hoy → *Ver todas las mediciones* se controla qué registró.

## Límites
- No es un dispositivo médico. La presión es una estimación óptica.
- El registro nativo de deportes de la pulsera no está decodificado: los entrenamientos se deducen del pulso y los pasos.
- iOS puede borrar los datos de una página que no se usa por varios días: guardá copias desde Ajustes.
- Probada con una pulsera simulada; falta validarla con una H59 real en Bluefy.

## Código
`web/` es HTML y JavaScript sin dependencias ni compilación. `cd web && npm test` corre las pruebas (Node 22).
El protocolo se basa en la ingeniería inversa del proyecto OpenH59 y en documentación comunitaria de la familia QC Wireless / Colmi.
