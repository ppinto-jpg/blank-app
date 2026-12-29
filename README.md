# Pista

App de iPhone para la pulsera **H59** (la de QWatch Pro), pensada para atletismo. Todo queda en tu teléfono: no hay cuentas ni servidores propios.

| | |
|---|---|
| **Hoy** | Preparación, batería corporal, pulso en reposo, HRV, SpO₂, estrés, pasos, calorías, recomendaciones y **aviso de posible enfermedad** |
| **En vivo** | Pulso en tiempo real con zonas, medición de oxígeno, presión y estrés, y entrenamientos con GPS y vueltas |
| **Sueño** | Fases, ciclos, eficiencia, latencias, pulso y HRV nocturnos, deuda, regularidad y desglose del puntaje |
| **Rendimiento** | Puntaje contra tu baseline (50 = tu normal), estado (en pico, construyendo, fatigada…), fitness/fatiga/forma, VO₂ máx, predicciones, ritmos, marcas y puesta a punto |
| **Actividades** | Publicación automática en Strava, exportación TCX |

## Instalarla en el iPhone

Cada cambio compila un IPA sin firmar en GitHub Actions: pestaña **Actions → App iOS → última corrida → Artifacts → Pista-ipa** (hay que tener sesión iniciada en GitHub). Descomprimí el zip y vas a tener `Pista.ipa`.

**Sin Mac, gratis:** [Sideloadly](https://sideloadly.io) (Windows o Mac)
1. Conectá el iPhone por cable, arrastrá `Pista.ipa` y poné tu Apple ID.
2. En el iPhone: Ajustes → General → VPN y gestión de dispositivos → confiá en tu Apple ID.
3. Ajustes → Privacidad y seguridad → **Modo desarrollador** → activar y reiniciar.

Con un Apple ID gratuito la firma **vence a los 7 días**: hay que reinstalar encima (los datos se conservan mientras no la borres). [AltStore](https://altstore.io) y SideStore la renuevan solos.

**Con Mac:** `brew install xcodegen && xcodegen generate --spec App/project.yml`, abrí `App/Pista.xcodeproj`, elegí tu equipo y dale Run.

**Con cuenta de desarrollador de Apple (US$ 99/año):** TestFlight, sin vencimiento semanal.

## Primer uso

1. **Cerrá QWatch Pro** y quitale el permiso de Bluetooth: la pulsera habla con una sola app a la vez.
2. Cargá tu perfil, vinculá la pulsera y dejá que sincronice los últimos 7 días.
3. Si no llegan sueño ni SpO₂, poné en Ajustes → Avanzado la parte de tu mail anterior a la @ de QWatch Pro.
4. No cierres la app deslizándola hacia arriba: iOS deja de despertarla en segundo plano.

Los puntajes contra baseline necesitan unas dos semanas de datos para ser confiables.

## Strava

Strava exige **suscripción** para crear una aplicación propia.

1. Entrá a [strava.com/settings/api](https://www.strava.com/settings/api) y creá una aplicación con *Authorization Callback Domain* = `localhost`.
2. En Pista: Ajustes → Strava, pegá Client ID y Client Secret y conectá. Se guardan en el llavero del iPhone. **No los subas a este repositorio.**

Sin suscripción: abrí la actividad, exportá el TCX y subilo en [strava.com/upload](https://www.strava.com/upload/select).

Qué se publica solo:
- Lo que empezás **en la app**: siempre.
- Lo que empezás **en la pulsera**: cuando avisa que terminó y el teléfono está cerca.
- Lo que la app **deduce** de tu pulso y pasos: primero te pregunta, salvo que actives la publicación automática en Ajustes.

## Límites que conviene conocer

- El **registro nativo de deportes** de la H59 no está documentado. Los entrenamientos iniciados en la pulsera se reconstruyen con el pulso cada 5 minutos y los pasos cada 15: horario, distancia y curva son aproximados. Para series, empezá desde la app.
- El pulso óptico de muñeca falla en cambios bruscos de ritmo. La app acepta cualquier **banda de pecho** Bluetooth estándar.
- En los historiales de estrés y HRV, el horario podría estar corrido media hora: las fuentes no coinciden.
- La **presión** es una estimación, no sirve para diagnosticar. El VO₂ máx también es estimado.
- El aviso de enfermedad compara pulso nocturno, HRV, SpO₂, estrés y sueño con tu normal. Puede equivocarse en los dos sentidos. **No es un dispositivo médico.**

## Código

- `PistaCore/`: protocolo, almacenamiento, análisis y Strava en Swift puro. `swift test --package-path PistaCore`
- `App/`: SwiftUI, Bluetooth, GPS. Para verla con datos de ejemplo: argumentos `-demo peak|build|ill -tab 0…4`
- `.github/workflows/ios.yml`: tests, IPA y capturas. Un tag `v1.0.0` publica un Release.

El protocolo sale de la ingeniería inversa de OpenH59 y de la documentación comunitaria de pulseras Colmi. Proyecto no afiliado a QWatch Pro ni a Strava.
