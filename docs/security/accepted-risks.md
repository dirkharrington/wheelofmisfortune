# Accepted risks

Every GHSA ID on this page must also be in `osv-scanner.toml`, and the reverse. Expires is `-` for a risk no scanner
ignores. An entry needs the user's acceptance, an owner and a revisit date.

| Date | Item | Decision | Owner | Revisit | Expires |
|---|---|---|---|---|---|
| 2026-12-21 | Shared `<user>.github.io` origin: every Pages site on the account shares one origin, and so one `localStorage`. | Accepted by the user on 2026-12-21, as in chronograph. Every Pages site on the account is the user's own code. | architect | Before adding a site by someone else to the account, or choosing a custom domain. | - |
| 2026-12-21 | Framing (ASVS 14.4.7): GitHub Pages can't send `X-Frame-Options` or `frame-ancestors`, and a meta element can't set either. The app checks for a frame and shows only its name and a link to open it in its own tab, so there is nothing to trick a visitor into clicking (ADR 0008). What remains is the missing header, which scanners report. | Accepted by the user on 2026-12-21, and in this smaller form with ADR 0008 on 2026-12-22. | architect | Before adding accounts, if the frame check is removed, or when moving to a host that can send headers. | - |
