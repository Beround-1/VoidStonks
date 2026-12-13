# VoidStonks self-hosted web release

This deployment builds the upstream `deploy/` tree with `pnpm run build` and serves `dist/` through a dedicated Nginx virtual host. The upstream GPL-3.0 license is in `LICENSE`. The public site links to the upstream repository and a tarball of the source for this release.

Live prices, game state and analytics use upstream public services. The two read-only Riven data endpoints go through a same-origin Nginx route because that provider's browser CORS header names the original domain. The website retains the upstream language options and browser storage. Market account integration is provided by the upstream desktop application.

`nginx.conf` is the dedicated virtual host for `warframe.anisolo.online`. A DNS-only CNAME points it at `anisolo.online`. The host's Nginx stream map sends the TLS name to `web_backend`. Certbot renews its `voidstonks-anisolo` certificate using `/var/lib/letsencrypt` with HTTP-01. The former sslip.io address redirects to the new hostname on the same server.

Releases are stored in `/var/www/voidstonks/releases/`. To publish a tested release, put `dist/` contents there along with `source/voidstonks-source.tar.gz`, then point `/var/www/voidstonks/current` at the release directory. A rollback switches the symlink back to the previous release. Test and reload Nginx after configuration changes.
