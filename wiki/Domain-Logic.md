# Domain logic

The modules of pure functions in [src/app/domain/](https://github.com/dirkharrington/wheelofmisfortune/tree/main/src/app/domain). They return error codes, never sentences: the words come from the [text catalogue](Architecture#the-parts).

## Fair spins

Decision record: [ADR 0003](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0003-fair-spins.md). Flow: [sequence 3](Sequence-Diagrams#3-spin-the-wheel).

1. **Draw the winner.** `drawWeighted` draws one number below the total weight, then walks along the running sum of the weights to the option it falls in. With weights 1, 2 and 7 there are 10 equally likely numbers, and the last option owns 7 of them. The number comes from `randomIndex(n)`, which takes a 32-bit value from `crypto.getRandomValues`. Values at or above the largest multiple of `n` below 2³² are thrown away and drawn again. The remainder after dividing by `n` is the result.
2. **Pick a landing point.** A second draw moves the pointer up to 40% of a slice either side of its centre, so spins don't all stop in the middle.
3. **Work out the turn.** `targetRotation` adds 5 full turns, then stops with the winner under the pointer.
4. **Animate.** A CSS transition turns the wheel to that angle.

**Why throw values away?** 2³² isn't a multiple of most numbers. For 6 options, 4,294,967,296 leaves a remainder of 4, so taking the remainder directly would make options 1 to 4 very slightly more likely. Rejecting the top 4 values removes that bias.

`indexAtPointer` works out which slice is under the pointer for any rotation. A unit test uses it to check that the wheel stops on the drawn winner for every wheel size from 2 to 24, with mixed weights. Another goes through every possible draw and checks that each option wins exactly its weight.

Paused options are left out before the draw. `shuffled` puts each option into a random gap among those before it, which makes every order equally likely.

**Skip** runs the same ending as the timer, at once, with the winner from step 1. It cancels the timer, so a spin can't end twice.

## Draws and teams

- `drawMany` repeats the weighted draw on the options still left, so nothing comes out twice. Drawing all of them gives an order in which heavier options tend to come early.
- `splitTeams` shuffles the options and deals them round the teams like cards. Sizes differ by one at most, and nobody is more likely than anyone else to land in a larger team.

## Sound

[sound.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/sound.ts) works out every tick before the wheel moves. For each border that will pass the pointer, it solves the wheel's easing curve for the moment that happens. A policy test fails if that curve and the one in `styles.css` differ. The browser plays the tones from synthesised oscillators, so there are no sound files.

- Tones never overlap, so they can't add up and distort. A skip or a new spin cuts off what is left.
- If the browser's sound starts late, ticks that have already gone past are left out, not played in a burst. A short sound such as the three notes is played whole, up to 2 seconds late.

## Options

`normalizeLabel` cleans each label before anything else:

1. Turn control characters into spaces.
2. Remove invisible text-direction characters, which could make a label display differently from what it says.
3. Reduce runs of spaces to one, and trim the ends.
4. Put the text in Unicode NFC form, so accented letters compare the same however they were typed. This goes last, because removing a character can bring a letter and its accent together.

`parseOptions` then checks, in this order:

| Check | Error code |
|---|---|
| Whole input is 2,400 UTF-16 code units or fewer | `input-too-long` |
| At least one part is not blank | `empty` |
| A weight, if typed, is 1 to 10 | `weight-range` |
| Each label has a visible character | `empty` |
| Each label is 40 code points or fewer | `label-too-long` |
| No duplicates, ignoring case | `duplicate` |
| 24 options or fewer in total | `too-many` |

Commas and line breaks both separate options. It adds all the options or none. The store adds one more error, `spinning`. Length is counted in code points, so most emoji count as one character; some combined emoji count as several.

A weight is a space, then `x` or `×`, then digits, at the very end. Only typed text is read this way: a stored label that ends in `x2` stays a label. `formatOption` does the reverse, and adds `x1` where a label would otherwise read as a weight.

`parseEdit` checks an edited option the same way, with a limit of 400 code units. It adds two errors: `several`, for text with a comma, and `missing`, for an option that is no longer in the list.

## Saved wheel names

`checkSave` cleans a name the same way, then checks in this order:

| Check | Error code |
|---|---|
| At least one visible character | `empty-name` |
| 40 code points or fewer | `name-too-long` |
| The wheel has an option | `no-options` |
| Fewer than 10 wheels, unless the name replaces one | `full` |

Input over 400 UTF-16 code units is `name-too-long` before any cleaning. Unlike options, names can contain commas.

## Files and links

[portable.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/portable.ts) is the only reader and writer of the shared format ([ADR 0007](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0007-sharing-by-file-and-link.md)). A link is the same JSON as a file, in base64url after `#wheel=`.

Readers check in a fixed order: size, decoding, `JSON.parse`, the format and version, then every wheel. The first problem refuses everything, with one of these codes: `too-large`, `damaged`, `not-a-wheel`, `newer-version` or `broken-rule`.

`isShareableLabel` and `isShareableName` are stricter than the rules for typing. They refuse hidden characters, except inside an emoji that Unicode lists and the joiners that some scripts spell with, such as Arabic, Bengali and Sinhala. The writers check first, so whatever the app exports it can import.

`planImport` works out which wheels an import adds, replaces or leaves as they are. The preview shows that plan. The store then plans again on what is stored at that moment, and refuses if a wheel would be replaced that the preview didn't show.

## QR codes

[qr.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/qr.ts) turns the address into a QR code, with no library. It uses UTF-8 bytes, the lowest error correction level (L) and the smallest version that fits, up to version 25. That gives a limit of 1,273 bytes; `encodeQr` returns `null` above it. Larger versions would make the squares too small to scan on a phone screen.

The code is black on white in every theme, because many scanners can't read light on dark. Each square is a whole number of pixels, at least 2. The encoder is in the main bundle: loading it on demand would need an inline script, which the [security policy](Security#content-security-policy) blocks.

## Counting results

`countResults` in [results.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/results.ts) matches names as options are matched, ignoring case, and shows each as last spelled. The highest count comes first, and equal counts go by the newest win.

## Choosing the language

`chooseLanguage` in [language.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/domain/language.ts) goes by the setting. On `system` it takes the first of the browser's languages that the app has, by its main part, so `es-MX` matches `es`. If none matches, it is English.

| What | Goes by |
|---|---|
| Dates (`dateLocale`) | The browser's own form of the language shown, such as `es-MX` or `en-GB`, or else plain `es` or `en` |
| Sort A to Z (`sortLocale`) | The same with a language chosen; the browser's default on `system` |
| Whether two names match, and `x2` | Neither: the same in every language |

## Wheel geometry

- Angles are in degrees, clockwise from 12 o'clock. The SVG drawing area runs from -100 to 100 and the wheel's radius is 96.
- `buildSlices` makes one slice per option that isn't paused, as wide as its share of the total weight. It uses the same running sum as the draw. A single option is drawn as a full circle, with its label below the hub. The wheel component turns that label back by the wheel's own rotation, so it stays level even when misfortune mode has left it on a wheel that has turned.
- With two or more options, labels run along the slice and are turned so they never read upside down. On the wheel they are cut to 16 characters; the option list shows them in full.
- `labelFontSize` sets the largest label size for the slice's angle. Under 10 degrees there is no label. Then [label-fit.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/wheel/label-fit.ts), a helper beside the wheel component, shrinks long labels so they stay between the hub and the rim. Labels on one wheel can therefore differ in size.
- That helper estimates each label's width by adding up its characters. The widths come from a table measured in Chrome on macOS, with some room to spare because every device has its own system font. Accents count as nothing, but vowel signs that sit beside their letter, as in Hindi or Tamil, do count.
- The estimate leans towards too wide, so some labels are smaller than they could be. A label can still pass the rim in rare cases: on a device with an unusually wide font, or with some repeated letter and vowel sign pairs in Telugu, Kannada and Malayalam.
- To change the table, edit `WIDTHS` in that file. The first matching row wins, so specific rows go above general ones. The e2e layout test measures the drawn labels.
- Eight slice colours repeat. If the last slice would match the first, it takes the second colour instead, because those two slices touch.
