# ADR 0009: New browser features behind `Platform`

- Status: **Accepted** (2026-12-22, by the user)
- Date: 2026-12-22
- ADR 0011 adds `languages` and `setPageLanguage` to `Platform`

## Context

Groups 4 to 6 need the address, the clipboard, files, full screen, sound and app updates. Every browser API goes through
`Platform`, so that unit tests can replace it.

## Decision

1. The methods are in `contracts/modules.md` 2.0.0. None throws or rejects: each answers with a boolean or a result, and
   `false` covers "not supported", "refused" and "failed" alike.
2. **No change to the security policy.** None of these needs a new source or a new Trusted Types policy:

| Feature | How | Why the policy allows it |
|---|---|---|
| Sound | Oscillators in one `AudioContext`, made on the first sound, which always follows a click or key | No file is loaded, so no `media-src`. No `AudioWorklet`, which would load a script |
| Clipboard | `navigator.clipboard.writeText` | Not a fetch. We never read the clipboard |
| Save a file | A `blob:` address on a link with `download`, released a minute later | A download, not a page or a fetch. An end-to-end test proves it in Chromium, Firefox and WebKit |
| Read a file | A file field in the template; `Platform` checks the size, then reads | Not a fetch |
| Full screen | The page's root element | Not covered by the policy |
| Address | `location` and `history.replaceState`, with the full path | Setting an address with only `''` would resolve against `<base>` |
| Confetti | Elements styled in `styles.css`, places drawn with `fillRandom` | Style bindings, as for the wheel (ADR 0002). No canvas |

3. **Sound** is a list of tones handed over at the start of a spin. When each tick sounds is worked out in
   `domain/sound.ts` from the same rotation and easing as the wheel, so it can be tested without audio.
4. **Full screen is an extra.** The presenter view is a state of the app and works without it, because iPhones don't offer
   it for pages. Esc leaves full screen in the browser itself, often without a key event, so the app also listens for the
   change.
5. **Updates.** `onUpdateReady` reports Angular's `VERSION_READY`, and the only action is `reload()`.
   - Dismissing does nothing. The service worker makes a version the latest once it is installed and gives it to the next
     page load (`setupUpdate` and `assignVersion` in `ngsw-worker.js` 22.3.4), so the next visit updates anyway.
   - The app never calls `activateUpdate()`: it would switch the files under a running page.
   - Only a click on the prompt reloads, and the button is disabled during a spin. The prompt says that Undo is lost.
6. **Real globals are read in `platform.ts` only.** `app.config.ts` reads `window` today because Angular takes the service
   worker's address as a string before injection exists, so it can't be a `Platform` method. The read moves to
   `browserServiceWorkerScript()` in `platform.ts`, and ESLint's `no-restricted-globals` then refuses `window`, `document`,
   `navigator`, `crypto` and the rest of the list in the plan anywhere else. The rule in `CLAUDE.md` becomes "Only
   `platform.ts` reads real globals".
   Plain computation such as `Intl`, `TextEncoder` and `atob` isn't a browser API in this sense and stays allowed.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| Update source | `SwUpdate` passed to `createBrowserPlatform` | Components use `SwUpdate`: a second seam to fake. Our own worker messages: repeats Angular |
| Service worker address | Move the read | Record an exception: then the policy test needs one too |
| Clipboard refused | Show the text to copy | `document.execCommand`: deprecated, and needs a hidden field |
| Tick timing | All tones up front | A timer for each tick: drifts from the animation, and up to 144 timers a spin |

## Consequences

- `Platform` grows from 7 members to 20. `FakePlatform` grows with it, one pull request at a time.
- A browser that lacks a feature hides nothing: the button answers with a message, or the view works without it.
