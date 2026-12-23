import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { PLATFORM } from './platform/platform';
import { writeState, defaultState } from './storage/persisted-state';
import { readSettings, writeSetting } from './storage/settings-storage';
import { SettingsStore } from './settings/settings.store';
import { writeWheels } from './storage/wheels-storage';
import { FakePlatform, type MemoryStorage } from './testing/fake-platform';
import { required, textOf } from './testing/dom';
import { WheelStore } from './wheel/wheel.store';
import { labelsOf, opts } from './testing/options';

describe('App', () => {
  let platform: FakePlatform;

  async function setup() {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, { provide: PLATFORM, useValue: platform }],
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(WheelStore);
    const spinButton = required(host.querySelector<HTMLButtonElement>('.spin-button'));
    const result = required(host.querySelector<HTMLElement>('.result'));

    async function key(target: EventTarget, init: KeyboardEventInit) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    async function settle() {
      platform.flushTimers();
      await fixture.whenStable();
    }

    return { fixture, host, store, spinButton, result, key, settle };
  }

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('renders the default wheel and its options', async () => {
    const { host, spinButton } = await setup();
    expect(textOf(required(host.querySelector('h1')))).toBe('Wheel of Misfortune');
    expect(host.querySelectorAll('.option-list .option')).toHaveLength(
      defaultState().options.length,
    );
    expect(host.querySelectorAll('wom-wheel path.slice')).toHaveLength(
      defaultState().options.length,
    );
    expect(spinButton.disabled).toBe(false);
    expect(textOf(spinButton)).toBe('Spin');
    expect(textOf(required(host.querySelector('.panel-count')))).toBe('6 / 24');
    expect(textOf(required(host.querySelector('.footer')))).toBe(
      'Works offline. Nothing leaves this device unless you share it.',
    );
  });

  describe('theme', () => {
    it('follows the system scheme and its changes', async () => {
      const { fixture, host } = await setup();
      expect(host.getAttribute('data-theme')).toBe('light');
      platform.setDark(true);
      await fixture.whenStable();
      expect(host.getAttribute('data-theme')).toBe('dark');
    });

    it('starts dark when the system is dark', async () => {
      platform.dark = true;
      const { host } = await setup();
      expect(host.getAttribute('data-theme')).toBe('dark');
    });

    it('uses and saves the chosen theme', async () => {
      const { fixture, host } = await setup();
      const select = required(host.querySelector('select'));
      select.value = 'light';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(TestBed.inject(SettingsStore).settings().theme).toBe('light');
      expect(readSettings(platform.storage).theme).toBe('light');
      platform.setDark(true);
      await fixture.whenStable();
      expect(host.getAttribute('data-theme')).toBe('light');
    });

    it('ignores a value that is not a theme', async () => {
      const { fixture, host } = await setup();
      const select = required(host.querySelector('select'));
      const option = document.createElement('option');
      option.value = 'neon';
      select.append(option);
      select.value = 'neon';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(TestBed.inject(SettingsStore).settings().theme).toBe('system');
    });

    it('marks the saved theme as selected', async () => {
      writeSetting(platform.storage, { theme: 'dark' });
      const { host } = await setup();
      expect(required(host.querySelector('select')).value).toBe('dark');
    });

    it('stops listening to the system scheme when destroyed', async () => {
      await setup();
      expect(platform.schemeListenerCount).toBe(1);
      TestBed.resetTestingModule();
      expect(platform.schemeListenerCount).toBe(0);
    });
  });

  describe('spinning', () => {
    it('spins from the button and announces the result', async () => {
      const { host, spinButton, result, settle, fixture } = await setup();
      platform.randomValues = [1];
      spinButton.click();
      await fixture.whenStable();
      expect(textOf(spinButton)).toBe('Spinning…');
      expect(spinButton.disabled).toBe(true);
      expect(host.querySelector<HTMLButtonElement>('.icon-button')?.disabled).toBe(true);

      await settle();
      expect(textOf(result)).toBe('Fate has chosen: Take out the trash');
      const item = required(host.querySelector('.history-item'));
      expect(textOf(required(item.querySelector('.history-label')))).toBe('Take out the trash');
      expect(item.querySelector('time')?.getAttribute('datetime')).toBe(
        new Date(platform.nowMs).toISOString(),
      );
      expect(textOf(required(item.querySelector('time')))).not.toBe('');
    });

    it('spins once on a double-click, even when the spin ends at once', async () => {
      platform.reducedMotion = true;
      const { fixture, store, spinButton, settle } = await setup();
      store.setEliminate(true);
      for (const detail of [1, 2]) {
        spinButton.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
        await fixture.whenStable();
        await settle();
      }
      expect(store.history()).toHaveLength(1);
      expect(store.options()).toHaveLength(defaultState().options.length - 1);
    });

    it('asks for more options when there are fewer than two', async () => {
      const { fixture, host, store, spinButton, result } = await setup();
      store.clear();
      store.add('alone');
      await fixture.whenStable();
      expect(spinButton.disabled).toBe(true);
      expect(textOf(result)).toBe('Add at least two options to spin.');
      expect(host.querySelector('.history-empty')).not.toBeNull();
    });

    it('ignores the second click of a double-click on the misfortune mode box or its label', async () => {
      const { fixture, host, store } = await setup();
      for (const selector of ['.toggle-input', '.toggle span']) {
        required(host.querySelector<HTMLElement>(selector)).dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }),
        );
        await fixture.whenStable();
        expect(store.eliminate()).toBe(false);
      }
    });

    it('turns misfortune mode on and off', async () => {
      const { fixture, host, store } = await setup();
      const toggle = required(host.querySelector<HTMLInputElement>('.toggle-input'));
      toggle.click();
      await fixture.whenStable();
      expect(store.eliminate()).toBe(true);
      toggle.click();
      await fixture.whenStable();
      expect(store.eliminate()).toBe(false);
    });
  });

  describe('options', () => {
    it('shows a weight beside the label, and nothing for weight 1', async () => {
      const { fixture, host, store } = await setup();
      store.clear();
      store.add('dishes x2, trash');
      await fixture.whenStable();
      const rows = [...host.querySelectorAll('.option-list .option')];
      expect(rows.map((row) => row.querySelector('.option-weight') !== null)).toEqual([
        true,
        false,
      ]);
      expect(textOf(required(rows[0]?.querySelector('[aria-hidden]:not(.swatch)') ?? null))).toBe(
        '\u00d72',
      );
      expect(textOf(required(rows[0]?.querySelector('.visually-hidden') ?? null))).toBe('weight 2');
    });

    it('says what to do when too many options are paused', async () => {
      const { fixture, store, spinButton, result } = await setup();
      store.clear();
      store.add('a, b');
      store.setPaused('b', true);
      await fixture.whenStable();
      expect(spinButton.disabled).toBe(true);
      expect(textOf(result)).toBe(
        "Spinning needs two options that aren't paused. Resume or add some.",
      );
    });

    it('lists a paused option, without a slice', async () => {
      writeState(platform.storage, {
        ...defaultState(),
        options: [...opts('a'), { label: 'b', weight: 1, paused: true }],
      });
      const { host, spinButton, result } = await setup();
      const swatches = [...host.querySelectorAll('.option-list .swatch')];
      expect(swatches.map((swatch) => swatch.getAttribute('data-color'))).toEqual(['0', null]);
      expect(host.querySelectorAll('wom-wheel path.slice')).toHaveLength(1);
      expect(textOf(required(host.querySelector('.panel-count')))).toBe('2 / 24');
      expect(spinButton.disabled).toBe(true);
      expect(textOf(result)).toBe(
        "Spinning needs two options that aren't paused. Resume or add some.",
      );
    });

    it('removes one option and clears all', async () => {
      const { fixture, host, store } = await setup();
      required(
        host.querySelector<HTMLButtonElement>('[aria-label="Remove Do the dishes"]'),
      ).click();
      await fixture.whenStable();
      expect(labelsOf(store.options())).not.toContain('Do the dishes');

      const clearAll = [...host.querySelectorAll<HTMLButtonElement>('.button-ghost')].find(
        (button) => textOf(button) === 'Clear all',
      );
      required(clearAll ?? null).click();
      await fixture.whenStable();
      expect(store.options()).toEqual([]);
      expect(textOf(required(host.querySelector('.option-empty')))).toBe('No options yet.');
      expect(host.querySelector('.option-actions')).toBeNull();
    });

    it('ignores the second click of a double-click, wherever it lands', async () => {
      const { fixture, host, store, settle } = await setup();
      store.spin();
      await settle();
      const options = store.options();
      const targets = [
        required(host.querySelector<HTMLButtonElement>('.option .icon-button')),
        ...[...host.querySelectorAll<HTMLButtonElement>('.button-ghost')].filter((button) =>
          textOf(button).startsWith('Clear'),
        ),
      ];
      expect(targets).toHaveLength(3);
      for (const target of targets) {
        // As a browser sends it: the press moves focus, and the click has detail 2.
        target.focus();
        target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
        await fixture.whenStable();
        // Focus left on a button would make the next Space press it instead of spinning.
        expect(document.activeElement).toBe(document.body);
      }
      expect(store.options()).toEqual(options);
      expect(store.history()).toHaveLength(1);
    });

    it('clears the history', async () => {
      const { fixture, host, store, settle } = await setup();
      store.spin();
      await settle();
      const clearHistory = [...host.querySelectorAll<HTMLButtonElement>('.button-ghost')].find(
        (button) => textOf(button) === 'Clear history',
      );
      required(clearHistory ?? null).click();
      await fixture.whenStable();
      expect(store.history()).toEqual([]);
    });
  });

  describe('undo', () => {
    async function app() {
      const helpers = await setup();
      const { fixture, host } = helpers;
      const button = (selector: string, text?: string) =>
        [...host.querySelectorAll<HTMLButtonElement>(selector)].find(
          (element) => text === undefined || textOf(element) === text,
        ) ?? null;
      async function click(element: HTMLButtonElement | null, detail = 1) {
        required(element).dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
        await fixture.whenStable();
      }
      const status = (selector: string) => textOf(required(host.querySelector(selector)));
      return {
        ...helpers,
        click,
        status,
        remove: (label: string) => button(`[aria-label="Remove ${label}"]`),
        clearAll: () => button('.button-ghost', 'Clear all'),
        clearHistory: () => button('.button-ghost', 'Clear history'),
        optionsUndo: () => button('[aria-labelledby="wom-options-title"] .undo-status button'),
        historyUndo: () => button('[aria-labelledby="wom-history-title"] .undo-status button'),
      };
    }

    it('focuses Undo after ×, and the restored row after that', async () => {
      const { store, click, remove, optionsUndo, status } = await app();
      const before = store.options();
      await click(remove('Fold the laundry'));
      expect(document.activeElement).toBe(required(optionsUndo()));
      expect(status('.options-status')).toBe('Removed "Fold the laundry". You can undo this.');

      await click(optionsUndo());
      expect(store.options()).toEqual(before);
      expect(document.activeElement).toBe(required(remove('Fold the laundry')));
      expect(status('.options-status')).toBe('Your earlier options are back.');
      expect(optionsUndo()).toBeNull();
    });

    it('focuses Undo after Clear all, and Clear all after that', async () => {
      const { store, click, clearAll, optionsUndo, status } = await app();
      await click(clearAll());
      expect(document.activeElement).toBe(required(optionsUndo()));
      expect(status('.options-status')).toBe('Cleared all options. You can undo this.');

      await click(optionsUndo());
      expect(store.options()).toEqual(defaultState().options);
      expect(document.activeElement).toBe(required(clearAll()));
    });

    it('focuses Undo after Clear history, and Clear history after that', async () => {
      const { store, settle, click, clearHistory, historyUndo, status } = await app();
      store.spin();
      await settle();
      await click(clearHistory());
      expect(document.activeElement).toBe(required(historyUndo()));
      expect(status('.history-status')).toBe('Cleared recent results. You can undo this.');

      await click(historyUndo());
      expect(store.history()).toHaveLength(1);
      expect(document.activeElement).toBe(required(clearHistory()));
      expect(status('.history-status')).toBe('Your recent results are back.');
      expect(historyUndo()).toBeNull();
    });

    it('drops the message and the button when the list changes again', async () => {
      const { fixture, store, click, remove, optionsUndo, status } = await app();
      await click(remove('Walk the dog'));
      store.add('pizza');
      await fixture.whenStable();
      expect(optionsUndo()).toBeNull();
      expect(status('.options-status')).toBe('');
    });

    it('disables Undo and Clear history while the wheel spins', async () => {
      const { fixture, store, settle, click, remove, clearHistory, optionsUndo, historyUndo } =
        await app();
      store.spin();
      await settle();
      await click(clearHistory());
      await click(remove('Walk the dog'));
      store.spin();
      await fixture.whenStable();
      expect(required(optionsUndo()).disabled).toBe(true);
      expect(required(historyUndo()).disabled).toBe(true);
      await settle();
      await click(remove('Buy the snacks'));
      store.spin();
      await fixture.whenStable();
      expect(required(clearHistory()).disabled).toBe(true);
    });

    it('does nothing when the undo is gone by the time of the click', async () => {
      const { store, settle, click, remove, clearHistory, optionsUndo, historyUndo, status } =
        await app();
      store.spin();
      await settle();
      await click(clearHistory());
      await click(remove('Walk the dog'));
      const [options, history] = [required(optionsUndo()), required(historyUndo())];
      vi.spyOn(store, 'undoOptions').mockReturnValue(false);
      vi.spyOn(store, 'undoHistory').mockReturnValue(false);
      await click(options);
      await click(history);
      expect(status('.options-status')).toBe('Removed "Walk the dog". You can undo this.');
    });

    it('ignores the second click of a double-click on Undo, and keeps focus there after ×', async () => {
      const { store, settle, click, remove, clearHistory, optionsUndo, historyUndo } = await app();
      store.spin();
      await settle();
      await click(clearHistory());
      await click(remove('Walk the dog'));
      await click(optionsUndo(), 2);
      await click(historyUndo(), 2);
      expect(labelsOf(store.options())).not.toContain('Walk the dog');
      expect(store.history()).toEqual([]);

      // The second click of the double-click lands on the next row.
      await click(remove('Buy the snacks'), 2);
      expect(document.activeElement).toBe(required(optionsUndo()));
      expect(labelsOf(store.options())).toContain('Buy the snacks');
    });

    it('keeps focus on a button through the second press of a double-click', async () => {
      const { spinButton } = await setup();
      const press = (detail: number) => {
        const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail });
        document.body.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(press(2)).toBe(false);
      spinButton.focus();
      expect(press(1)).toBe(false);
      expect(press(2)).toBe(true);
    });

    it('lets a double-click inside the edit field select a word', async () => {
      const { fixture, host } = await setup();
      required(host.querySelector<HTMLButtonElement>('[aria-label="Edit Walk the dog"]')).click();
      await fixture.whenStable();
      const field = required(host.querySelector<HTMLInputElement>('.option-edit input'));
      const press = (target: EventTarget) => {
        const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 2 });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(press(field)).toBe(false);
      expect(press(document.body)).toBe(true);
    });

    it('ignores a held Enter on the buttons that remove and restore', async () => {
      const {
        store,
        settle,
        key,
        click,
        remove,
        clearAll,
        clearHistory,
        optionsUndo,
        historyUndo,
      } = await app();
      store.spin();
      await settle();
      const held = async (button: HTMLButtonElement | null) =>
        (await key(required(button), { key: 'Enter', repeat: true })).defaultPrevented;
      expect(await held(remove('Walk the dog'))).toBe(true);
      expect(await held(clearAll())).toBe(true);
      expect(await held(clearHistory())).toBe(true);
      await click(clearHistory());
      await click(remove('Walk the dog'));
      expect(await held(optionsUndo())).toBe(true);
      expect(await held(historyUndo())).toBe(true);
    });
  });

  describe('saved wheels', () => {
    async function withSaved(...labels: string[]) {
      writeWheels(platform.storage, [{ name: 'Dinner', options: opts(...labels) }]);
      const app = await setup();
      const load = required(app.host.querySelector<HTMLButtonElement>('.saved-load'));
      return { ...app, load };
    }

    it('sits between the options and the results', async () => {
      const { host } = await setup();
      expect([...host.querySelectorAll('.panel-title')].map((title) => title.id)).toEqual([
        'wom-options-title',
        'wom-wheels-title',
        'wom-history-title',
      ]);
    });

    it('moves focus to Spin after a load, without scrolling', async () => {
      const { fixture, spinButton, load, store } = await withSaved('pizza', 'tacos');
      store.clear();
      await fixture.whenStable();
      expect(spinButton.disabled).toBe(true);
      const focus = vi.spyOn(spinButton, 'focus');

      load.click();
      await fixture.whenStable();
      expect(document.activeElement).toBe(spinButton);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('leaves focus on Load when Spin is disabled', async () => {
      const { fixture, spinButton, load } = await withSaved('pizza');
      load.click();
      await fixture.whenStable();
      expect(spinButton.disabled).toBe(true);
      expect(document.activeElement).toBe(load);
    });

    it('ignores a held Enter on Spin, but not the first press', async () => {
      const { spinButton, key } = await setup();
      expect((await key(spinButton, { key: 'Enter' })).defaultPrevented).toBe(false);
      expect((await key(spinButton, { key: 'Enter', repeat: true })).defaultPrevented).toBe(true);
    });
  });

  describe('editing an option', () => {
    async function editing() {
      const app = await setup();
      required(
        app.host.querySelector<HTMLButtonElement>('[aria-label="Edit Walk the dog"]'),
      ).click();
      await app.fixture.whenStable();
      const field = required(app.host.querySelector<HTMLInputElement>('.option-edit input'));
      return { ...app, field };
    }

    it('neither spins nor jumps to the bar on Space or "/" typed in the field', async () => {
      const { store, field, key } = await editing();
      for (const init of [{ key: ' ' }, { key: '/' }]) {
        expect((await key(field, init)).defaultPrevented).toBe(false);
      }
      expect(store.spinning()).toBe(false);
      expect(document.activeElement).toBe(field);
    });

    it('focuses the option bar when the edited row was the last thing in the list', async () => {
      const { fixture, host, store } = await editing();
      store.replaceOptions([]);
      await fixture.whenStable();
      required(host.querySelector<HTMLButtonElement>('.option-edit .button-ghost')).click();
      await fixture.whenStable();
      expect(document.activeElement).toBe(host.querySelector('#wom-option-input'));
    });
  });

  describe('keyboard', () => {
    it('spins on Space outside fields', async () => {
      const { store, key } = await setup();
      const event = await key(document, { key: ' ' });
      expect(event.defaultPrevented).toBe(true);
      expect(store.spinning()).toBe(true);
    });

    it('focuses the option bar on "/"', async () => {
      const { host, key } = await setup();
      const event = await key(document.body, { key: '/' });
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(host.querySelector('#wom-option-input'));
    });

    it('still finds the option bar when TestBed recompiles the component', async () => {
      // An override makes TestBed rebuild App from its class metadata, which resolves the query's forwardRef.
      TestBed.overrideComponent(App, { set: {} });
      const { host, key } = await setup();
      const event = await key(document.body, { key: '/' });
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(host.querySelector('#wom-option-input'));
    });

    it('leaves Space alone in fields and on buttons', async () => {
      const { host, store, key } = await setup();
      const event = await key(required(host.querySelector('#wom-option-input')), { key: ' ' });
      expect(event.defaultPrevented).toBe(false);
      expect(store.spinning()).toBe(false);
    });

    it('ignores shortcuts with a modifier, and other keys', async () => {
      const { store, key } = await setup();
      for (const init of [
        { key: ' ', ctrlKey: true },
        { key: ' ', metaKey: true },
        { key: ' ', altKey: true },
        { key: 'a' },
      ]) {
        const event = await key(document, init);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(store.spinning()).toBe(false);
    });
  });

  it('stops a second click on a label from taking focus from a button', async () => {
    const { host, spinButton } = await setup();
    document.body.append(host);
    const label = required(host.querySelector('.command-bar-label'));
    const click = (detail: number) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
      label.dispatchEvent(event);
      return event.defaultPrevented;
    };

    spinButton.focus();
    expect(click(1)).toBe(false);
    spinButton.focus();
    expect(click(2)).toBe(true);
    spinButton.blur();
    expect(click(2)).toBe(false);
    host.remove();
  });

  describe('when changes are not kept', () => {
    const warning = (host: HTMLElement) =>
      required(host.querySelector<HTMLElement>('.save-warning'));
    const UNREADABLE =
      "Your saved options can't be read, so changes here aren't kept. Reload the page to try again.";
    const FAILED = "Changes can't be saved: this browser's storage is blocked or full.";

    it('says nothing while saving works, in a region of its own', async () => {
      const { host } = await setup();
      expect(textOf(warning(host))).toBe('');
      expect(warning(host).getAttribute('role')).toBe('status');
      expect(warning(host).getAttribute('aria-live')).toBe('polite');
      expect(warning(host).classList.contains('is-empty')).toBe(true);
    });

    it('says the saved options cannot be read, and keeps saying so', async () => {
      const storage = platform.storage as MemoryStorage;
      storage.failReads = true;
      const { host, store, fixture } = await setup();
      expect(textOf(warning(host))).toBe(UNREADABLE);
      storage.failReads = false;
      store.add('soup');
      await fixture.whenStable();
      expect(textOf(warning(host))).toBe(UNREADABLE);
      expect(textOf(required(host.querySelector('.options-status')))).toBe('');
    });

    it('says a change cannot be saved until one can, beside the panel status', async () => {
      const storage = platform.storage as MemoryStorage;
      const { host, fixture } = await setup();
      storage.failWrites = true;
      required(host.querySelector<HTMLButtonElement>('[aria-label="Remove Walk the dog"]')).click();
      await fixture.whenStable();
      expect(textOf(warning(host))).toBe(FAILED);
      expect(warning(host).classList.contains('is-empty')).toBe(false);
      expect(textOf(required(host.querySelector('.options-status')))).toContain('Removed');

      storage.failWrites = false;
      required(host.querySelector<HTMLButtonElement>('.undo-status button')).click();
      await fixture.whenStable();
      expect(textOf(warning(host))).toBe('');
    });

    it('says so from the start without storage', async () => {
      platform.storage = null;
      const { host } = await setup();
      expect(textOf(warning(host))).toBe(FAILED);
    });
  });

  describe('starter wheels', () => {
    async function withStarters() {
      const view = await setup();
      document.body.append(view.host);
      const click = async (element: HTMLElement, detail = 1) => {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
        await view.fixture.whenStable();
      };
      const starter = (name: string) =>
        required(
          view.host.querySelector<HTMLButtonElement>(`[aria-label="${name} starter wheel"]`),
        );
      const undo = () =>
        required(view.host.querySelector<HTMLButtonElement>('wom-option-list .undo-status button'));
      const status = () => textOf(required(view.host.querySelector('.options-status')));
      const labels = () => labelsOf(view.store.options());
      return { ...view, click, starter, undo, status, labels };
    }

    afterEach(() => {
      document.querySelector('body > wom-root, body > div')?.remove();
    });

    const before = labelsOf(defaultState().options);

    it('loads with one click, moves to Spin, and Undo brings the list back', async () => {
      const { click, starter, undo, status, labels, spinButton } = await withStarters();
      await click(starter('Yes or no'));
      expect(labels()).toEqual(['Yes', 'No']);
      expect(status()).toBe('Loaded the "Yes or no" starter wheel. You can undo this.');
      expect(document.activeElement).toBe(spinButton);

      await click(undo());
      expect(labels()).toEqual(before);
      expect(status()).toBe('Your earlier options are back.');
      expect(document.activeElement).toBe(starter('Yes or no'));
    });

    it('keeps the way back to the first list after a second and a third starter', async () => {
      const { click, starter, undo, labels } = await withStarters();
      await click(starter('Dinner'));
      await click(starter('Chores'));
      await click(starter('Yes or no'));
      await click(undo());
      expect(labels()).toEqual(before);
    });

    it('undoes to the starter once it has been changed', async () => {
      const { click, starter, undo, labels, store, fixture } = await withStarters();
      await click(starter('Yes or no'));
      store.add('Maybe');
      await fixture.whenStable();
      await click(starter('Dinner'));
      await click(undo());
      expect(labels()).toEqual(['Yes', 'No', 'Maybe']);
    });

    it('changes nothing, and keeps the Undo, when the starter is already loaded', async () => {
      const { click, starter, undo, status, labels, spinButton } = await withStarters();
      await click(starter('Dinner'));
      await click(starter('Dinner'));
      expect(status()).toBe('The "Dinner" starter wheel is already loaded.');
      expect(document.activeElement).toBe(spinButton);
      await click(undo());
      expect(labels()).toEqual(before);
    });

    it('brings back an empty list too, with focus on the starter', async () => {
      const { click, starter, undo, labels, store, fixture } = await withStarters();
      store.clear();
      await fixture.whenStable();
      await click(starter('Dinner'));
      await click(undo());
      expect(labels()).toEqual([]);
      expect(document.activeElement).toBe(starter('Dinner'));
    });

    it('takes a second click as nothing but the move to Spin after a load', async () => {
      const { click, starter, labels, spinButton } = await withStarters();
      starter('Dinner').focus();
      await click(starter('Dinner'), 2);
      expect(labels()).toEqual(before);
      expect(document.activeElement).toBe(starter('Dinner'));
      await click(starter('Dinner'));
      starter('Chores').focus();
      await click(starter('Chores'), 2);
      expect(labels()[0]).toBe('Pizza');
      expect(document.activeElement).toBe(spinButton);
    });

    it('does nothing while the wheel spins, and ignores a held Enter', async () => {
      const { click, starter, labels, store, key, fixture } = await withStarters();
      expect((await key(starter('Dinner'), { key: 'Enter', repeat: true })).defaultPrevented).toBe(
        true,
      );
      const button = starter('Dinner');
      store.spin();
      await click(button);
      expect(labels()).toEqual(before);
      await fixture.whenStable();
      expect(button.disabled).toBe(true);
    });
  });

  describe('inside a frame', () => {
    it('shows only the name and a way out, and neither touches storage nor spins', async () => {
      platform.framed = true;
      const storage = platform.storage as MemoryStorage;
      const reads = vi.spyOn(storage, 'getItem');
      const writes = vi.spyOn(storage, 'setItem');
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, { provide: PLATFORM, useValue: platform }],
      });
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      const host = fixture.nativeElement as HTMLElement;
      const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      document.dispatchEvent(space);
      await fixture.whenStable();

      expect(textOf(required(host.querySelector('h1')))).toBe('Wheel of Misfortune');
      expect(textOf(required(host.querySelector('p')))).toContain("inside another site's frame");
      const link = required(host.querySelector('a'));
      expect([link.getAttribute('href'), link.target, link.rel]).toEqual([
        './',
        '_blank',
        'noopener',
      ]);
      expect(host.querySelector('button, input, select, svg, wom-board')).toBeNull();
      expect(space.defaultPrevented).toBe(false);
      expect(platform.timers).toEqual([]);
      expect(reads).not.toHaveBeenCalled();
      expect(writes).not.toHaveBeenCalled();
    });

    it("follows the system's theme, since the saved one is in storage", async () => {
      platform.framed = true;
      platform.dark = true;
      TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).getAttribute('data-theme')).toBe('dark');
    });
  });
});
