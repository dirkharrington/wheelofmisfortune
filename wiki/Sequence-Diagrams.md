# Sequence diagrams

What happens, in order, for each main flow. The diagrams match the code at commit [`67be014`](https://github.com/dirkharrington/wheelofmisfortune/commit/67be014a3048df0d09ed2d92c1ab35bb7d44f231).

Two exceptions: diagram 9 shows an earlier CI with a separate build ([how it works now](CI-and-Deployment)), and diagrams 10 and 11 are newer and written in this page itself.

**Edit them:** download [sequence-diagrams.drawio](diagrams/sequence-diagrams.drawio) and open it at [app.diagrams.net](https://app.diagrams.net) or in the draw.io desktop app. Each diagram is a page in the file.

Solid arrows are calls, dashed arrows are returns. Boxes marked `alt`, `opt`, `loop` and `break` show choices, optional steps, repeats and early exits.

Diagrams 1 to 9 show the app before weights, editing, pausing, reordering, undo, the settings store, sharing, the frame check, skipping, sound, the update prompt and the text catalogue were added. The notes under each heading are current.

**Jump to:** [Start-up](#1-start-up) · [Add options](#2-add-options) · [Spin](#3-spin-the-wheel) · [Remove and clear](#4-remove-clear-and-misfortune-mode) · [Theme](#5-change-the-theme) · [Keyboard](#6-keyboard-shortcuts) · [Saved state](#7-read-and-write-saved-state) · [Offline](#8-offline-use-and-updates) · [Build and deploy](#9-from-pull-request-to-live-site) · [Save a wheel](#10-save-a-wheel-with-two-tabs-open) · [Open a shared link](#11-open-a-shared-link)

## 1. Start-up

`App` first checks for a frame, and stops there if it is in one. It then moves or removes data from earlier versions, before any store reads. Creating the store reads the saved state, so the first wheel drawn is already the user's own. The settings are read first, because the language they give decides the texts and the sample options.

![Sequence 1: start-up, from bootstrapApplication to the first drawn wheel](diagrams/sequence-1-start-up.png)

## 2. Add options

The preview while typing and the real add use the same `parseOptions` function, so they give the same answer about the text.

![Sequence 2: typing options, live feedback, then adding them](diagrams/sequence-2-add-options.png)

## 3. Spin the wheel

The winner is known before the wheel moves. The history entry and the save happen when the timer fires, or at once after a skip. With sound on, all the ticks are handed to the browser at the start.

![Sequence 3: drawing the winner, turning the wheel, then finishing the spin](diagrams/sequence-3-spin.png)

## 4. Remove, clear and misfortune mode

Changes to the options are ignored during a spin, and so is clearing the results. Misfortune mode can change at any time. Removing and clearing now offer Undo, which the diagram doesn't show.

![Sequence 4: removing an option, clearing all, clearing history, switching misfortune mode](diagrams/sequence-4-remove-and-clear.png)

## 5. Change the theme

`SettingsStore` now holds and saves the theme and the other settings, not `WheelStore`.

![Sequence 5: picking a theme, or the device changing its colour scheme](diagrams/sequence-5-theme.png)

## 6. Keyboard shortcuts

![Sequence 6: Space spins, slash focuses the option bar, Escape clears it](diagrams/sequence-6-keyboard.png)

## 7. Read and write saved state

The keys now end in `v2`. The first start copies the old ones and a later start removes them. After a failed read at the start, the current wheel isn't written until a reload. See [Storage and privacy](Storage-and-Privacy#data-from-earlier-versions).

![Sequence 7: reading saved state with fallbacks, and writing it after changes](diagrams/sequence-7-saved-state.png)

## 8. Offline use and updates

The service worker runs only in the production build.

![Sequence 8: first visit, later visits from the cache, and background updates](diagrams/sequence-8-offline-and-updates.png)

Once a new version is installed, the app now offers to reload. It reloads only on a click, and never during a spin. After **Later**, the next visit has the new version.

## 9. From pull request to live site

More in [CI and deployment](CI-and-Deployment).

![Sequence 9: checks on a pull request, then checks, build and deploy on main](diagrams/sequence-9-build-and-deploy.png)

## 10. Save a wheel with two tabs open

The store reads storage again before it writes, so a wheel saved in another tab is kept. A name another tab has just taken is refused once.

```mermaid
sequenceDiagram
  actor User
  participant Panel as SavedWheels
  participant Store as SavedWheelsStore
  participant Storage as Local storage
  User->>Panel: types a name, presses Enter
  Panel->>Store: save(name, replace)
  Store->>Storage: read the saved wheels again
  alt storage can't be read
    Store-->>Panel: refused (storage), nothing written
  else another tab has taken the name
    Store-->>Panel: refused (exists), the button now says Replace
  else allowed
    Store->>Storage: write the whole list
    Store-->>Panel: saved, or replaced with Undo
  end
  Panel-->>User: message under the name field
```

## 11. Open a shared link

The options sit after `#`, so the browser doesn't send them to the server. Nothing changes before a click.

```mermaid
sequenceDiagram
  actor User
  participant Offer as LinkOffer
  participant Portable as portable.ts
  participant Store as WheelStore
  participant Address as Address bar
  User->>Offer: opens the link
  Offer->>Address: read the link part
  Offer->>Portable: readLink(fragment)
  alt not a wheel link
    Portable-->>Offer: null, the address is left alone
  else a rule is broken
    Portable-->>Offer: refused
    Offer->>Address: clear the link part
    Offer-->>User: why it was refused
  else fine
    Portable-->>Offer: options
    Offer-->>User: every option with its chance, buttons off for a second
    opt Use this wheel
      User->>Offer: click
      Offer->>Store: replaceOptions(options, undoable)
    end
    Note over User,Offer: Keep mine leaves the wheel as it is
    Offer->>Address: clear the link part
  end
```
