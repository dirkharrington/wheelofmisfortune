# User guide

Open **https://dirkharrington.github.io/wheelofmisfortune/**. On your first visit the wheel holds six sample chores, so you can press **Space** and try it straight away.

## Add options

1. Press <kbd>/</kbd> or click the **Add options** bar.
2. Type one option, or several separated by commas: `pizza, tacos, sushi`. You can also paste a list with one option per line.
3. Read the line under the bar. It says what will be added, or why it can't be.
4. Press <kbd>Enter</kbd> or click **Add**.

If any part of a list is refused, nothing is added and your text stays in the bar, so you can fix it.

| Message | What it means |
|---|---|
| Type an option first. | The bar is empty, or holds only spaces and commas. |
| That option is already on the wheel. | Capitals don't count: "Dishes" and "dishes" are the same option. |
| Each option can be 40 characters at most. | Shorten that option. |
| That's too much text at once (2400 characters at most). | Add the list in smaller groups. A paste that is too long is left out whole. |
| The wheel holds 24 options at most. | Remove some options first. |
| Wait for the wheel to stop. | Options can't change during a spin. |
| A weight goes from 1 to 10. To keep the number in the name, add x1 after it. | The option ends in something like `x0` or `x11`. |

Commas always separate options, so an option can't contain one.

Undo in your browser (<kbd>Cmd</kbd> or <kbd>Ctrl</kbd> + <kbd>Z</kbd>) doesn't take back a pasted list of several lines. Press <kbd>Esc</kbd> to clear the bar instead.

### Start from a ready-made wheel

Under **Starter wheels**, click **Dinner**, **Chores** or **Yes or no**. It replaces the options on the wheel. **Undo** brings yours back, even after you try several.

### Make an option more likely

End an option with `x2` to `x10` to give it that many shares of the wheel: `dishes x2, trash` makes dishes twice as likely as trash. Its slice is twice as wide, and the list shows **×2**.

- Leave a space before the `x`. `boxx2` is just a name.
- To add something that is really called "Model x2", type `Model x2 x1`.
- A very thin slice has no label on the wheel. The list still shows it.

## Spin

Click **Spin** or press <kbd>Space</kbd>. You need at least two options that aren't paused. The wheel turns for a few seconds, then shows **Fate has chosen:** and the winner.

- **Spin length**, under the wheel, sets how long it turns: None, Short (2 seconds), Normal (about 4) or Long (8). A change during a spin counts from the next one.
- **Skip** appears while the wheel turns. It ends the spin at once on the winner that was already drawn, so it can't change the result.

If your device is set to reduce motion, the wheel doesn't animate and the result appears at once, whatever length you chose.

### Sound and confetti

Both are off until you tick them under the wheel, and the app remembers your choice.

- **Sound** ticks as the slices pass the pointer and plays three notes for the winner. **Volume** goes from 10% to 100%.
- **Confetti** falls once for each winner. It is never shown if your device is set to reduce motion.

### Presenter view

![The presenter view: a large wheel on the left, and Spin, the winner and the settings on the right](images/presenter-view.png)

Click **Presenter view** to show only the wheel and its controls, large enough to read across a room. It goes full screen where the browser allows it. iPhones don't, but the view works there too. Press <kbd>Esc</kbd> or click **Leave presenter view** to go back. Anything you were typing is still there.

If you open a shared link in this view, it is shown above the wheel and waits for your answer.

## Draw several, or make teams

Use the **Draws and teams** panel. Paused options are left out. Nothing is removed from the wheel, added to **Recent results** or saved.

- **Draw several:** choose how many and click **Draw**. No option comes out twice. **All, in order** puts everything in a random order. Weights count, so a heavier option is more likely to come out early.
- **Make teams:** choose how many teams. Their sizes differ by one at most. Weights are ignored.
- **Copy result** copies a numbered list, or one team per line.

If you change the options afterwards, the result stays and says that it is out of date. It goes away when you reload the page.

## Misfortune mode

Tick **Misfortune mode** to remove each winner from the wheel after its spin. Use it to share out a list of chores, or to pick an order. When one option is left, add more to spin again.

A [saved wheel](#save-wheels-for-later) remembers whether this was on.

## Recent results

The **Recent results** panel keeps your last 100 spins.

- **How often** counts how many times each option won, most first. Capitals don't count, and a renamed option keeps its earlier wins under its old name.
- **Newest first** lists the winners with the time, and the date for spins before today.
- Each list shows 10 at first. **Show all results** opens both in full.

All your wheels count together. Draws and teams aren't included. **Clear history** empties the panel.

## Change an option

Click **Edit** beside an option. You can then:

- **Rename it or change its weight:** type the new text, such as `dishes x3`, and press <kbd>Enter</kbd> or click **Save**. <kbd>Esc</kbd> or **Cancel** leaves it as it was. The rules are the same as for adding.
- **Pause it:** it stays in the list, marked "Paused", but leaves the wheel. **Resume** brings it back. A paused option still counts towards the 24.
- **Move it:** **Move up** and **Move down** change its place in the list and on the wheel.

Pausing and moving take effect at once; you don't need to save. If a spin or a load removes the option you are editing, your text stays so that you can copy it.

## Sort and shuffle

**Sort A to Z** ignores capitals and puts "item 2" before "item 10". **Shuffle** puts the options in a random order. The order doesn't change anyone's chances.

## Remove, clear and undo

- **×** beside an option removes it.
- **Clear all** empties the wheel.
- **Clear history** empties [Recent results](#recent-results), counts included.

Each of these can be undone, and so can sorting and shuffling. **Undo** appears above the list. It takes back only the last of these actions, and it goes away when you next change the options or reload the page. For recent results, it goes away after the next spin.

A double-click on these buttons, on **Spin** or on the **Misfortune mode** box counts as one click, so a slip can't remove two options. To remove several, pause briefly between clicks. **Move up** and **Move down** do count every click.

## Save wheels for later

Use the **Saved wheels** panel to keep up to 10 wheels and switch between them.

- **Save:** type a name under **Save this wheel as** and press <kbd>Enter</kbd>. This keeps the current options with their weights, order and pauses, and whether misfortune mode is on. The results stay out.
- **Replace:** type a name that is already saved. The button changes to **Replace**, so you know before you press it. Capitals don't count: "Dinner" and "dinner" are the same name.
- **Load:** click **Load** beside a wheel. Its options replace the ones on the wheel, and misfortune mode goes to what was saved. The message says so if that changes it, and a wheel saved with it on is marked **Misfortune mode on**. A wheel saved before the app remembered this leaves the mode alone. The **Spin** button is selected next, so <kbd>Space</kbd> spins it straight away.
- **Rename or move:** click **Edit** beside a wheel. Type a new name and press <kbd>Enter</kbd>, or use **Move up** and **Move down**.
- **Delete:** click **×** beside a wheel.
- **Undo:** takes back the last load, replace, delete or import. It lasts until your next change to the saved wheels, or until you reload the page. Undoing a load also ends when you change the options. It puts misfortune mode back too, unless you have changed it since.

A saved wheel doesn't change when you edit the options or misfortune mode removes a winner. Load it again to get the full list back.

| Message | What it means |
|---|---|
| Type a name first. | The name is empty, or has only invisible characters. |
| A name can be 40 characters at most. | Shorten the name. |
| Add an option to the wheel before saving it. | An empty wheel can't be saved. |
| You can keep 10 wheels at most. Delete one first. | The list is full. Replacing a wheel still works. |
| A wheel with that name is already saved. Nothing was changed. | Another tab saved that name. Save again to replace it. |
| That wheel is no longer saved. | Another tab deleted it. |
| Nothing was changed: this browser's storage is blocked or full. | Allow storage for the site, or free some space. |

## Move saved wheels to another browser

Use **Wheel files** in the **Saved wheels** panel.

1. Click **Export wheels**. Your browser saves every saved wheel to `wheels.json`, with weights, pauses and order. Misfortune mode isn't part of the file.
2. Take the file to the other browser or device, and click **Import from a file** there.
3. Check the preview. It lists each wheel to add or replace, with its options. Nothing has changed yet.
4. Click **Import**. **Undo** takes the whole import back.

A wheel with a new name is added at the end. One with the same name as a saved wheel replaces its options and keeps its misfortune mode. If anything in the file breaks a rule, the whole file is refused. Anyone who has the file can read it.

## Share a wheel by link

Click **Copy link to this wheel** and send the link. It holds the options on the wheel with their weights. Paused options, misfortune mode and the wheel's name are left out. **Anyone with the link or the code can read the options.**

To pass it to someone beside you, click **Show QR code** and let them scan the screen with their phone's camera. It opens the same link. The code goes away when you change the options, so it is never out of date. A big wheel doesn't fit: about 24 options of 22 plain letters is the most.

When you open a link like this, the app shows **Someone shared a wheel with you** and lists every option with its weight and chance. Your own wheel stays until you choose:

- **Use this wheel** puts it on the wheel. You can undo that.
- **Keep mine** changes nothing.

The buttons are off for the first second, so that another page can't swap the wheel just before you click. Your saved wheels aren't touched either way.

| Message | What it means |
|---|---|
| This wheel is too big for a QR code. Copy the link instead. | Use **Copy link to this wheel**, or shorten some options. |
| Damaged or cut short, so it can't be read. | Part of the link or file is missing. Ask for it again. |
| This isn't a Wheel of Misfortune wheel. | The file or link comes from something else. |
| Made by a newer version of the app. | Reload the page, then try again. |
| Too big to be a wheel. | Nobody could make a file or link this large with the app. |
| A wheel in it breaks a rule. | For example a repeated name, too many options or a hidden character. |
| The name of "…" has a hidden character, so nothing was exported. | Click **Edit** on that wheel and type its name again. |
| An option has a hidden character or nothing to see, so no link was made. | Edit that option and type it again, or remove it. |

A few rare spellings and emoji can be saved but not shared, because they contain characters that can't be seen.

## Theme and colours

![The Ocean colours in the dark theme](images/ocean-dark.png)

- **Theme**, at the top right, is **System**, **Light** or **Dark**. System follows your device and changes with it.
- **Colours**, beside it, is **Classic**, **Ocean** or **Forest**. Each works in light and dark. In Ocean and Forest, neighbouring slices are easier to tell apart if you are colour-blind.

If you install the app, its icon and title bar stay red whichever colours you choose.

If your device uses a high-contrast theme or asks for more contrast, each slice and its row in the list show the same number, so you can match them without relying on colour.

## Language

**Language**, at the top, is **System**, **English** or **Español**. System follows your browser: if it prefers Spanish to English, the app is in Spanish. If it asks for neither, the app is in English.

- A switch is instant and keeps your options, results, saved wheels and Undo. Nothing you typed is translated, and neither are the sample chores once they are on the wheel.
- Dates follow the language you see. **Sort A to Z** follows a language you choose, or your browser on System.
- Links and files work in either language.

No fluent speaker has checked the Spanish yet. If something reads wrong, please [tell us](https://github.com/dirkharrington/wheelofmisfortune/issues). This guide is in English only and quotes the English texts.

## Keyboard shortcuts

Press <kbd>?</kbd> or click the **?** button at the top to see this list in the app. It stays closed while a shared wheel is waiting for your answer.

| Key | Action |
|---|---|
| <kbd>?</kbd> | Show the shortcuts |
| <kbd>/</kbd> | Go to the option bar |
| <kbd>Enter</kbd> in the bar | Add the options |
| <kbd>Esc</kbd> in the bar | Clear the bar |
| <kbd>Enter</kbd> while editing an option | Save the change |
| <kbd>Esc</kbd> while editing an option | Cancel the change |
| <kbd>Enter</kbd> in the name field | Save or replace the wheel |
| <kbd>Esc</kbd> in the name field | Clear the name |
| <kbd>Enter</kbd> or <kbd>Esc</kbd> while renaming a saved wheel | Save or cancel |
| <kbd>Esc</kbd> in the import preview | Cancel the import |
| <kbd>Space</kbd> | Spin. Holding it down spins once |
| <kbd>Esc</kbd> in the presenter view | Leave the view |
| <kbd>Esc</kbd> in the list of shortcuts | Close it |

<kbd>Space</kbd> does its normal job while a field, button or link has focus. <kbd>/</kbd> is typed as usual in a text field, does nothing in a menu or in the presenter view, and goes to the option bar from anywhere else. Click an empty part of the page first if Space doesn't spin. While a shared wheel is waiting for your answer, Space doesn't spin either, unless the **Spin** button has focus.

## Use it offline or install it

After the first visit has finished loading, the app works with no connection. To install it, use your browser's own option, usually **Install app** or **Add to Home Screen**. Not every browser offers this.

## When a new version is ready

The app downloads a new version in the background, then says **A new version is ready**.

- **Reload now** switches to it. A reload loses Undo, anything you are typing, and any draw or teams on screen. You can't reload while the wheel is turning.
- **Later** hides the message until the next new version. You get this one on your next visit anyway.

The app never reloads by itself. The message waits while the presenter view, the list of shortcuts or a shared wheel's question is open.

Close or reload any other tab that has the app open. A tab that was open before the December 2026 update still runs the old version. Changes made there don't reach the new one, and can be deleted the next time the new version starts.

## Your data

Options, saved wheels, results, misfortune mode and settings are saved in this browser on this device. They leave it only when you export a file or copy a link, so they don't appear on your other devices by themselves. See [Storage and privacy](Storage-and-Privacy).
