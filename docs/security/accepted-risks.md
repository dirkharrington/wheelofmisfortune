# Accepted risks

Every GHSA ID on this page must also be in `osv-scanner.toml`, and the reverse. Expires is `-` for a risk no scanner
ignores. An entry needs the user's acceptance, an owner and a revisit date.

| Date | Item | Decision | Owner | Revisit | Expires |
|---|---|---|---|---|---|
| 2026-12-21 | Shared `<user>.github.io` origin: every Pages site on the account shares one origin, and so one `localStorage`. | Proposed, as in chronograph (needs the user's acceptance). Every Pages site on the account is the user's own code. | architect | Before adding a site by someone else to the account, or choosing a custom domain. | - |
