# Architecture

The app is a set of static files. Everything runs in the browser, and all state lives in three stores: the current wheel, the saved wheels and the settings.

![Class diagram: components use WheelStore, which uses pure domain modules and the Platform interface](diagrams/class-1-overview.png)

The diagram shows the app before saved wheels, the options list, the settings store, sharing, the frame check, draws, the presenter view, sound, the shortcuts help, the update prompt, the results panel, the QR code and the text catalogue were added; the table below is current.

Full detail: [class diagrams](Class-Diagrams) and [sequence diagrams](Sequence-Diagrams).

## The parts

| Part | Files | Job |
|---|---|---|
| Root | [app.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/app.ts) | Inside a frame, show only a link. Otherwise move data from old versions, then show the board |
| Components | [board/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/board/board.ts), [wheel/wheel.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/wheel/wheel.ts), [command-bar/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/command-bar/command-bar.ts), [options/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/options/option-list.ts), [saved-wheels/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/saved-wheels/saved-wheels.ts), [results/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/results/results.ts), [sharing/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/sharing/link-offer.ts), [save-warning/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/save-warning/save-warning.ts), [draws/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/draws/draws.ts), [confetti/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/confetti/confetti.ts), [help/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/help/shortcuts-help.ts), [update-prompt/](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/update-prompt/update-prompt.ts) | Show state and pass user actions to the store. [label-fit.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/wheel/label-fit.ts) sizes the wheel's labels |
| Saved wheels store | [saved-wheels.store.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/saved-wheels/saved-wheels.store.ts) | Save, load, replace, rename, move, delete, export and import wheels, with one step of undo. Changes the current wheel only through `WheelStore` |
| Settings store | [settings.store.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/settings/settings.store.ts) | Hold and save the theme, colours, spin length, sound, volume, confetti and language |
| Texts | [i18n/en.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/en.ts), [es.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/es.ts), [messages.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/messages.ts), [i18n.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/i18n.ts) | Every text a person sees or hears, in one catalogue for each language. `I18n` picks the language, and the locales for dates and sorting |
| Presenter | [presenter.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/presenter/presenter.ts) | Hold whether the presenter view is on, and keep full screen in step with it, even when the browser answers late or leaves by itself |
| Wheel store | [wheel/wheel.store.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/wheel/wheel.store.ts) | Hold all wheel state as signals, make every change, save it. One step of undo for the options and one for the results |
| Domain | [options.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/options.ts), [saved-wheel.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/saved-wheel.ts), [portable.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/portable.ts), [starters.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/starters.ts), [results.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/results.ts), [qr.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/qr.ts), [sound.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/sound.ts), [settings.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/settings.ts), [language.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/language.ts), [random.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/random.ts), [wheel-geometry.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/wheel-geometry.ts) | Pure functions: label and name rules, the file and link format, the random draws, the drawing maths, the counts of the results, the QR code, the times of the ticks, the choice of language |
| Storage | [persisted-state.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/persisted-state.ts), [results-storage.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/results-storage.ts), [wheels-storage.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/wheels-storage.ts), [settings-storage.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/settings-storage.ts), [old-keys.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/old-keys.ts) | Read, check and write the four saved entries, and move then remove those of earlier versions |
| Platform | [platform.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/platform/platform.ts) | The only way to reach a browser API |
| Input guards | [repeat-click.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/repeat-click.ts), [ignore-key-repeat.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/ignore-key-repeat.ts) | Ignore the second click of a double-click, and a held Enter, where they could act on something that has just moved or changed |
| Styles | [styles.css](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/styles.css) | Every style and theme token |

## The rules that shape it

1. **State changes in one place.** Components read signals and call store methods. Each store saves its own changes.
2. **Domain code is pure.** It never touches the browser. Randomness and storage are passed in.
3. **Browser APIs go through `Platform`.** Only `platform.ts` reads real globals, and ESLint refuses them elsewhere. So tests swap in `FakePlatform` and control time and chance.
4. **Expected problems don't throw.** Bad input returns a result with an error code. Blocked storage means the app runs in memory and says so.
5. **Components have no styles.** Angular would add them as inline `<style>` elements, which the [security policy](Security#content-security-policy) blocks.
6. **Texts live in the catalogue.** Components ask for a text by name, as in `t().help.title`. A message on the screen is kept as a function of the catalogue, not as words, so it can change language with the page. A text missing in one language doesn't compile.

## How data flows

1. The user acts, for example by pressing Space.
2. A component calls a store method such as `spin()`.
3. The store asks the domain functions for the outcome and updates its signals.
4. Angular redraws the parts that read those signals.
5. When the change is complete, the store saves to local storage. A spin saves when the wheel stops.

## State of the current wheel

| Signal | Meaning | Saved? |
|---|---|---|
| `options` | The whole list, in order: label, weight, paused | Yes |
| `active` | Computed: the options that aren't paused, which are the ones on the wheel | No |
| `eliminate` | Misfortune mode | Yes |
| `history` | Last 100 winners, newest first | Yes |
| `rotation` | Total degrees turned since the page loaded | No |
| `spinDurationMs` | Length of the current turn: 0, 2000, 4200 or 8000. Always 0 with reduced motion and after a skip | No |
| `spinning` | A spin is in progress | No |
| `result` | The last winner shown | No |
| `canSpin` | Computed: not spinning, and at least 2 active options | No |
| `saving` | Whether changes are being kept: `ok`, `unreadable` (nothing is written until a reload) or `failed` | No |
| `canUndoOptions`, `canUndoHistory` | Computed: whether Undo is on offer | No |

The public surface of each module is fixed in [contracts/modules.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/modules.md). Changing it is a contract change.
