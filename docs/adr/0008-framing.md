# ADR 0008: Refuse to run inside another site's frame

- Status: **Accepted** (2026-12-22, by the user), option B. The accepted risk asked for another look before any
  action with an effect outside the browser, and group 4 adds some
- Date: 2026-12-22

## Context

Any site can show the app in a frame and trick a visitor into clicking it (ASVS 14.4.7). GitHub Pages can't send
`X-Frame-Options` or `frame-ancestors`, and a meta element can't set either.

What a tricked click could do:

| Today | After groups 4 to 6, as well |
|---|---|
| Change or clear the options, saved wheels, results, misfortune mode and theme | Accept a wheel from a link the attacker wrote, or replace saved wheels (importing needs a file the visitor picks) |
| | Overwrite the clipboard with a link or a result |
| | Save a file of the visitor's wheels to their own device |
| | Go full screen, play sound, reload the page |

It could never read anything back: the framing site can't see into the frame. Current browsers also give a framed site its
own storage for each outer site ([MDN](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/State_partitioning),
[Chrome](https://developer.chrome.com/docs/privacy-security/storage-partitioning)), so the frame would usually show an
empty app instead of the visitor's wheels. We don't rely on that.

## Options

| Option | For | Against |
|---|---|---|
| A. Accept the wider risk | No work | The clipboard, full screen and attacker-written links are now in reach |
| **B. Don't run in a frame (chosen)** | Small. When `window.top` isn't `window.self`, the app shows only its name and a link that opens it in its own tab. The outer page can't fake that check, and blocking scripts in the frame stops the app altogether | Nobody can embed the wheel in another page. A scanner still reports the missing header |
| C. Jump out of the frame | Same cost | The outer page can block the jump, so the app could still be clicked |
| D. A host that sends headers | Meets ASVS 14.4.7 to the letter | A new host, a new address, and stored wheels don't move with it |
| E. Ask again before each action | Works in any frame | Friction for everyone, and a second click can be tricked too |

## Decision

Option B, as pull request 4.0, before anything in group 4 that acts outside the browser. The accepted-risk entry stays,
because the header is still missing, but what remains is much smaller.

Even with option A, all of these stay: nothing is copied, saved, made full screen or reloaded without a click, a second
click of a double-click is ignored, and every replaced wheel has an Undo.

## Consequences

- An end-to-end test loads the built app in a frame and checks that there is no wheel, no button and no Space shortcut.
- A trick that uses a second window instead of a frame isn't covered. The frame headers wouldn't stop that either.
- Until 4.0 is built, the current entry in `docs/security/accepted-risks.md` stands. Pull request 4.0 changes it to: "GitHub
  Pages can't send `X-Frame-Options` or `frame-ancestors`, and a meta element can't set either. The app checks for a frame
  and shows only its name and a link to open it in its own tab, so there is nothing to trick a visitor into clicking. What
  remains is the missing header, which scanners report." Revisit before adding accounts, if the frame check is removed, or
  when moving to a host that can send headers.
