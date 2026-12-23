# ADR 0007: Sharing by file and link

- Status: **Accepted** (2026-12-22, by the user)
- Date: 2026-12-22
- Builds on: ADR 0006 (option model). Replaces the last line of ADR 0004 ("never leave the device")
- ADR 0010 adds the QR code, with a limit of 1,273 characters instead of the 2,900 in the last consequence

## Context

Saved wheels live in one browser profile, with no way to back them up or pass one on. Group 4 adds a file and a link. Both
bring in text written by someone else, and both let text leave the device for the first time.

## Decision

### One format

1. JSON in the shape of `contracts/portable-wheels.schema.json`: a `format` name, a `version` and a list of wheels.
   `src/app/domain/portable.ts` is the only code that reads or writes it, for files and links alike.

| | File | Link |
|---|---|---|
| Carries | Every saved wheel: name, order, weights, paused options | The wheel on screen: labels and weights. No name and no paused options, because the sender can't see on the wheel that they would go along |
| Wheels | 1 to 10, each with a name | Exactly 1. A name is ignored |
| Limit | 131,072 bytes, from `File.size` | 10,000 characters, the whole `#` part |
| Largest valid one | About 70,000 bytes | About 8,600 characters. Six short options take about 300 |
| Encoding | UTF-8 text, `wheels.json` | `#wheel=` and the same JSON as base64url |

2. Neither carries misfortune mode, results or settings.

### Reading

3. The order is fixed: size, then decoding (strict UTF-8, so damaged text is refused instead of altered), then
   `JSON.parse`, then the rules. Nothing over the limit is decoded or parsed.
4. All or nothing. One broken rule refuses the whole file or link, and nothing changes. Storage skips a bad wheel because
   nobody is there to ask; here the person can be told.
5. The rules are those of typed options: normalised labels of 1 to 40 code points without commas, weights 1 to 10, no
   duplicates by label, at most 24 options. Names follow ADR 0005, and no two are equal without case. Labels also need a
   visible character, and hide none: zero-width spaces, word joiners and stray marks are refused. Those that ordinary text
   needs are fine: an emoji exactly as Unicode lists it (a red heart, a keycap, a flag, a family), and joiners where spelling
   uses them, in Arabic, Syriac, N'Ko, Mandaic and the scripts of India and Sri Lanka. `options.ts` has the exact rule. Known limits: text
   with Mongolian or Han variant selectors, a text-style selector on a symbol, Khmer zero-width spaces and emoji newer than the
   browser can be typed and saved but not shared. So can a non-joiner at the
   end of a word after a virama, and an emoji sequence without its selector. Some joiners that can't be seen are accepted, because the
   rule goes by script and not by letter: a non-joiner after an Arabic letter that never joins, or between a Latin letter or
   digit and an Arabic one; a joiner between Arabic letters that join anyway; and either one between letters of the Indian
   scripts without a virama. Names in a file hide nothing either, or one could pass for a wheel the person already has. A link with a paused option breaks
   the rules too: the offer promises to show the real odds. Stored labels don't get the two visibility checks, because they
   would reset an existing list. So export and Copy link check first: if a label or a name would be refused on the way back in, they
   refuse, name the wheel, and ask for it to be edited. Copy link also needs an option that isn't
   paused. Whatever the app exports, it can import.
6. Unknown fields are ignored and never copied. An unknown higher `version` is refused with "made by a newer version of
   the app". So a later change that affects the odds or the meaning must raise `version`; one that doesn't may add a field.

### Importing a file

7. Import merges. A new name is added at the end. The same name with different content replaces the wheel in place. An
   identical wheel is left alone. If the result is over 10 wheels, it is refused before anything is asked.
8. A preview names the wheels it adds and the ones it replaces, and lists each one's options with their weights, then the
   person chooses Import or Cancel. The store reads storage again on Import, and refuses if that would replace a wheel that
   isn't exactly as the preview saw it.
9. The whole import is one step in the saved-wheels undo, allowed only while the stored list is still what it wrote.

### Opening a link

10. A link is read on start and when only the `#` part changes in an open tab. The wheel is shown in the page as plain
    text, with every label and weight, and two buttons: **Use this wheel** and **Keep mine**. Nothing changes until then.
    Focus goes to the heading, never to a button, and Space doesn't spin while the question is open.
11. **Use this wheel** replaces the current options, with Undo. It never touches saved wheels.
12. The `#` part is removed after either choice, and at once when the link is refused. A reload before choosing asks again.
    Other `#` parts are ignored and left alone, whatever their length: the prefix is checked first, then the length, and
    only then is anything decoded. In a frame, links aren't read at all (ADR 0008).
    Both buttons are off for an offer's first second, and focus goes to the heading: a page that opened the app can change its
    `#` part, or load it again with another one, just before a click. After a load the app can't tell that it was a swap.
13. Copying a link writes to the clipboard only on a click. If the browser refuses, the link appears in a read-only field to
    copy by hand. The app never reads the clipboard: pasting a list is the person's own paste event.

### What we promise about privacy

The last line of ADR 0004 becomes:

> Data class: public. The app sends nothing anywhere. What people type stays in this browser until they share it: a saved
> file, a copied link or a copied result is a copy that anyone who gets it can read.

The footer becomes "Works offline. Nothing leaves this device unless you share it." The README's "Private by design" line
changes the same way. The wording ships in 4.4, the first pull request that lets anything out.

A link's `#` part isn't sent to our host or in a referrer. The labels are still readable by whoever has the link, by the
chat or mail service it goes through, and in the browser history of people who open it. The share panel says: "Anyone with
the link can read the options."

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| Link encoding | base64url of the JSON | Percent-encoded text: readable, but over twice as long outside plain ASCII, and chat apps rewrite it. Compression: asynchronous, and a small link could unpack to a huge one. A shorter format of its own: a second parser for untrusted input |
| Place in the link | After `#` | A `?` query: it reaches the host's logs |
| Import | Merge, with a preview | Replace the whole list: loses wheels the file doesn't have. Rename clashes: importing twice doubles the list |
| Opening a link | Ask, in the page | Load at once with Undo: a link from a stranger would change the wheel. A browser `confirm()`: it can't show 24 labels well |
| Clearing `#` | After the choice | On reading: a reload before choosing would lose the wheel |

## Threat model

Assets: the person's wheels, the fairness people see, and what they typed. Trust boundaries: a file, the address, the
clipboard (write only), and `localStorage` (ADR 0005). ASVS 4.0.3 Level 1.

| Risk | Mitigation | Owner | ASVS |
|---|---|---|---|
| Script or markup in a label or name | Interpolation only. CSP, Trusted Types and the policy test back it up | frontend | 5.3.3 |
| Huge or deeply nested input freezes the page | Size limits before decoding; every parse error is caught | frontend | 12.1.1, 5.5.4 |
| Wrong shape, extra fields, `__proto__` | One validator that copies known fields by name | frontend | 5.1.3, 5.1.4, 5.5.3 |
| Misleading text: direction marks, invisible labels, look-alikes | Labels and names must already be normalised, have a visible character and hide no others. Look-alike letters can't be ruled out; the preview shows every label | frontend | 5.1.3 |
| A stacked wheel: weights that favour one option | The preview shows every weight, and so do the wheel and the list | frontend | - |
| A page that opened the app swaps the link just before the click | The buttons are off for the first second of every offer; Undo afterwards | frontend | 5.1.3 |
| A link that changes the wheel on its own | Nothing changes without a click; Undo afterwards | frontend | - |
| A link that makes our site show offensive text | Accepted: text only, no links or images, shown under a heading that says someone else made it | architect | - |
| Private words sent by mistake | Paused options and the wheel's name stay out of links; the panel says who can read it | frontend | 8.3.1 |
| Another site frames the app and tricks a click | ADR 0008 | owner | 14.4.7 |

## Consequences

- Files and links made now must stay readable: later versions keep a reader for version 1.
- Some chat apps cut very long links. A cut link is refused as damaged, and a file is the way round it.
- A QR code (Later) holds about 2,900 characters, so most wheels fit, but the largest won't.
