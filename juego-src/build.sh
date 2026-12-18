#!/bin/bash
# Arma dist/ (lo que se publica en gh-pages/juego/)
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/assets/tex dist/assets/snd dist/datos dist/lib
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/juego.js --legal-comments=none --log-level=warning
cp index.html dist/
cp node_modules/@babylonjs/core/assets/meshopt/meshopt_decoder.js dist/lib/ 2>/dev/null || true
cp /home/claude/assets_glb/buque.glb dist/assets/buque.glb
cp /home/claude/assets_glb/soldado_m.glb dist/assets/soldado.glb
cp /home/claude/assets_glb/fusil_m.glb dist/assets/fusil.glb
cp /home/claude/assets_glb/pistola_m.glb dist/assets/pistola.glb
cp /home/claude/assets_tex/dcr*.webp /home/claude/assets_tex/menu_fondo.jpg dist/assets/tex/
cp /home/claude/assets_snd/*.mp3 dist/assets/snd/
cp datos/colisiones.json datos/navegacion.json dist/datos/
du -sh dist; ls -la dist dist/lib
