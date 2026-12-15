# Guarded Squad analytics

Install intel.mjs as /opt/guarded-intel.mjs and alerts.mjs as /opt/alerts.mjs with Node 20+. Create /var/www/guarded-intel owned by root. Install the service and timer in /etc/systemd/system, reload systemd, enable --now guarded-intel.timer and use the nginx alias in nginx.conf. The service reads the deployed endgame-market.json. Only feed.json is public. Keep memory.json private.

Optional /etc/guarded-intel.env (root, mode 0600)

    INTEL_RULES='{"kullervo_prime_set:":{"low":80,"high":150},"primed_continuity:0":{"low":25}}'
    TELEGRAM_TOKEN=
    TELEGRAM_CHAT=
    DISCORD_WEBHOOK=
    YOUTUBE_API_KEY=
    BUILD_SNAPSHOT=

Rules apply to the sampled live order books only. Thresholds are inclusive on the cheapest online PC crossplay sale. A repeated crossing requires a return outside the threshold or a change of direction. Browser watchlists are local and independent. YouTube searches the last two weeks every two hours with an API key.

BUILD_SNAPSHOT points to a readable authorized JSON export with at (Unix milliseconds) and data (array of builds with title, item, author, score, forms, updated ISO timestamp, url, mentions array of mod slugs and elements array of English damage names). Existing snapshot is retained by default. No scheduled Overframe scraping.
