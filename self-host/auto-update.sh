#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="${VOIDSTONKS_REPO_DIR:-/opt/voidstonks-repo}"
RELEASES_DIR="/var/www/voidstonks/releases"
CURRENT_LINK="/var/www/voidstonks/current"
REPO_URL="https://github.com/Beround-1/VoidStonks.git"
FORCE_BUILD="${1:-}"

if [ ! -d "$REPO_DIR/.git" ]; then
  git clone --depth 1 "$REPO_URL" "$REPO_DIR"
fi

cd "$REPO_DIR"
git fetch origin main --depth 1
git reset --hard origin/main

if [ ! -d node_modules ]; then
  npm install --no-save
fi

BEFORE_HASH="$(git status --porcelain; sha256sum deploy/assets/json/*.json | sha256sum)"
python3 scripts/actualizar_contenido.py || echo "[warn] actualizar_contenido failed, continuing with repo assets"
python3 scripts/generar_ocr_names.py ru || echo "[warn] generar_ocr_names ru failed, keeping existing dict"
for snapshot in assets/json/farm-market.json assets/json/endgame-market.json assets/json/baro-market.json; do
  if [ -s "$CURRENT_LINK/$snapshot" ]; then
    cp "$CURRENT_LINK/$snapshot" "deploy/$snapshot"
  fi
done
node scripts/wfm/farm-market.mjs || echo "[warn] farm market refresh failed, keeping the last snapshot"
node scripts/wfm/baro-market.mjs || echo "[warn] Baro market refresh failed, keeping the last snapshot"
AFTER_HASH="$(git status --porcelain; sha256sum deploy/assets/json/*.json | sha256sum)"

REV="$(git rev-parse --short=12 HEAD)"
REL_TAG="$REV"
if [ "$BEFORE_HASH" != "$AFTER_HASH" ]; then
  REL_TAG="${REV}-$(date -u +%Y%m%d%H%M)"
fi

TARGET="$RELEASES_DIR/$REL_TAG"
if [ -d "$TARGET" ] && [ "$FORCE_BUILD" != "--force" ]; then
  echo "[voidstonks-update] release $REL_TAG already deployed and no data changes."
  exit 0
fi

npm run build
rm -rf "$TARGET"
mkdir -p "$TARGET/source"
cp -a dist/. "$TARGET/"
tar --exclude='.git' --exclude='node_modules' --exclude='dist' -czf "$TARGET/source/voidstonks-source.tar.gz" -C "$(dirname "$REPO_DIR")" "$(basename "$REPO_DIR")"
ln -sfn "$TARGET" "$CURRENT_LINK"
echo "[voidstonks-update] deployed release $REL_TAG -> $CURRENT_LINK"
