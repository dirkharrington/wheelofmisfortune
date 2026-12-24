# Decisions

Architecture decision records (ADRs) say what was chosen and why. All twelve are accepted and built.

| ADR | Decision | Why |
|---|---|---|
| [0001: Stack](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0001-stack.md) | Angular 22, TypeScript 6, Vitest, Playwright, Node 24 | The versions that support each other, with strict checks |
| [0002: Styles and CSP](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0002-styles-and-csp.md) | One global stylesheet; components carry no styles | Keeps the security policy free of `unsafe-inline` on static hosting |
| [0003: Fair spins](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0003-fair-spins.md) | Draw the winner first, without bias, then animate to it | People must be able to trust the result |
| [0004: Persistence](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0004-persistence.md) | One local storage key, checked field by field | A damaged value never breaks the app |
| [0005: Saved wheels](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0005-saved-wheels.md) | A second local storage key, read again before every change | Wheels saved in another tab are kept, and a damaged wheel doesn't take the others with it |
| [0006: Options, storage and settings](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0006-option-model-and-storage.md) | Options become objects under new storage keys; settings get their own key | Weights and pauses fit. The old copy goes only once the new one is safely stored |
| [0007: Sharing by file and link](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0007-sharing-by-file-and-link.md) | One format for files and links, treated as untrusted | A shared wheel can't harm the person who opens it |
| [0008: Framing](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0008-framing.md) | The app refuses to run inside another page | GitHub Pages can't send the header that would prevent it |
| [0009: Browser features](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0009-browser-features.md) | How sound, full screen, the clipboard and updates reach the app | They stay behind `Platform`, and off where a browser lacks them |
| [0010: Results, saved mode and QR code](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0010-results-saved-mode-and-qr-code.md) | 100 results under their own key, misfortune mode saved with a wheel, and our own QR encoder | An older version still open in a tab would drop a longer list from the old key; the security policy rules out loading the encoder on demand |
| [0011: Spanish](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0011-spanish.md) | Our own catalogue of texts, with both languages in one app | A missing translation doesn't compile, a switch needs no reload, and nothing is loaded on demand |
| [0012: Wiki](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0012-wiki-sync.md) | The wiki lives in `wiki/` and is published after each deploy | Its pages are reviewed and tested like the code, and change together with the app |

**Write a new ADR** when a change affects the stack, the saved data, the security policy or a rule in `CLAUDE.md`. Copy the shape of an existing one: status, context, decision, consequences. A breaking change to the saved data also needs a new storage key and a migration.
