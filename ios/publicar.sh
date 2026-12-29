#!/usr/bin/env bash
# Publica la web y la app en la carpeta `pista/` de gh-pages. No toca nada más de esa rama.
# Uso: ios/publicar.sh [carpeta temporal]. Necesita `gh`, y la compilación terminada para el commit actual.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"; root=$PWD repo=ppinto-jpg/blank-app tmp=${1:-$(mktemp -d)} sha=$(git rev-parse HEAD)
[ -z "$(git status --porcelain web ios)" ] || { echo "Hay cambios sin guardar"; exit 1; }
v=$(grep -oE 'app\.js\?v=[0-9]+' web/index.html | grep -oE '[0-9]+$')
read -r run number state < <(gh api "repos/$repo/actions/runs?head_sha=$sha&per_page=1" --jq '.workflow_runs[0] | "\(.id) \(.run_number) \(.conclusion)"')
[ "$state" = success ] || { echo "La compilación de $sha no terminó bien: $state"; exit 1; }
gh api "repos/$repo/actions/artifacts/$(gh api "repos/$repo/actions/runs/$run/artifacts" --jq '.artifacts[] | select(.name=="Pista-ipa").id')/zip" > "$tmp/ipa.zip"
rm -rf "$tmp/ipa"; mkdir "$tmp/ipa"; unzip -q "$tmp/ipa.zip" -d "$tmp/ipa"

git fetch -q origin gh-pages; git worktree add -q --detach "$tmp/pages" origin/gh-pages
trap 'git -C "$root" worktree remove --force "$tmp/pages"' EXIT
out=$tmp/pages/pista; mkdir -p "$out/app"
cp -R web/index.html web/icono.html web/style.css web/icon.png web/js 'web/#volver' "$out/"
sed -i.bak -E "s#from '(\./[a-z]+\.js)'#from '\1?v=$v'#" "$out"/js/*.js; rm "$out"/js/*.bak # que el teléfono no mezcle versiones
cp ios/sitio/index.html "$tmp/ipa/Pista.ipa" "$out/app/"
VERSION=$(sed -nE 's/.*MARKETING_VERSION: "(.*)"/\1/p' ios/project.yml) BUILD=$number SIZE=$(wc -c < "$tmp/ipa/Pista.ipa") NOTES=$(cat ios/sitio/novedades.txt) python3 - > "$out/app/apps.json" <<'PY'
import datetime, json, os
e, base = os.environ, "https://ppinto-jpg.github.io/blank-app/pista"
print(json.dumps({"name": "Pista", "subtitle": "App para la pulsera H59", "iconURL": f"{base}/icon.png", "website": f"{base}/app/", "tintColor": "#C8452D", "featuredApps": ["app.pista.h59"], "news": [], "apps": [{
    "name": "Pista", "bundleIdentifier": "app.pista.h59", "developerName": "Pista", "subtitle": "Pulso, sueño y rendimiento con la pulsera H59", "localizedDescription": "Pulso en vivo, sueño, estrés, recuperación, carga y rendimiento para atletismo. Los datos quedan en tu teléfono.",
    "iconURL": f"{base}/icon.png", "tintColor": "#C8452D", "category": "lifestyle", "screenshots": [],
    "versions": [{"version": e["VERSION"], "buildVersion": e["BUILD"], "date": datetime.date.today().isoformat(), "localizedDescription": e["NOTES"], "downloadURL": f"{base}/app/Pista.ipa", "size": int(e["SIZE"]), "minOSVersion": "16.4"}],
    "appPermissions": {"entitlements": [], "privacy": {"NSBluetoothAlwaysUsageDescription": "Para leer tu pulsera H59 y sensores de pulso.", "NSLocationWhenInUseUsageDescription": "Para medir distancia, ritmo y recorrido durante un entrenamiento."}}}]}, ensure_ascii=False, indent=2))
PY
cd "$tmp/pages"; git add pista; git diff --cached --name-only | grep -v '^pista/' && { echo "Cambios fuera de pista/"; exit 1; }
git diff --cached --quiet && { echo "Nada nuevo"; exit 0; }
git commit -qm "${MENSAJE:-Pista: publicar web y app}"; git push -q origin HEAD:gh-pages; git diff --stat HEAD~ | tail -3
