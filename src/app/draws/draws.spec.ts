import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { STORAGE_KEY, readState } from '../storage/persisted-state';
import { FakePlatform } from '../testing/fake-platform';
import { required, textOf } from '../testing/dom';
import { WheelStore } from '../wheel/wheel.store';
import { Draws } from './draws';

describe('Draws', () => {
  let platform: FakePlatform;

  async function setup(input = 'a, b, c, d') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const store = TestBed.inject(WheelStore);
    store.clear();
    if (input) store.add(input);
    const fixture = TestBed.createComponent(Draws);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    await fixture.whenStable();
    const find = (selector: string) =>
      required(host.querySelector<HTMLElement>(selector), selector);
    const button = find('.draw-button') as HTMLButtonElement;
    const select = find('select') as HTMLSelectElement;

    const stable = () => fixture.whenStable();
    async function click(target: HTMLElement, detail = 1) {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
      await stable();
    }
    async function choose(value: string) {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await stable();
    }
    const drawn = () => [...host.querySelectorAll('.draw-order li')].map(textOf);
    const state = () => host.querySelector('.draw-state')?.textContent.trim() ?? '';
    const offered = () => [...select.options].map(textOf);

    return {
      fixture,
      host,
      find,
      store,
      button,
      select,
      click,
      choose,
      drawn,
      state,
      offered,
      stable,
    };
  }

  beforeEach(() => {
    platform = new FakePlatform();
    document.body.replaceChildren();
  });

  it('offers every count, and puts all in order unless told otherwise', async () => {
    const { offered, select, button, host } = await setup();
    expect(offered()).toEqual(['All, in order', '1', '2', '3']);
    expect(select.value).toBe('all');
    expect(textOf(button)).toBe('Put all 4 in order');
    expect(textOf(required(host.querySelector('.command-bar-hint')))).toContain('Weights count');
    expect(textOf(required(host.querySelector('.command-bar-hint')))).toContain(
      'Paused options are left out',
    );
  });

  it('draws the chosen number, numbered, and says so once', async () => {
    const { choose, click, button, drawn, host } = await setup();
    await choose('2');
    expect(textOf(button)).toBe('Draw 2');
    // 3 of 4 is d, then 1 of 3 is b.
    platform.randomValues = [3, 1];
    await click(button);
    expect(drawn()).toEqual(['d', 'b']);
    expect(host.querySelector('.draw-order')?.tagName).toBe('OL');
    expect(textOf(required(host.querySelector('.draw-status')))).toBe(
      'Draw 1: 2 of 4 options. 1, "d". 2, "b".',
    );
    expect(document.activeElement).toBe(button);
    platform.randomValues = [3, 1];
    await click(button, 0);
    expect(textOf(required(host.querySelector('.draw-status')))).toContain('Draw 2:');
  });

  it('draws by weight from the options that are not paused, and stores nothing', async () => {
    const { store, click, button, drawn, stable } = await setup('a, b x5, c');
    store.setEliminate(true);
    store.setPaused('a', true);
    await stable();
    const before = platform.storage?.getItem(STORAGE_KEY);
    // 4 of 6 is still b.
    platform.randomValues = [4];
    await click(button);
    expect(drawn()).toEqual(['b', 'c']);
    expect(platform.storage?.getItem(STORAGE_KEY)).toBe(before);
    expect(readState(platform.storage)?.history).toEqual([]);
    expect(store.options()).toHaveLength(3);
    expect(store.result()).toBeNull();
  });

  it('ignores the second click of a double-click, and a held Enter', async () => {
    const { click, button, host } = await setup();
    await click(button);
    await click(button, 2);
    expect(textOf(required(host.querySelector('.draw-status')))).toContain('Draw 1:');
    const held = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true });
    button.dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
  });

  it('keeps what was drawn when the options change, and says they have', async () => {
    const { click, button, drawn, host, store, stable } = await setup('a, b');
    await click(button);
    const first = drawn();
    expect(host.querySelector('.draw-outdated')).toBeNull();
    store.clear();
    await stable();
    expect(drawn()).toEqual(first);
    expect(textOf(required(host.querySelector('.draw-outdated')))).toBe(
      'The options have changed since this draw. Draw again to use the current ones.',
    );
    store.undoOptions();
    await stable();
    expect(host.querySelector('.draw-outdated')).toBeNull();
  });

  it.each([
    ['', 'Add at least two options to draw from.'],
    ['a', 'Add at least two options to draw from.'],
  ])('says why there is nothing to draw from %j', async (input, message) => {
    const { state, button, select } = await setup(input);
    expect(state()).toBe(message);
    expect(button.disabled).toBe(true);
    expect(select.disabled).toBe(true);
    expect(textOf(button)).toBe('Draw');
  });

  it('says when pausing is why there is nothing to draw from', async () => {
    const { store, state, button, stable } = await setup('a, b');
    store.setPaused('a', true);
    await stable();
    expect(state()).toBe("Drawing needs two options that aren't paused. Resume or add some.");
    expect(button.disabled).toBe(true);
  });

  it('draws all there are when fewer are left than were chosen, and goes back after', async () => {
    const { store, choose, state, select, button, offered, stable } = await setup();
    await choose('3');
    store.remove('a');
    store.remove('b');
    await stable();
    expect(offered()).toEqual(['All, in order', '1']);
    expect(select.value).toBe('all');
    expect(textOf(button)).toBe('Put all 2 in order');
    expect(state()).toBe('There are only 2 options to draw from now, so all of them will be.');
    store.add('a, b');
    await stable();
    expect(select.value).toBe('3');
    expect(state()).toBe('');
    await choose('all');
    expect(textOf(button)).toBe('Put all 4 in order');
  });

  it('does not draw while the wheel turns', async () => {
    const { store, button, state, stable } = await setup();
    store.spin();
    await stable();
    expect(button.disabled).toBe(true);
    expect(state()).toBe('You can draw once the wheel has stopped.');
    platform.flushTimers();
    await stable();
    expect(button.disabled).toBe(false);
  });

  it('copies the result as a numbered list, until the next draw', async () => {
    const { click, button, find, host } = await setup('a, b');
    await click(button);
    await click(find('.draw-copy'));
    expect(platform.copied).toEqual(['1. a\n2. b']);
    expect(textOf(find('.draw-copy-status'))).toBe('Result copied.');
    expect(document.activeElement).toBe(find('.draw-copy'));
    await click(find('.draw-copy'), 2);
    expect(platform.copied).toHaveLength(1);
    await click(button);
    expect(textOf(find('.draw-copy-status'))).toBe('');
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('shows the text to copy by hand when copying is refused', async () => {
    const { click, button, find } = await setup('a, b');
    platform.copyFails = true;
    await click(button);
    await click(find('.draw-copy'));
    expect(textOf(find('.draw-copy-status'))).toBe(
      "This browser didn't allow copying. Copy the text below.",
    );
    const field = find('textarea') as HTMLTextAreaElement;
    expect(field.value).toBe('1. a\n2. b');
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(field.selectionEnd).toBe(field.value.length);
  });
});
