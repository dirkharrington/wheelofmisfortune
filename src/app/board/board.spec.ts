import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { appConfig } from '../app.config';
import { writeLink } from '../domain/portable';
import { resultTones } from '../domain/sound';
import { PLATFORM } from '../platform/platform';
import { readState } from '../storage/persisted-state';
import { readSettings } from '../storage/settings-storage';
import { fakeDialogs } from '../testing/dialog';
import { FakePlatform, type MemoryStorage } from '../testing/fake-platform';
import { labelsOf, opts } from '../testing/options';
import { required, textOf } from '../testing/dom';
import { WheelStore } from '../wheel/wheel.store';
import { Board } from './board';
import { EN } from '../i18n/en';

describe('Board', () => {
  let platform: FakePlatform;

  async function setup() {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, { provide: PLATFORM, useValue: platform }],
    });
    const fixture = TestBed.createComponent(Board);
    const host = fixture.nativeElement as HTMLElement;
    // Focus only moves in a document.
    document.body.append(host);
    await fixture.whenStable();
    const find = (selector: string) =>
      required(host.querySelector<HTMLElement>(selector), selector);
    const spin = find('.spin-button') as HTMLButtonElement;
    const skip = find('.skip-button') as HTMLButtonElement;
    const extra = find('.spin-extra');
    const hint = find('.spin-hint');
    const length = find('.spin-length select') as HTMLSelectElement;
    const store = TestBed.inject(WheelStore);

    /** A click with a mouse has detail 1, a second one 2, and a key press 0. */
    async function click(target: HTMLElement, detail = 1) {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
      await fixture.whenStable();
    }

    async function choose(value: string) {
      length.value = value;
      length.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    }

    async function finish() {
      platform.flushTimers();
      await fixture.whenStable();
    }

    return {
      fixture,
      host,
      find,
      spin,
      skip,
      extra,
      hint,
      length,
      store,
      click,
      choose,
      finish,
    };
  }

  beforeEach(() => {
    platform = new FakePlatform();
    document.body.replaceChildren();
    fakeDialogs();
  });

  describe('shortcuts help', () => {
    async function app() {
      const all = await setup();
      const button = all.find('.help-button') as HTMLButtonElement;
      const dialog = all.find('dialog') as HTMLDialogElement;
      const close = all.find('.help-close') as HTMLButtonElement;
      const press = async (
        key: string,
        target: EventTarget = document.activeElement ?? document.body,
        more: KeyboardEventInit = {},
      ) => {
        const event = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
          ...more,
        });
        target.dispatchEvent(event);
        await all.fixture.whenStable();
        return event.defaultPrevented;
      };
      return { ...all, button, dialog, close, press };
    }

    it('opens on "?" and lists every shortcut', async () => {
      const { dialog, close, press } = await app();
      expect(dialog.open).toBe(false);
      expect(await press('?')).toBe(true);
      expect(dialog.open).toBe(true);
      expect(document.activeElement).toBe(close);
      expect([...dialog.querySelectorAll('tbody tr')].map((row) => textOf(row))).toEqual(
        Object.values(EN.help.shortcuts).map(({ key, where, action }) => `${key}${where}${action}`),
      );
    });

    // As on a Spanish keyboard, where both signs need Shift.
    it('knows "/" and "?" by the sign, whatever keys make it', async () => {
      const { find, dialog, press } = await app();
      expect(await press('/', document.body, { code: 'Digit7', shiftKey: true })).toBe(true);
      expect(document.activeElement).toBe(find('#wom-option-input'));
      expect(await press('?', document.body, { code: 'Minus', shiftKey: true })).toBe(true);
      expect(dialog.open).toBe(true);
    });

    it('opens by its button and gives focus back to it, however focus got there', async () => {
      const { button, dialog, close, click } = await app();
      await click(button);
      expect(dialog.open).toBe(true);
      await click(close);
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(button);
      await click(button, 2);
      expect(dialog.open).toBe(false);
    });

    it('gives focus back to where it was', async () => {
      const { find, press } = await app();
      const present = find('.present-button');
      present.focus();
      await press('?');
      await press('Escape');
      expect(document.activeElement).toBe(present);
    });

    it('leaves nothing hidden with the focus when nothing had it, so Space spins', async () => {
      const { press, store } = await app();
      await press('?');
      await press('Escape');
      expect(document.activeElement).toBe(document.body);
      await press(' ', document.activeElement as HTMLElement);
      expect(store.spinning()).toBe(true);
    });

    it('goes to its button when what had focus is gone', async () => {
      const { find, button, press, store, fixture } = await app();
      const remove = find('.icon-button');
      remove.focus();
      await press('?');
      store.clear();
      await fixture.whenStable();
      await press('Escape');
      expect(document.activeElement).toBe(button);
    });

    it('leaves "?" typed in a field as text, and ignores it with a modifier or held', async () => {
      const { find, dialog, press } = await app();
      for (const selector of ['#wom-option-input', '.theme-picker select']) {
        expect(await press('?', find(selector))).toBe(false);
      }
      for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
        await press('?', document.body, { [modifier]: true });
      }
      await press('?', document.body, { repeat: true });
      expect(dialog.open).toBe(false);
    });

    it('lets nothing behind it react to Space or "/", and keeps Tab in it', async () => {
      const { close, store, find, press } = await app();
      await press('?');
      expect(await press(' ', document.body)).toBe(true);
      expect(await press(' ', close)).toBe(false);
      expect(await press('/', document.body)).toBe(false);
      expect(await press('?', document.body)).toBe(false);
      expect(store.spinning()).toBe(false);
      expect(document.activeElement).not.toBe(find('#wom-option-input'));
      (document.activeElement as HTMLElement).blur();
      expect(await press('Tab', close)).toBe(true);
      expect(document.activeElement).toBe(close);
      expect(await press('a', close)).toBe(false);
    });

    it('returns to Spin when the spin it was opened in is over', async () => {
      const { spin, click, press, finish } = await app();
      await click(spin);
      await press('?');
      await finish();
      await press('Escape');
      expect(document.activeElement).toBe(spin);
    });

    it('follows the browser when it closes it by itself, and not a late word of it', async () => {
      const { dialog, button, press, click, fixture } = await app();
      await click(button);
      dialog.close();
      await fixture.whenStable();
      expect(document.activeElement).toBe(button);
      await press('?');
      dialog.dispatchEvent(new Event('close'));
      expect(await press('/', document.body)).toBe(false);
      expect(dialog.open).toBe(true);
    });

    it("stays closed while a link's question is open, and gives way to one that arrives", async () => {
      const { dialog, button, press, fixture, find } = await app();
      await press('?');
      const link = writeLink(opts('x', 'y'));
      platform.changeFragment(link.ok ? link.fragment : '');
      await fixture.whenStable();
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(find('#wom-offer-title'));
      expect(button.disabled).toBe(true);
      await press('?', document.body);
      expect(dialog.open).toBe(false);
    });

    it('closes on Esc in the presenter view and leaves the view alone', async () => {
      const { find, click, press, dialog } = await app();
      const present = find('.present-button');
      await click(present);
      await press('?');
      expect(dialog.open).toBe(true);
      await press('Escape');
      expect(dialog.open).toBe(false);
      expect(find('.side').hidden).toBe(true);
    });

    it('takes the exit when the browser leaves full screen with it open, and keeps the view', async () => {
      const { find, click, press, dialog, fixture, spin } = await app();
      await click(find('.present-button'));
      spin.focus();
      await press('?');
      platform.browserLeavesFullScreen();
      await fixture.whenStable();
      expect(dialog.open).toBe(false);
      expect(find('.side').hidden).toBe(true);
      expect(document.activeElement).toBe(spin);
      await press('Escape');
      expect(find('.side').hidden).toBe(false);
    });

    it('goes to the presenter button when what had focus in the view is gone', async () => {
      const { find, click, press, spin, store, fixture } = await app();
      const present = find('.present-button');
      await click(present);
      spin.focus();
      await press('?');
      store.clear();
      await fixture.whenStable();
      await press('Escape');
      expect(document.activeElement).toBe(present);
    });
  });

  describe('update prompt', () => {
    it("never covers a link's question, and starts its pause again after it", async () => {
      const { card, reload, later, click, finish, find, fixture } = await updated();
      await finish();
      expect(reload().disabled).toBe(false);
      const link = writeLink(opts('x', 'y'));
      platform.changeFragment(link.ok ? link.fragment : '');
      await fixture.whenStable();
      expect(card()).toBeNull();
      expect(document.activeElement).toBe(find('#wom-offer-title'));
      // The question's own pause, which runs from when it was asked.
      await finish();
      await click(find('.link-offer .button-ghost, .link-offer .button-secondary'));
      expect(card()).not.toBeNull();
      expect(later().disabled).toBe(true);
    });

    it('waits while the shortcuts help is open', async () => {
      const { card, reload, finish, click, find } = await updated();
      await finish();
      await click(find('.help-button'));
      expect(card()).toBeNull();
      await click(find('.help-close'));
      expect(card()).not.toBeNull();
      expect(reload().disabled).toBe(true);
    });

    async function updated() {
      const app = await setup();
      platform.updateReady();
      await app.fixture.whenStable();
      const card = () => app.host.querySelector('.update-card');
      const reload = () => app.find('.update-reload') as HTMLButtonElement;
      const later = () => app.find('.update-later') as HTMLButtonElement;
      const news = () => textOf(app.find('.update-news'));
      return { ...app, card, reload, later, news };
    }

    it('shows when a version is ready, reads itself out, and takes no focus', async () => {
      const { card, news, reload, later, finish, find } = await updated();
      expect(textOf(required(card()))).toContain('Reloading loses Undo');
      expect(news()).toContain('A new version of Wheel of Misfortune is ready. Reloading loses');
      expect(document.activeElement).toBe(document.body);
      expect([reload().disabled, later().disabled]).toEqual([true, true]);
      await finish();
      expect([reload().disabled, later().disabled]).toEqual([false, false]);
      expect(platform.reloads).toBe(0);
      expect(find('.update-news').closest('[hidden]')).toBeNull();
    });

    it('reloads on a click and on nothing else, and says when that fails', async () => {
      const { click, reload, finish, find } = await updated();
      await finish();
      await click(reload(), 2);
      expect(platform.reloads).toBe(0);
      await click(reload());
      expect(platform.reloads).toBe(1);
      expect(textOf(find('.update-failed'))).toBe('');
      platform.reloadFails = true;
      await click(reload());
      expect(textOf(find('.update-failed'))).toBe(
        "This browser didn't reload. Reload the page yourself.",
      );
    });

    it('never reloads during a spin', async () => {
      const { click, reload, finish, spin, card } = await updated();
      await finish();
      await click(spin);
      expect(reload().disabled).toBe(true);
      expect(textOf(required(card()))).toContain('once the wheel has stopped');
      // Even if something gets a click to it.
      reload().disabled = false;
      await click(reload());
      expect(platform.reloads).toBe(0);
      await finish();
      expect(reload().disabled).toBe(false);
    });

    it('hides on Later until the next version, and moves focus on to Spin', async () => {
      const { click, later, card, news, finish, fixture, spin } = await updated();
      await finish();
      await click(later(), 2);
      expect(card()).not.toBeNull();
      later().focus();
      await click(later());
      expect(card()).toBeNull();
      expect(news()).toBe('');
      expect(document.activeElement).toBe(spin);
      expect(platform.reloads).toBe(0);
      platform.updateReady();
      await fixture.whenStable();
      expect(card()).not.toBeNull();
    });

    it('leaves focus where it is when Later is clicked without taking it, and uses the bar otherwise', async () => {
      const { click, later, finish, find, store, fixture } = await updated();
      await finish();
      const bar = find('#wom-option-input');
      bar.focus();
      await click(later());
      expect(document.activeElement).toBe(bar);
      platform.updateReady();
      await fixture.whenStable();
      await finish();
      store.clear();
      bar.blur();
      await click(later());
      expect(document.activeElement).toBe(bar);
    });

    it('waits while the presenter view is on, and is read out once', async () => {
      const { find, click, news, card, fixture, finish } = await setup().then(async (app) => {
        await app.click(app.find('.present-button'));
        platform.updateReady();
        await app.fixture.whenStable();
        return {
          ...app,
          card: () => app.host.querySelector('.update-card'),
          news: () => textOf(app.find('.update-news')),
        };
      });
      expect(card()).toBeNull();
      expect(news()).toBe('');
      await click(find('.present-button'));
      await fixture.whenStable();
      expect(card()).not.toBeNull();
      const said = news();
      expect(said).not.toBe('');
      await click(find('.present-button'));
      expect(card()).toBeNull();
      expect(news()).toBe(said);
      await click(find('.present-button'));
      expect(card()).not.toBeNull();
      expect(news()).toBe(said);
      await finish();
    });

    it('says when a reload would lose everything', async () => {
      (platform.storage as MemoryStorage).failWrites = true;
      const { card, store, fixture } = await updated();
      store.add('curry');
      await fixture.whenStable();
      expect(textOf(required(card()))).toContain("Your changes aren't being saved");
    });

    it('stops listening with the board', async () => {
      const { fixture } = await updated();
      expect(platform.updateListenerCount).toBe(1);
      fixture.destroy();
      expect(platform.updateListenerCount).toBe(0);
    });
  });

  it("numbers each row as its slice is numbered, leaving out what isn't on the wheel", async () => {
    const { host, store, fixture } = await setup();
    store.setPaused(required(store.options()[1] ?? null).label, true);
    await fixture.whenStable();
    const rows = [...host.querySelectorAll('.option-list .swatch')].map((swatch) =>
      swatch.getAttribute('data-number'),
    );
    expect(rows).toEqual(['1', null, '2', '3', '4', '5']);
    const slices = [...host.querySelectorAll('.slice-number')].map(textOf);
    expect(slices).toEqual(['1.', '2.', '3.', '4.', '5.']);
  });

  describe('language', () => {
    async function app() {
      const all = await setup();
      const menu = all.find('.language-picker select') as HTMLSelectElement;
      const pick = async (value: string) => {
        menu.value = value;
        menu.dispatchEvent(new Event('change'));
        await all.fixture.whenStable();
      };
      return { ...all, menu, pick };
    }

    it('offers each language by its own name, saves the choice and keeps focus', async () => {
      const { menu, pick, find } = await app();
      const offered = () => [...menu.options].map((option) => [textOf(option), option.lang]);
      expect(offered()).toEqual([
        ['System', ''],
        ['English', 'en'],
        ['Espa\u00f1ol', 'es'],
      ]);
      expect(menu.value).toBe('system');
      menu.focus();
      await pick('es');
      expect(readSettings(platform.storage).language).toBe('es');
      expect(textOf(find('.language-picker span'))).toBe('Idioma');
      expect(offered()[0]).toEqual(['Sistema', '']);
      expect(document.activeElement).toBe(menu);
      expect(menu.value).toBe('es');
      // One that isn't offered.
      menu.selectedIndex = -1;
      menu.dispatchEvent(new Event('change'));
      expect(readSettings(platform.storage).language).toBe('es');
    });

    it('changes the messages on the screen, and nothing the person made', async () => {
      const { host, store, pick, click, find, spin, finish } = await app();
      const name = find('#wom-wheel-name-input') as HTMLInputElement;
      name.value = 'Viernes';
      name.dispatchEvent(new Event('input'));
      await click(find('.saved-submit'));
      await click(spin);
      await finish();
      await click(find('[aria-label="Remove Walk the dog"]'));
      const made = () => [
        store.options(),
        store.result(),
        store.history(),
        store.rotation(),
        [...host.querySelectorAll('.saved-name')].map(textOf),
      ];
      const before = made();
      expect(textOf(find('.options-status'))).toContain('Removed "Walk the dog".');
      expect(textOf(find('#wom-wheel-name-status'))).toBe('Saved "Viernes".');

      await pick('es');
      expect(textOf(find('.options-status'))).toBe(
        'Se quit\u00f3 "Walk the dog". Puedes deshacerlo.',
      );
      expect(textOf(find('#wom-wheel-name-status'))).toBe('Se guard\u00f3 "Viernes".');
      expect(made()).toEqual(before);
      expect(store.canUndoOptions()).toBe(true);
    });
  });

  describe('spin length', () => {
    it('offers four lengths, saves the choice and spins for it', async () => {
      const { length, store, choose, spin, click } = await setup();
      expect([...length.options].map(textOf)).toEqual(['None', 'Short', 'Normal', 'Long']);
      expect(length.value).toBe('normal');
      expect(textOf(required(length.closest('label')?.querySelector('span') ?? null))).toBe(
        'Spin length',
      );

      await choose('long');
      expect(readSettings(platform.storage).spinLength).toBe('long');
      await click(spin);
      expect(store.spinDurationMs()).toBe(8000);
    });

    it('shows the stored length', async () => {
      platform.storage?.setItem('wheelofmisfortune:settings:v1', '{"spinLength":"short"}');
      const { length } = await setup();
      expect(length.value).toBe('short');
    });

    it('ignores a value that is not on offer', async () => {
      const { choose } = await setup();
      await choose('forever');
      expect(readSettings(platform.storage).spinLength).toBe('normal');
    });
  });

  describe('skip', () => {
    it('shows only while the wheel turns, in place of the hint', async () => {
      const { skip, hint, spin, click, finish } = await setup();
      expect(textOf(skip)).toBe('Skip');
      expect(skip.classList).toContain('is-hidden');
      expect(hint.classList).not.toContain('is-hidden');
      await click(spin);
      expect(skip.classList).not.toContain('is-hidden');
      expect(hint.classList).toContain('is-hidden');
      await finish();
      expect(skip.classList).toContain('is-hidden');
    });

    it('does not show for a spin with no animation', async () => {
      const { skip, spin, click, choose } = await setup();
      await choose('none');
      await click(spin);
      expect(skip.classList).toContain('is-hidden');
    });

    it('shows the result at once and gives focus to Spin', async () => {
      const { host, spin, skip, click, store } = await setup();
      spin.focus();
      await click(spin);
      skip.focus();
      await click(skip);
      expect(store.spinning()).toBe(false);
      expect(textOf(required(host.querySelector('.result')))).toBe(
        'Fate has chosen: Do the dishes',
      );
      expect(readState(platform.storage, EN.samples)?.history).toHaveLength(1);
      expect(document.activeElement).toBe(spin);
    });

    it('ignores the second click of a double-click', async () => {
      const { spin, skip, click, store } = await setup();
      await click(spin);
      await click(spin, 2);
      await click(skip, 2);
      expect(store.spinning()).toBe(true);
    });

    it('does nothing when the wheel is still', async () => {
      const { spin, skip, click } = await setup();
      spin.focus();
      await click(skip);
      expect(document.activeElement).toBe(spin);
    });

    it('stops a held Enter', async () => {
      const { skip } = await setup();
      const held = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true });
      skip.dispatchEvent(held);
      expect(held.defaultPrevented).toBe(true);
    });
  });

  describe('"/"', () => {
    async function press(app: Awaited<ReturnType<typeof setup>>, target: EventTarget) {
      const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      await app.fixture.whenStable();
      return event.defaultPrevented;
    }

    it('goes to the option bar from Spin, after a spin from the button', async () => {
      const app = await setup();
      app.spin.focus();
      await app.click(app.spin);
      await app.finish();
      expect(document.activeElement).toBe(app.spin);
      expect(await press(app, app.spin)).toBe(true);
      expect(document.activeElement).toBe(app.find('#wom-option-input'));
    });

    it('works from buttons, checkboxes and links, and is typed or kept in fields and selects', async () => {
      const app = await setup();
      const bar = app.find('#wom-option-input');
      const link = document.createElement('a');
      link.href = './';
      app.host.append(link);
      for (const target of [app.spin, app.find('.toggle-input'), link]) {
        expect(await press(app, target)).toBe(true);
        expect(document.activeElement).toBe(bar);
        app.spin.focus();
      }
      const area = document.createElement('textarea');
      app.host.append(area);
      for (const target of [bar, area, app.length]) {
        expect(await press(app, target)).toBe(false);
      }
    });
  });

  describe('focus during a spin', () => {
    it('waits beside Skip, and goes back to Spin when the wheel stops', async () => {
      const { spin, extra, click, finish } = await setup();
      spin.focus();
      await click(spin, 0);
      expect(document.activeElement).toBe(extra);
      await finish();
      expect(document.activeElement).toBe(spin);
    });

    it('goes back from Skip too', async () => {
      const { spin, skip, click, finish } = await setup();
      await click(spin);
      skip.focus();
      await finish();
      expect(document.activeElement).toBe(spin);
    });

    it('stays where the person moved it', async () => {
      const { spin, length, click, finish } = await setup();
      await click(spin);
      length.focus();
      await finish();
      expect(document.activeElement).toBe(length);
    });

    it('stays off the page when the wheel cannot spin again', async () => {
      const { spin, extra, click, finish, store } = await setup();
      store.clear();
      store.add('a, b');
      store.setEliminate(true);
      await click(spin);
      await finish();
      expect(spin.disabled).toBe(true);
      expect(document.activeElement).toBe(extra);
    });

    it('keeps the shortcuts while it waits: "/" goes to the option bar', async () => {
      const { spin, extra, host, click, fixture } = await setup();
      await click(spin);
      extra.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      await fixture.whenStable();
      expect(document.activeElement).toBe(host.querySelector('wom-command-bar input'));
    });

    it('keeps focus through the second press of a double-click', async () => {
      const { spin, click, find } = await setup();
      await click(spin);
      const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 2 });
      find('.result').dispatchEvent(press);
      expect(press.defaultPrevented).toBe(true);
    });
  });

  describe("while a link's question is open", () => {
    async function offered() {
      const app = await setup();
      const link = writeLink(opts('x', 'y'));
      platform.changeFragment(link.ok ? link.fragment : '');
      await app.fixture.whenStable();
      return { ...app, heading: app.find('#wom-offer-title') };
    }

    it('gives focus to the question after a spin and a skip, not to Spin', async () => {
      const { spin, skip, click, heading } = await offered();
      await click(spin);
      await click(skip);
      expect(document.activeElement).toBe(heading);
    });

    it('gives focus to the question on going into the presenter view', async () => {
      const { find, click, heading } = await offered();
      await click(find('.present-button'));
      expect(document.activeElement).toBe(heading);
    });

    it('leaves misfortune mode alone when the link is used', async () => {
      const { host, click, store, fixture } = await offered();
      store.setEliminate(true);
      platform.flushTimers();
      await fixture.whenStable();
      const use = [...host.querySelectorAll('button')].find((b) => textOf(b) === 'Use this wheel');
      await click(required(use ?? null));
      expect(labelsOf(store.options())).toEqual(['x', 'y']);
      expect(store.eliminate()).toBe(true);
    });

    it('gives focus to the question after a starter wheel is loaded', async () => {
      const { host, click, heading, fixture } = await offered();
      const starter = [...host.querySelectorAll('button')].find((b) => textOf(b) === 'Dinner');
      await click(required(starter ?? null));
      await fixture.whenStable();
      expect(document.activeElement).toBe(heading);
    });
  });

  it('spins once for a held Space, and keeps the page from scrolling', async () => {
    const { store, fixture, choose, finish } = await setup();
    await choose('none');
    store.setEliminate(true);
    const before = store.options().length;
    for (const repeat of [false, true, true, true]) {
      const event = new KeyboardEvent('keydown', {
        key: ' ',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      await fixture.whenStable();
      await finish();
    }
    expect(store.options()).toHaveLength(before - 1);
  });

  it('lets a Space press count only on the button where it began', async () => {
    const { find, spin, extra } = await setup();
    const press = (target: HTMLElement, type: 'keydown' | 'keyup', repeat = false) => {
      const event = new KeyboardEvent(type, { key: ' ', repeat, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    press(extra, 'keydown');
    // Focus has moved to Spin, which gets the repeats and the release.
    press(spin, 'keydown', true);
    expect(press(spin, 'keyup')).toBe(true);
    const present = find('.present-button');
    press(spin, 'keydown');
    expect(press(present, 'keyup')).toBe(true);
    press(spin, 'keydown');
    expect(press(spin, 'keyup')).toBe(false);
    // A release with no press before it counts for nothing either.
    expect(press(spin, 'keyup')).toBe(true);
    const enter = new KeyboardEvent('keyup', { key: 'Enter', bubbles: true, cancelable: true });
    spin.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  describe('presenter view', () => {
    async function presenting(before?: (app: Awaited<ReturnType<typeof setup>>) => void) {
      const app = await setup();
      before?.(app);
      const present = app.find('.present-button') as HTMLButtonElement;
      present.focus();
      await app.click(present);
      const hidden = (selector: string) => app.find(selector).hidden;
      const press = async (key: string, target: EventTarget = document.body) => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        await app.fixture.whenStable();
        return event.defaultPrevented;
      };
      return { ...app, present, hidden, press };
    }

    it('hides everything but the stage, and gives focus to Spin', async () => {
      const { present, hidden, spin, host } = await presenting();
      expect(textOf(present)).toBe('Leave presenter view');
      for (const part of ['.topbar', '.side', '.footer']) expect(hidden(part)).toBe(true);
      expect(host.querySelector('.layout')?.classList).toContain('is-presenting');
      expect(spin.closest('[hidden]')).toBeNull();
      expect(document.activeElement).toBe(spin);
      expect(platform.fullScreen).toBe(true);
    });

    it('keeps what is typed and open in the panels', async () => {
      const { find, click, present, hidden } = await presenting((app) => {
        const bar = app.find('#wom-option-input') as HTMLInputElement;
        bar.value = 'half typed';
        app.find('.option button').click();
      });
      await click(present);
      expect(textOf(present)).toBe('Presenter view');
      expect(hidden('.side')).toBe(false);
      expect((find('#wom-option-input') as HTMLInputElement).value).toBe('half typed');
      expect(find('.option-edit input')).not.toBeNull();
      expect(document.activeElement).toBe(present);
    });

    it.each(['Escape', 'the browser'])(
      'leaves by %s, and gives focus back to its button',
      async (way) => {
        const { press, present, hidden, fixture } = await presenting();
        if (way === 'Escape') await press('Escape');
        else platform.browserLeavesFullScreen();
        await fixture.whenStable();
        expect(hidden('.side')).toBe(false);
        expect(document.activeElement).toBe(present);
        expect(platform.fullScreen).toBe(false);
      },
    );

    it('works when full screen is refused', async () => {
      platform.fullScreenRefused = true;
      const { hidden, press, spin } = await presenting();
      expect(hidden('.side')).toBe(true);
      expect(document.activeElement).toBe(spin);
      await press('Escape');
      expect(hidden('.side')).toBe(false);
    });

    it('spins on Space, announces the result once, and leaves "/" alone', async () => {
      const { press, store, host, finish, find } = await presenting();
      expect(await press('/')).toBe(false);
      expect(document.activeElement).not.toBe(find('#wom-option-input'));
      expect(await press(' ')).toBe(true);
      expect(store.spinning()).toBe(true);
      await finish();
      const announced = [...host.querySelectorAll('[role="status"]')].filter((region) =>
        region.textContent.includes('Fate has chosen'),
      );
      expect(announced).toHaveLength(1);
    });

    it('gives focus to its button when the wheel cannot spin, and says why', async () => {
      const { present, find, spin } = await presenting(({ store }) => {
        store.clear();
      });
      expect(spin.disabled).toBe(true);
      expect(document.activeElement).toBe(present);
      expect(textOf(find('.stage .result'))).toBe('Add at least two options to spin.');
    });

    it('shows the save warning in the view', async () => {
      (platform.storage as MemoryStorage).failWrites = true;
      const { find, store, fixture, host, click, present } = await presenting();
      store.add('a');
      await fixture.whenStable();
      expect(textOf(find('.stage wom-save-warning'))).toBe(
        "Changes can't be saved: this browser's storage is blocked or full.",
      );
      await click(present);
      expect(host.querySelector('.stage wom-save-warning')).toBeNull();
    });

    it('shows a link that arrives, changes nothing until answered, and keeps focus in view', async () => {
      const { find, store, fixture, click, finish, hidden, host, spin } = await presenting();
      const before = store.options();
      const link = writeLink(opts('x', 'y'));
      platform.changeFragment(link.ok ? link.fragment : '');
      await fixture.whenStable();
      const offer = find('wom-link-offer');
      expect(offer.closest('[hidden]')).toBeNull();
      expect(document.activeElement).toBe(find('#wom-offer-title'));
      expect(hidden('.side')).toBe(true);
      expect(store.options()).toBe(before);
      await finish();
      await click(find('.link-offer .button-secondary'));
      expect(labelsOf(store.options())).toEqual(['x', 'y']);
      expect(document.activeElement).toBe(spin);
      expect(host.querySelector('.link-offer')).toBeNull();
    });

    it("reads out a link's answer in the view, each time, and only while it is on", async () => {
      const { find, fixture, click, finish, present } = await presenting();
      const news = () => textOf(find('.stage-news'));
      const link = writeLink(opts('x', 'y'));
      for (let i = 0; i < 2; i += 1) {
        platform.changeFragment(link.ok ? link.fragment : '');
        await fixture.whenStable();
        // Emptied for the next one, or the same words again would not be read out.
        expect(news()).toBe('');
        await finish();
        await click(find('.link-offer .button-ghost'));
        expect(news()).toBe('Kept your wheel.');
      }
      await click(present);
      expect(news()).toBe('');
      await click(present);
      expect(news()).toBe('');
    });

    it.each(['Space', 'the button'])(
      "drops the line about a link's answer on a spin by %s",
      async (way) => {
        const { find, fixture, click, finish, press, spin } = await presenting();
        const link = writeLink(opts('x', 'y'));
        platform.changeFragment(link.ok ? link.fragment : '');
        await fixture.whenStable();
        await finish();
        await click(find('.link-offer .button-ghost'));
        if (way === 'Space') await press(' ');
        else await click(spin);
        // Another press while the wheel turns starts nothing.
        await press(' ');
        await finish();
        expect(textOf(find('.stage-news'))).toBe('');
      },
    );

    it('keeps focus off the hidden bar when a link is answered and the wheel cannot spin', async () => {
      const { find, fixture, click, finish, present } = await presenting(({ store }) => {
        store.clear();
      });
      const link = writeLink(opts('x', 'y'));
      platform.changeFragment(link.ok ? link.fragment : '');
      await fixture.whenStable();
      await finish();
      await click(find('.link-offer .button-ghost'));
      expect(document.activeElement).toBe(present);
    });

    it('ignores the second click of a double-click', async () => {
      const { present, click, hidden } = await presenting();
      await click(present, 2);
      expect(hidden('.side')).toBe(true);
    });
  });

  describe('sound', () => {
    async function soundOn() {
      const app = await setup();
      const toggle = app.find('.sound-toggle') as HTMLInputElement;
      const volume = app.find('.volume select') as HTMLSelectElement;
      const set = async (on: boolean) => {
        toggle.checked = on;
        toggle.dispatchEvent(new Event('change'));
        await app.fixture.whenStable();
      };
      await set(true);
      return { ...app, toggle, volume, set };
    }

    it('is silent by default, with the volume off until sound is on', async () => {
      const { spin, click, finish, find } = await setup();
      expect((find('.sound-toggle') as HTMLInputElement).checked).toBe(false);
      expect((find('.confetti-toggle') as HTMLInputElement).checked).toBe(false);
      expect((find('.volume select') as HTMLSelectElement).disabled).toBe(true);
      await click(spin);
      await finish();
      expect(platform.sounds).toEqual([]);
    });

    it('offers 10 to 100 in tens, and keeps the volume while sound is off', async () => {
      const { volume, set, fixture } = await soundOn();
      expect([...volume.options].map(textOf)).toEqual(
        [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((n) => `${String(n)}%`),
      );
      volume.value = '30';
      volume.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      await set(false);
      expect(volume.value).toBe('30');
      expect(volume.disabled).toBe(true);
      expect(readSettings(platform.storage)).toMatchObject({ sound: false, volume: 30 });
    });

    it('ignores a volume that is not on offer', async () => {
      const { volume, fixture } = await soundOn();
      volume.value = '';
      volume.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(readSettings(platform.storage).volume).toBe(50);
    });

    it('ticks through a spin, then plays the result once', async () => {
      const { spin, click, finish } = await soundOn();
      await click(spin);
      expect(platform.sounds).toHaveLength(1);
      expect(platform.sounds[0]?.tones.length).toBeGreaterThan(20);
      await finish();
      expect(platform.sounds).toHaveLength(2);
      expect(platform.sounds[0]?.stopped).toBe(true);
      expect(platform.sounds[1]).toMatchObject({ tones: resultTones(50), stopped: false });
    });

    it('stops the ticks at a skip, and plays the result once', async () => {
      const { spin, skip, click, finish } = await soundOn();
      await click(spin);
      await click(skip);
      expect(platform.sounds.map((sound) => sound.stopped)).toEqual([true, false]);
      await finish();
      expect(platform.sounds).toHaveLength(2);
    });

    it('falls silent at once when turned off during a spin, and plays nothing after', async () => {
      const { spin, click, finish, set } = await soundOn();
      await click(spin);
      await set(false);
      expect(platform.sounds[0]?.stopped).toBe(true);
      await finish();
      expect(platform.sounds).toHaveLength(1);
    });

    it('stops the last chime before the next spin ticks', async () => {
      const { spin, click, finish } = await soundOn();
      await click(spin);
      await finish();
      await click(spin);
      expect(platform.sounds.map((sound) => sound.stopped)).toEqual([true, true, false]);
    });

    it.each(['None', 'reduced motion'])('plays only the result with %s', async (still) => {
      if (still === 'reduced motion') platform.reducedMotion = true;
      const { spin, click, finish, choose } = await soundOn();
      if (still === 'None') await choose('none');
      await click(spin);
      expect(platform.sounds.map((sound) => sound.tones)).toEqual([[]]);
      await finish();
      expect(platform.sounds[1]?.tones).toEqual(resultTones(50));
    });

    it('spins as usual where there is no sound', async () => {
      platform.soundMissing = true;
      const { spin, click, finish, store } = await soundOn();
      await click(spin);
      await finish();
      expect(store.result()).not.toBeNull();
    });
  });

  it('turns confetti on from the stage, and shows none for a skip with reduced motion', async () => {
    const { find, host, spin, click, finish, fixture } = await setup();
    const toggle = find('.confetti-toggle') as HTMLInputElement;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(readSettings(platform.storage).confetti).toBe(true);
    await click(spin);
    await finish();
    expect(host.querySelector('.confetti-piece')).not.toBeNull();
    platform.reducedMotion = true;
    await click(spin);
    await finish();
    expect(host.querySelector('.confetti-piece')).toBeNull();
  });
});
