# Design and accessibility

## Layout

Desktop (1024 px and wider) is the main layout, with the wheel beside the panels. On a short window the wheel shrinks, so that the result stays in sight. On phones the wheel sits above them, and the menus at the top take two rows. The presenter view hides the panels and shows the wheel and result large. It works down to 360 px without sideways scrolling, and every control is at least 44 px.

## Theme tokens

All colours, spacing and type are CSS custom properties in [src/styles.css](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/styles.css). `data-theme` on the app element switches between light and dark, and `data-palette` between Classic, Ocean and Forest. The table shows Classic.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--wom-bg` | `#f6f3ee` | `#15120f` | Page background |
| `--wom-surface` | `#ffffff` | `#221d18` | Panels |
| `--wom-text` | `#1f1b16` | `#f3ede4` | Text |
| `--wom-text-muted` | `#5c554c` | `#b8ad9f` | Secondary text |
| `--wom-accent` | `#9b2226` | `#f08a7e` | Main button and highlights |
| `--wom-focus` | `#1d4e89` | `#8fb8ff` | Focus outline |

The eight slice colours, `--wom-slice-0` to `--wom-slice-7`, are the same in light and dark and carry white labels. Ocean and Forest have their own, picked so that neighbouring slices can be told apart with the common kinds of colour blindness. In Classic, some of those pairs look alike; the white lines and labels separate them.

## Accessibility

- **Keyboard:** every action works without a mouse. See [shortcuts](User-Guide#keyboard-shortcuts).
- **Screen readers:** the wheel is announced as an image that lists its options and their weights. Results and option-bar messages are read out when they change.
- **Language:** the page says which language it is in, so a screen reader can pick the right voice. After a switch, a message on the screen may be read again in the new language.
- **Motion:** with reduced motion set, the wheel doesn't animate and there is no confetti.
- **Sound:** off until turned on. It never says anything that isn't also on the screen.
- **Colour:** slice labels meet WCAG AA contrast in every theme, and every option is also listed as text.
- **High contrast:** with forced colours, or when more contrast is asked for, slices keep their borders and each slice and its row carry the same number. This is tested by simulation, not on a real Windows high-contrast theme.
- **Focus:** when a button you pressed disappears, focus moves to Undo or back to the row, never to the page, where <kbd>Space</kbd> would spin. During a spin it waits beside **Skip**, not on it, so that a second press doesn't skip.
- **Questions:** when an import preview or a shared wheel appears, focus moves to its heading. Neither the shortcuts help nor the update prompt ever covers a shared wheel's question.
- **Checks:** axe runs on the main page states, among them an open edit with an error, a paused option, Undo showing, an empty wheel, an import preview and a shared wheel's offer. Lint rules cover the templates.
