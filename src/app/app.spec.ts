import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { PLATFORM } from './platform/platform';
import { writeState, defaultState } from './storage/persisted-state';
import { writeWheels } from './storage/wheels-storage';
import { FakePlatform } from './testing/fake-platform';
import { required, textOf } from './testing/dom';
import { WheelStore } from './wheel/wheel.store';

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
      const { fixture, host, store } = await setup();
      const select = required(host.querySelector('select'));
      select.value = 'light';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(store.theme()).toBe('light');
      platform.setDark(true);
      await fixture.whenStable();
      expect(host.getAttribute('data-theme')).toBe('light');
    });

    it('ignores a value that is not a theme', async () => {
      const { fixture, host, store } = await setup();
      const select = required(host.querySelector('select'));
      const option = document.createElement('option');
      option.value = 'neon';
      select.append(option);
      select.value = 'neon';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(store.theme()).toBe('system');
    });

    it('marks the saved theme as selected', async () => {
      writeState(platform.storage, { ...defaultState(), theme: 'dark' });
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
    it('removes one option and clears all', async () => {
      const { fixture, host, store } = await setup();
      required(
        host.querySelector<HTMLButtonElement>('[aria-label="Remove Do the dishes"]'),
      ).click();
      await fixture.whenStable();
      expect(store.options()).not.toContain('Do the dishes');

      const clearAll = [...host.querySelectorAll<HTMLButtonElement>('.button-ghost')].find(
        (button) => textOf(button) === 'Clear all',
      );
      required(clearAll ?? null).click();
      await fixture.whenStable();
      expect(store.options()).toEqual([]);
      expect(textOf(required(host.querySelector('.option-empty')))).toBe('No options yet.');
      expect(host.querySelectorAll('.button-ghost')).toHaveLength(0);
    });

    it('ignores the second click of a double-click, wherever it lands', async () => {
      const { fixture, host, store, settle } = await setup();
      store.spin();
      await settle();
      const options = store.options();
      const targets = [
        required(host.querySelector<HTMLButtonElement>('.option .icon-button')),
        ...host.querySelectorAll<HTMLButtonElement>('.button-ghost'),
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

  describe('saved wheels', () => {
    async function withSaved(...options: string[]) {
      writeWheels(platform.storage, [{ name: 'Dinner', options }]);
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
});
