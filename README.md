# Creampie Holdings

Personal investing, global markets and daily money app (v2.0, HOLO design): net worth across brokers, an advisor that scores every asset with its reasons and backtest, interactive charts, several alerts per asset, world markets cockpit, practice trading, Trading 212 trading, and the original budget, card, gold and zakat tools.

- `web/` app source (Preact + htm). `tools/build.sh` builds it into `docs/` (GitHub Pages). iPhone uses it as a Home Screen app.
- Desktop: on screens 960px and wider the app switches to a sidebar layout (`web/desktop.js`). Shortcuts: `N` add, `1` to `4` main tabs, `/` markets search, `Esc` close.
- `android/` Android app (WebView shell, 8 home-screen widgets, background alerts, in-app updater). Releases: `docs/android/version.json` + APK.
- `action/` online job every 10 minutes: news (gold and gold mining), iPhone push alerts, Sunday summary, `docs/macro.json` (NBP rates, earnings, insider buying, 13F), `docs/watchdog.json` (US House trades from official disclosures, insider buys and sells, flights of company-registered jets) and `docs/company.json` (SEC id, news and insider trades for popular companies).
- `relay/` optional Cloudflare Worker so the iPhone app can reach the Trading 212 API (Android talks to Trading 212 directly). Its `/pub` route reads a short list of public sites that browsers cannot read directly (Google News search, SEC company search).
- Tests: `tools/e2e.mjs` (whole app at iPhone size), `tools/e2e21.mjs` (v2.1: data migration safety with fake old data from `tools/seed-old.mjs`, search, rename, pies, watch presets, new screens), `tools/unit.mjs` (gold hint maths, disclosure parser), `tools/t212mock.mjs` + `tools/t212test.mjs` (Trading 212 API mock and trading flow).

All money data stays on the device. Nothing personal is stored in this repository.

## Open source

Creampie Holdings is open source under the MIT License (see `LICENSE`). You can read, copy and change the code.

- It uses only free, public data sources: CNBC quotes (unofficial), Coinbase, gold-api.com, NBP (Polish central bank), Google News search, SEC EDGAR, the US House Clerk disclosure site, OpenInsider, the FAA aircraft registry, OpenSky Network and OurAirports. Each screen says where its numbers come from and how fresh they are.
- Projections and hints are estimates from past prices, with the method shown. They are not financial advice.
- Your money data is never sent to any server. iPhone alert settings travel encrypted; only the online job can read them.
- Private keys (Web Push, config key, Android signing key) are not in this repository. They live in GitHub secrets and in ignored local files.
- Third-party code: Preact and htm (MIT), TradingView Lightweight Charts (Apache-2.0), web-push (MPL-2.0).
