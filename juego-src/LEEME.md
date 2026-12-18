# OBT 12.000 · Shooter a bordo — versión Babylon.js

Código fuente del juego publicado en `/juego/`. Reemplaza de a poco a la versión Godot (`/godot/`).

## Estructura
- `src/` — el juego (JS, módulos ES). Se empaqueta con esbuild en `juego.js`.
  - `entrada.js` — teclado/mouse y **táctil nuevo** (stick flotante, mira por dedo, asistencia opcional).
  - `jugador.js`, `arma.js` — control en primera persona y armas (mismos números que Godot).
  - `mundo.js` — colisiones del buque (cajas de `datos/colisiones.json`), raycast y cápsula.
  - `nav.js` — malla de navegación (la que horneó Godot) con A*, embudo y escalas.
  - `bots.js`, `partida.js` — IA y reglas (port de bot.gd y partida.gd): todos contra todos, equipos, conquista de bases y buscar y destruir.
  - `red.js` — multijugador por salas (PeerJS/WebRTC, anfitrión autoritativo, instantáneas a 15 Hz).
  - `ik.js` — IK de dos huesos para que las manos agarren el arma (primera y tercera persona).
  - `personajes.js`, `motor.js`, `efectos.js`, `hud.js`, `sonido.js`.
- `datos/` — colisiones y navegación.
- `herramientas/` — scripts de Python que sacaron todo del export de Godot:
  `gdc.py` (scripts .gdc → texto), `rsrc.py` (recursos binarios), `scn2glb.py` (escenas → GLB),
  `ogg.py` (audio), `pck.py` (paquete .pck).
- `godot-recuperado/` — los scripts y shaders de Godot recuperados del export, como referencia.

## Colisiones y navegación
- `node build_colision.mjs` → `datos/paredes.bin.gz`: paredes y mamparos reales del modelo (triángulos casi verticales), sin escalones bajos (< 45 cm), postes finos ni objetos chicos.
- `node build_nav.mjs` → `datos/navegacion.json`: navegación rehorneada con Recast sobre la misma geometría de colisión (cajas de Godot + paredes reales), así los bots no cruzan paredes.

## Compilar
```
npm install
./build.sh      # genera dist/ (copiar a gh-pages/juego/)
```
Los modelos (buque.glb, soldado.glb, fusil.glb, pistola.glb), texturas y sonidos ya están en `/juego/assets/`.

## Pruebas
- `node sim.mjs bomba 300` — simula la IA sin render y avisa si algún bot se traba.
- `node prueba_tactil.mjs` — dos dedos simulados (stick + mira) en un celular apaisado.
- `node prueba_red.mjs local equipos` — anfitrión e invitado en dos pestañas (`peer` usa el servidor real de PeerJS).

## Depuración por URL
`?auto` entra directo · `&bots=6&modo=todos&calidad=media` · `&pos=x,y,z&yaw=grados` · `&camara=x,y,z,tx,ty,tz` · `&verbot=0` · `?auto=crear&codigo=abcd` / `?auto=unirse&sala=abcd` · `&red=local` (red entre pestañas sin internet)
