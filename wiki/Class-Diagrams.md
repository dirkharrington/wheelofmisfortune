# Class diagrams

Much of this app is functions rather than classes, so TypeScript modules appear as `«module»` boxes. The diagrams match the code at commit [`67be014`](https://github.com/dirkharrington/wheelofmisfortune/commit/67be014a3048df0d09ed2d92c1ab35bb7d44f231).

They don't show what came later: saved wheels, `Board` (the main screen, split from `App`), sharing by file and link, the save warning, `Draws`, `Confetti`, `Presenter`, the sound module, the shortcuts help, the update prompt, `Results`, the QR code, the `OptionList` component, the text catalogue and `I18n`, `SettingsStore` and its storage, and options as objects with a weight and a pause. The theme has moved out of `WheelStore`. See [Architecture](Architecture#the-parts) for how those fit in.

**Edit them:** download [class-diagrams.drawio](diagrams/class-diagrams.drawio) and open it at [app.diagrams.net](https://app.diagrams.net) or in the draw.io desktop app. Each diagram is a page in the file. See [Contributing](Contributing#update-the-diagrams).

| Symbol | Meaning |
|---|---|
| `+` `#` `-` | Public, protected (used by the component's template), private |
| Solid arrow | Holds a reference |
| Filled diamond | Creates and owns |
| Dashed arrow | Calls or uses |
| Dashed line, hollow triangle | Implements |

## 1. Overview

Every production unit and its dependencies. The domain modules never point back to the components or the store.

![Class diagram 1: overview of components, store, domain modules, storage and platform](diagrams/class-1-overview.png)

## 2. Components and store

`App` creates `Wheel` and `CommandBar`. `Wheel` only takes inputs, and uses `label-fit` to size its labels. `CommandBar` talks to the store directly.

![Class diagram 2: members of App, Wheel, CommandBar, WheelStore and label-fit](diagrams/class-2-components-and-store.png)

## 3. Domain logic and saved state

`AddResult` is either labels or an error code, so callers must handle both. Details: [Domain logic](Domain-Logic) and [Storage and privacy](Storage-and-Privacy).

![Class diagram 3: options, random, wheel-geometry and persisted-state modules with their types](diagrams/class-3-domain-and-storage.png)

## 4. Platform and test doubles

Tests provide `FakePlatform` for the `PLATFORM` token. Its random values are set by the test and its timers run on demand, so a spin gives the same result every time. See [Testing](Testing).

![Class diagram 4: Platform interface, its browser factory, FakePlatform and MemoryStorage](diagrams/class-4-platform-and-test-doubles.png)
