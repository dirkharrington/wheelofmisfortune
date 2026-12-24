# FAQ and troubleshooting

## Questions

**Is it really fair?** Yes. Every option has the same chance on every spin, unless you give it a [weight](User-Guide#make-an-option-more-likely). Then its chance matches the size of its slice. The winner is drawn with the browser's cryptographic random generator before the wheel starts to move. See [Domain logic](Domain-Logic#fair-spins).

**The same option won twice. Is that a bug?** No. Spins don't remember earlier results, so repeats are normal. With 6 equal options, the last winner has a 1 in 6 chance of winning again. Turn on misfortune mode if you don't want repeats.

**Can I make one option more likely?** Yes. End it with `x2` to `x10`. See [Make an option more likely](User-Guide#make-an-option-more-likely).

**Can I save several wheels?** Yes, up to 10. See [Save wheels for later](User-Guide#save-wheels-for-later).

**Can I share a wheel?** Yes. Copy a link to the wheel on screen, show it as a QR code to scan, or export your saved wheels to a file. See [Share a wheel by link](User-Guide#share-a-wheel-by-link).

**Can I see who wins most often?** Yes. **Recent results** counts the last 100 spins. See [Recent results](User-Guide#recent-results).

**Does Skip change who wins?** No. The winner is drawn before the wheel moves. Skip only ends the animation.

**Can I draw more than one winner?** Yes, or put everyone in order, or make teams. See [Draw several, or make teams](User-Guide#draw-several-or-make-teams).

**Is it safe to open a shared link?** Nothing changes until you click **Use this wheel**, and you see every option and its chance first. A link can only hold a list of options.

**Can I use it in Spanish?** Yes. It follows your browser, or your choice in the **Language** menu at the top. See [Language](User-Guide#language).

**Is it connected to a TV show?** No. The name is a parody, and the app uses no show's look, wording or marks.

## Problems

| Problem | Cause | Fix |
|---|---|---|
| **Spin** is greyed out | Fewer than two options that aren't paused, or the wheel is spinning | Add or resume options, or wait |
| I clicked × quickly and only one option went | Fast clicks in one spot count as one | Pause briefly between clicks |
| Space doesn't spin | A field, button or link has focus | Click an empty part of the page, then press Space |
| My options are gone after closing the browser | Private window, cleared site data, or storage blocked for the site | Use a normal window and allow site storage |
| My options are different on another device | Each browser keeps its own copy | [Copy a link](User-Guide#share-a-wheel-by-link) or [move your saved wheels in a file](User-Guide#move-saved-wheels-to-another-browser) |
| The wheel shows the sample chores again | There was no saved list, or it was damaged | Add your options again, or load a saved wheel |
| "Your saved options can't be read, so changes here aren't kept." | The browser couldn't read its storage when the app started | Reload the page. Your list is still there: the app doesn't write over it until then |
| "Changes can't be saved: this browser's storage is blocked or full." | A private window, blocked storage or no space left | Allow site storage or free some space |
| "The wheel is switched off inside another site's frame." | Another site shows the app inside its own page | Click the link to open the app in its own tab |
| Misfortune mode changed when I loaded a wheel | The wheel was saved with the other setting | Click **Undo**, or change the mode and save the wheel again |
| A phone won't scan the QR code | The page is zoomed out, or the screen is dim | Set the zoom to 100% and turn up the brightness, or copy the link |
| A link or file is refused | It is damaged, or breaks a rule | See the [messages](User-Guide#share-a-wheel-by-link) |
| A change I made is missing in the updated app | It was made in a tab still running the old version | Close or reload every other tab, then make the change again |
| "Saved wheels can't be read" | The browser blocks storage for the site | Allow site storage, then reload |
| The wheel doesn't animate | **Spin length** is None, or your device asks for reduced motion | Choose another length, or change the setting on your device |
| There is no sound | **Sound** is off, the tab or device is muted, or the browser blocks sound for the site | Tick **Sound** under the wheel and check the volume there and on your device |
| The first ticks are missing | Some browsers, Safari among them, need a moment to start their sound | Nothing: the next spin has them all |
| There is no confetti | **Confetti** is off, or your device asks for reduced motion | Tick **Confetti**, or change the setting on your device |
| The presenter view isn't full screen | The browser doesn't offer it, as on iPhones, or refused | The view works without it |
| The app is in the wrong language | On **System** it follows your browser's language list | Choose English or Español in the **Language** (or **Idioma**) menu at the top |
| I still see the old version after an update | The new version downloads in the background | Click **Reload now** when the app offers it, or close every tab of the app and open it again |
| The slices have numbers | Your device uses a high-contrast theme or asks for more contrast | Nothing: each number matches a row in the list. Change the setting on your device to hide them |
| The **?** button doesn't work | A shared wheel is waiting for your answer | Choose **Use this wheel** or **Keep mine** first |
| It doesn't open offline | The first visit hadn't finished downloading | Open it online, wait about 30 seconds, then try again |
| "Wheel of Misfortune needs JavaScript." | JavaScript is off | Turn it on for this site |

To start fresh, clear the site data for `dirkharrington.github.io` in your browser. This also clears saved data for the other sites on that address.

Something else wrong? [Open an issue](https://github.com/dirkharrington/wheelofmisfortune/issues) with your browser, what you did and what happened.
