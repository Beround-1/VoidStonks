# VoidStonks self-hosted web release

This deployment builds the `deploy/` tree with `npm run build` (`scripts-actu/build-dist.mjs`) and serves `dist/` through a dedicated Nginx virtual host at `https://warframe.anisolo.online` under GPL-3.0 (`LICENSE`).

## Architecture on `anisolo-server`

- **Static & Isolation:** Nginx serves `/var/www/voidstonks/current` with gzip compression, long-lived cache headers for ML/OCR/WASM assets, and `COOP: same-origin` + `COEP: credentialless` for multi-threaded WASM OCR (`PaddleOCR` + `onnxruntime-web` and `Tesseract` hosted locally in `js/paddle/` and `js/tesseract/`).
- **Caching API Proxies (`/api-cache/`, `/arb-api/`, `/riven-data/`):** Nginx caches upstream responses in `voidstonks_api` (`/var/cache/nginx/voidstonks`) with `proxy_cache_use_stale` so the site stays fast and resilient even during upstream outages.
- **Cloud Inventory Sync (`/sync-api/`):** `self-host/sync-server.mjs` runs as `voidstonks-sync.service` on `127.0.0.1:47910` (storing 6-char sync snapshots in `/var/lib/voidstonks-sync` with 30-day TTL).
- **Automated Content Updates:** `self-host/auto-update.sh` runs via `voidstonks-update.timer` to fetch new Warframe items/relics/arcanes (`scripts/actualizar_contenido.py`, `scripts/generar_ocr_names.py ru`), rebuild `dist/`, and atomically update `/var/www/voidstonks/current`.
- **Farm market ranking:** The same timer refreshes the latest day and seven-day rankings from the relics.run archive of Warframe Market trades. When the archive is unavailable, the update keeps the last published ranking. To refresh manually before building, run `node scripts/wfm/farm-market.mjs`.

## Releases

Releases are stored in `/var/www/voidstonks/releases/`. To publish manually, build `dist/` and copy its contents along with `source/voidstonks-source.tar.gz`, then update `/var/www/voidstonks/current`. Test and reload Nginx after configuration changes (`nginx -t && systemctl reload nginx`).
