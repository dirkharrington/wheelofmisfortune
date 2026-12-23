import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { appConfig } from '../app.config';
import { PLATFORM } from '../platform/platform';
import { readState } from '../storage/persisted-state';
import { readSettings } from '../storage/settings-storage';
import { FakePlatform } from '../testing/fake-platform';
import { required, textOf } from '../testing/dom';
import { WheelStore } from '../wheel/wheel.store';
import { Board } from './board';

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
      expect(readState(platform.storage)?.history).toHaveLength(1);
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
});
