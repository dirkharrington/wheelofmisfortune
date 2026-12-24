# Storage and privacy

## Privacy

- Your options and saved wheels leave your device only when you export a file or copy a link. There is no backend, account, analytics or advertising.
- A shared link, or a QR code of it, holds the options in the part after `#`. Browsers don't send that part to the server, so GitHub doesn't see it. Anyone you give the link to can read it, and so can the service you send it through. A visited link can also stay in the browser's history.
- The app only downloads its own files, from the site it is hosted on. Its [security policy](Security#content-security-policy) blocks connections to anywhere else.
- GitHub Pages hosts the files, so GitHub sees ordinary web requests such as your IP address. See [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## What is saved

There are up to four local storage entries. The reasoning is in [ADR 0006](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0006-option-model-and-storage.md).

### The current wheel: `wheelofmisfortune:v2`

```json
{
  "options": [{ "label": "pizza", "weight": 2 }, { "label": "tacos", "paused": true }],
  "eliminate": false,
  "history": [{ "label": "tacos", "atMs": 1797890298000 }]
}
```

| Field | Rule | If missing or invalid |
|---|---|---|
| `options` | Up to 24 options whose labels pass the [option rules](Domain-Logic#options). `weight` is 1 to 10; 1 is left out. `paused` is left out unless it is `true` | The six sample chores |
| `eliminate` | `true` or `false` | `false` |
| `history` | The newest 10 results, newest first; `atMs` is milliseconds since 1970, up to the last moment JavaScript can hold | Empty |

Each field is checked separately, so a damaged history doesn't lose the options. One bad entry in a list resets that whole list. The formal shape is in [storage-v2.schema.json](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/storage-v2.schema.json) and the reasoning in [ADR 0004](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0004-persistence.md).

### More results: `wheelofmisfortune:results:v1`

```json
{ "results": [{ "label": "tacos", "atMs": 1797890298000 }] }
```

The last 100 results, newest first. The example is shortened: this entry exists only while there are more than 10 results.

- The newest 10 are in `wheelofmisfortune:v2` as well, and that list wins when the two differ. This entry only adds the older ones.
- A damaged result is skipped and the others stay.
- **Clear history** removes this entry too. If results were cleared in an older version, the next start removes what is left here.
- When it isn't clear whether older results were cleared, they are dropped, so that nothing you cleared comes back.
- How often each option won is worked out from these results and never stored.

The formal shape is in [results.schema.json](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/results.schema.json) and the reasoning in [ADR 0010](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0010-results-saved-mode-and-qr-code.md).

### Saved wheels: `wheelofmisfortune:wheels:v2`

```json
{
  "wheels": [
    { "name": "Friday dinner", "options": [{ "label": "pizza", "weight": 2 }, { "label": "tacos" }], "eliminate": false }
  ]
}
```

- Up to 10 wheels. Names have 1 to 40 characters, at least one of them visible, and no two are the same ignoring case.
- `eliminate` is misfortune mode. Wheels saved before this was added don't have it, and loading one leaves the mode alone.
- Each wheel is checked separately, so a damaged one is skipped and the others stay.
- A tab still running an older version removes `eliminate` from every wheel when it changes the saved wheels.
- Before every change the app reads this entry again, so two open tabs don't overwrite each other's wheels. If it can't be read, nothing is written.

The formal shape is in [saved-wheels-v2.schema.json](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/saved-wheels-v2.schema.json) and the reasoning in [ADR 0005](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0005-saved-wheels.md).

### Settings: `wheelofmisfortune:settings:v1`

```json
{ "theme": "system", "palette": "ocean", "spinLength": "short", "sound": true, "volume": 30, "confetti": false }
```

| Field | Values | If missing or invalid |
|---|---|---|
| `theme` | `system`, `light`, `dark` | `system` |
| `palette` | `classic`, `ocean`, `forest` | `classic` |
| `spinLength` | `none`, `short`, `normal`, `long` | `normal` |
| `sound` | `true` or `false` | `false` |
| `volume` | 10 to 100 in tens; kept while sound is off | 50 |
| `confetti` | `true` or `false` | `false` |
| `language` | `system`, `en`, `es` | `system` |

A setting is stored once you change it, and each is checked separately. Draws and teams aren't stored. Settings the app doesn't know are kept, and so is a language it doesn't have, so an older version can't wipe a newer one's. The formal shape is in [settings.schema.json](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/settings.schema.json).

### Data from earlier versions

Before the December 2026 update the entries were `wheelofmisfortune:v1` (which held the theme too) and `wheelofmisfortune:wheels:v1`.

- The first start of the current version copies them to the new entries. A later start removes them, once it finds every new entry stored and usable.
- If a read or write fails, or a new entry is damaged, the old copy stays.
- It also stays while the current list may be the sample chores stored over your own. That is when the list holds a sample that wasn't in the old list, or when it has a sample and lacks something the old list had.
- For this the app knows every sample ever released, listed in [old-keys.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/storage/old-keys.ts). New samples go there one release before they are first shown, so going back a version can't delete a list. That is why the Spanish ones went live a release before the Spanish.
- Clearing the site's data removes everything.
- In rare cases something goes with the old copy that the new one lacks, such as old results after a failed read. ADR 0006, point 17, lists them all.
- An old option called "dishes x2" keeps that name. It doesn't become a weight.

## When storage doesn't work

Nothing breaks: the app works in memory and forgets changes when the page closes.

- **Storage is blocked or full:** the **Options** panel says that changes can't be saved.
- **The saved options can't be read at the start:** the panel says so, and the app doesn't write the current wheel again until you reload. Otherwise the sample chores could be saved over your own list.
- **Saved wheels** need storage, so that panel says when it can't read or save them.

## Wheel files and links

Both use one format, described in [portable-wheels.schema.json](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/portable-wheels.schema.json) and [ADR 0007](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0007-sharing-by-file-and-link.md).

| | File | Link |
|---|---|---|
| Holds | Every saved wheel: name, order, weights, pauses | The wheel on screen: labels and weights |
| Size limit | 131,072 bytes | 10,000 characters, from the `#` on |
| Leaves out | The current wheel, misfortune mode, results and settings | The name, paused options and misfortune mode |

A QR code holds the same link, up to 1,273 bytes for the whole address.

## Shared address

All GitHub Pages project sites on one account share an address, and so share local storage. Another site on `dirkharrington.github.io` could read this app's saved data. This is a recorded, [accepted risk](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/security/accepted-risks.md): every site there is the owner's own. Don't put secrets on the wheel.

## Offline copy

The service worker also stores the app's own files in the browser's cache so it can open offline. Clearing site data removes both the cache and the saved state.
