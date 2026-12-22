# Accepted risks

Every GHSA ID on this page must also be in `osv-scanner.toml`, and the reverse. Expires is `-` for a risk no scanner
ignores. An entry needs the user's acceptance, an owner and a revisit date.

| Date | Item | Decision | Owner | Revisit | Expires |
|---|---|---|---|---|---|
| 2026-12-21 | Shared `<user>.github.io` origin: every Pages site on the account shares one origin, and so one `localStorage`. | Accepted by the user on 2026-12-21, as in chronograph. Every Pages site on the account is the user's own code. | architect | Before adding a site by someone else to the account, or choosing a custom domain. | - |
| 2026-12-21 | Framing (ASVS 14.4.7): any site can show the app in a frame and try to trick a visitor into clicking it. GitHub Pages can't send `X-Frame-Options` or a `frame-ancestors` policy, and a meta element can't set either. | Accepted by the user on 2026-12-21, and on 2026-12-22 with saved wheels included. The app has no accounts, and a tricked click could at most change or clear what the app saves in that browser: the options, saved wheels, recent results, misfortune mode and theme. | architect | Before adding accounts or any action with an effect outside the browser, or when moving to a host that can send headers. | - |
