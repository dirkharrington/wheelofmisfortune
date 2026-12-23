import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SavedWheel } from '../domain/saved-wheel';
import { PLATFORM } from '../platform/platform';
import { defaultState } from '../storage/persisted-state';
import { readWheels, writeWheels } from '../storage/wheels-storage';
import { required, textOf } from '../testing/dom';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { WheelStore } from '../wheel/wheel.store';
import { SavedWheels } from './saved-wheels';
import { opts } from '../testing/options';

const wheel = (name: string, ...labels: string[]): SavedWheel => ({
  name,
  options: opts(...labels),
});
const defaults = defaultState().options;

describe('SavedWheels', () => {
  let platform: FakePlatform;
  let storage: MemoryStorage;

  const otherTab = (...wheels: SavedWheel[]) => writeWheels(storage, wheels);

  async function setup() {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const store = TestBed.inject(WheelStore);
    const fixture = TestBed.createComponent(SavedWheels);
    let loads = 0;
    fixture.componentInstance.loaded.subscribe(() => (loads += 1));
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const input = required(host.querySelector('input'));
    const form = required(host.querySelector('form'));
    const status = required(host.querySelector<HTMLElement>('#wom-wheel-name-status'));
    const submitButton = required(host.querySelector<HTMLButtonElement>('[type="submit"]'));
    const find = (label: string) =>
      host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
    const button = (label: string) => required(find(label), label);
    const undoButton = () => host.querySelector<HTMLButtonElement>('.saved-undo');
    const names = () => [...host.querySelectorAll('.saved-name')].map(textOf);
    const stable = () => fixture.whenStable();

    async function type(value: string) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await stable();
    }

    async function submit() {
      const event = new Event('submit', { cancelable: true });
      form.dispatchEvent(event);
      await stable();
      return event;
    }

    async function click(target: HTMLElement | null) {
      required(target).click();
      await stable();
    }

    /** As a browser sends it: the press moves focus, and the click has detail 2. */
    async function secondClick(target: HTMLElement | null) {
      required(target).focus();
      required(target).dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }),
      );
      await stable();
    }

    async function keydown(target: HTMLElement, init: KeyboardEventInit) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      await stable();
      return event;
    }

    return {
      ...{ store, host, input, status, submitButton, find, button, undoButton, names },
      ...{ stable, type, submit, click, secondClick, keydown },
      loads: () => loads,
    };
  }

  beforeEach(() => {
    platform = new FakePlatform();
    storage = platform.storage as MemoryStorage;
  });

  it('starts with an empty list, no status and no Undo', async () => {
    const { host, status, undoButton, submitButton, input } = await setup();
    expect(textOf(required(host.querySelector('.panel-title')))).toBe('Saved wheels 0 / 10');
    expect(textOf(required(host.querySelector('.saved-empty')))).toBe('No saved wheels yet.');
    expect(textOf(status)).toBe('');
    expect(textOf(submitButton)).toBe('Save');
    expect(undoButton()).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.getAttribute('aria-describedby')).toBe(status.id);
    expect(input.labels?.[0]?.textContent).toContain('Save this wheel as');
  });

  it('says storage cannot be read instead of showing an empty list', async () => {
    storage.failReads = true;
    const { host, status, type, submit } = await setup();
    expect(textOf(required(host.querySelector('.saved-empty')))).toBe(
      "Saved wheels can't be read: this browser's storage is blocked.",
    );
    await type('Dinner');
    await submit();
    expect(textOf(status)).toBe("Nothing was changed: this browser's storage is blocked or full.");
  });

  describe('the name field', () => {
    it('previews a new name and a saved one, and renames the button', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { status, type, submitButton } = await setup();
      await type(' Lunch ');
      expect(textOf(status)).toBe('Press Enter to save the wheel as "Lunch".');
      expect(textOf(submitButton)).toBe('Save');
      await type('dinner');
      expect(textOf(status)).toBe('Press Enter to replace the saved wheel "Dinner".');
      expect(textOf(submitButton)).toBe('Replace');
    });

    it('previews errors and marks the field invalid', async () => {
      const { input, status, type, store } = await setup();
      await type('\u200B');
      expect(textOf(status)).toBe('Type a name first.');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(status.classList.contains('is-error')).toBe(true);
      await type('x'.repeat(41));
      expect(textOf(status)).toBe('A name can be 40 characters at most.');
      store.clear();
      await type('Dinner');
      expect(textOf(status)).toBe('Add an option to the wheel before saving it.');
    });

    it('saves on submit, empties itself and keeps focus', async () => {
      const { input, status, type, submit, names } = await setup();
      input.focus();
      await type('Dinner');
      expect((await submit()).defaultPrevented).toBe(true);
      expect(textOf(status)).toBe('Saved "Dinner".');
      expect(input.value).toBe('');
      expect(document.activeElement).toBe(input);
      expect(names()).toEqual(['Dinner']);
    });

    it('keeps the text when saving fails', async () => {
      const { input, status, type, submit, names } = await setup();
      storage.failWrites = true;
      await type('Dinner');
      await submit();
      expect(textOf(status)).toBe(
        "Nothing was changed: this browser's storage is blocked or full.",
      );
      expect(input.value).toBe('Dinner');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(names()).toEqual([]);
    });

    it('refuses an 11th wheel', async () => {
      otherTab(...Array.from({ length: 10 }, (_, i) => wheel(`W${String(i)}`, 'a')));
      const { status, type, submit } = await setup();
      await type('More');
      await submit();
      expect(textOf(status)).toBe('You can keep 10 wheels at most. Delete one first.');
    });

    it('refuses once a name another tab has taken, then replaces', async () => {
      const { status, type, submit, submitButton } = await setup();
      await type('dinner');
      otherTab(wheel('Dinner', 'pizza'));
      await submit();
      expect(textOf(status)).toBe('A wheel with that name is already saved. Nothing was changed.');
      expect(readWheels(storage)).toEqual([wheel('Dinner', 'pizza')]);
      expect(textOf(submitButton)).toBe('Replace');

      await submit();
      expect(textOf(status)).toBe('Replaced "dinner". You can undo this.');
    });

    it('ignores the second click of a double-click on Save', async () => {
      const { status, type, click, secondClick, submitButton } = await setup();
      await type('lunch');
      await click(submitButton);
      await secondClick(submitButton);
      expect(textOf(status)).toBe('Saved "lunch".');

      await type('dinner');
      otherTab(wheel('Dinner', 'pizza'));
      await click(submitButton);
      await secondClick(submitButton);
      expect(textOf(status)).toBe('A wheel with that name is already saved. Nothing was changed.');
      expect(readWheels(storage)).toEqual([wheel('Dinner', 'pizza')]);
    });

    it('ignores a held Enter on the field and on the button, and no other key', async () => {
      const { input, submitButton, keydown } = await setup();
      for (const target of [input, submitButton]) {
        expect((await keydown(target, { key: 'Enter' })).defaultPrevented).toBe(false);
        expect((await keydown(target, { key: 'Enter', repeat: true })).defaultPrevented).toBe(true);
      }
      expect((await keydown(input, { key: ' ', repeat: true })).defaultPrevented).toBe(false);
    });

    it('clears on Escape', async () => {
      const { input, status, type, keydown } = await setup();
      await type('half typed');
      await keydown(input, { key: 'Escape' });
      expect(input.value).toBe('');
      expect(textOf(status)).toBe('');
    });

    it('clears the last outcome on typing', async () => {
      const { status, type, submit } = await setup();
      await type('Dinner');
      await submit();
      await type('');
      expect(textOf(status)).toBe('');
    });

    it('shows a hostile name as text', async () => {
      const name = '<img src=x onerror=alert(1)>';
      const { host, type, submit, names } = await setup();
      await type(name);
      await submit();
      expect(names()).toEqual([name]);
      expect(host.querySelector('img')).toBeNull();
    });
  });

  describe('Load', () => {
    it('loads, offers Undo outside the live region and tells the parent', async () => {
      otherTab(wheel('Dinner', 'pizza', 'tacos'));
      const { store, status, click, button, undoButton, loads } = await setup();
      await click(button('Load Dinner'));
      expect(store.options()).toEqual(opts('pizza', 'tacos'));
      expect(textOf(status)).toBe('Loaded "Dinner". You can undo this.');
      expect(status.contains(undoButton())).toBe(false);
      expect(loads()).toBe(1);
      expect(document.activeElement).toBe(button('Load Dinner'));
    });

    it('offers no Undo when nothing changed', async () => {
      otherTab({ name: 'Same', options: defaults });
      const { status, click, button, undoButton } = await setup();
      await click(button('Load Same'));
      expect(textOf(status)).toBe('Loaded "Same".');
      expect(undoButton()).toBeNull();
    });

    it('drops the message and Undo when the undo lapses', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { store, status, click, button, stable, undoButton } = await setup();
      await click(button('Load Dinner'));
      store.add('soup');
      await stable();
      expect(textOf(status)).toBe('');
      expect(undoButton()).toBeNull();
      expect(store.options()).toEqual(opts('pizza', 'soup'));
    });

    it('does nothing for an Undo that lapses before the click lands', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { store, status, click, button, undoButton } = await setup();
      await click(button('Load Dinner'));
      const undo = required(undoButton());
      store.add('soup');
      await click(undo);
      expect(textOf(status)).toBe('');
      expect(store.options()).toEqual(opts('pizza', 'soup'));
    });

    it('focuses the name field when the wheel is gone', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { input, status, click, button, loads, names } = await setup();
      const load = button('Load Dinner');
      otherTab();
      await click(load);
      expect(textOf(status)).toBe('That wheel is no longer saved.');
      expect(input.getAttribute('aria-invalid')).toBe('false');
      expect(document.activeElement).toBe(input);
      expect(names()).toEqual([]);
      expect(loads()).toBe(0);
    });

    it('ignores the second click of a double-click, and hands focus on again', async () => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { store, loads, click, secondClick, button } = await setup();
      await click(button('Load A'));
      await secondClick(button('Load B'));
      expect(store.options()).toEqual(opts('x'));
      expect(loads()).toBe(2);

      otherTab();
      await click(button('Load A'));
      expect(loads()).toBe(2);
    });

    it('keeps focus on Load after a double-click that could not load', async () => {
      otherTab(wheel('A', 'x'));
      const { loads, click, secondClick, button } = await setup();
      storage.failReads = true;
      await click(button('Load A'));
      await secondClick(button('Load A'));
      expect(loads()).toBe(0);
      expect(document.activeElement).toBe(button('Load A'));
    });

    it('loads nothing on a second click alone', async () => {
      otherTab(wheel('A', 'x'));
      const { store, secondClick, button } = await setup();
      await secondClick(button('Load A'));
      expect(store.options()).toEqual(defaults);
    });

    it('stays on Load when it fails', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { status, click, button, loads } = await setup();
      storage.failReads = true;
      await click(button('Load Dinner'));
      expect(textOf(status)).toContain('Nothing was changed');
      expect(document.activeElement).toBe(button('Load Dinner'));
      expect(loads()).toBe(0);
    });
  });

  describe('delete and Undo', () => {
    it('moves focus to Undo, and from Undo to the restored wheel', async () => {
      otherTab(wheel('A', 'x'), wheel('Dinner', 'pizza'));
      const { status, click, button, undoButton, names } = await setup();
      await click(button('Delete saved wheel A'));
      expect(textOf(status)).toBe('Deleted "A". You can undo this.');
      expect(names()).toEqual(['Dinner']);
      expect(document.activeElement).toBe(undoButton());

      await click(undoButton());
      expect(textOf(status)).toBe('Restored "A".');
      expect(names()).toEqual(['Dinner', 'A']);
      expect(document.activeElement).toBe(button('Load A'));
    });

    it('ignores the second click of a double-click on delete, wherever it lands', async () => {
      otherTab(wheel('A', 'x'), wheel('B', 'x'), wheel('C', 'x'));
      const { click, secondClick, button, undoButton, names } = await setup();
      await secondClick(button('Delete saved wheel A'));
      expect(names()).toEqual(['A', 'B', 'C']);
      expect(document.activeElement).toBe(button('Delete saved wheel A'));

      await click(button('Delete saved wheel A'));
      await secondClick(button('Delete saved wheel B'));
      expect(names()).toEqual(['B', 'C']);
      expect(document.activeElement).toBe(undoButton());
      await secondClick(undoButton());
      expect(names()).toEqual(['B', 'C']);
      expect(document.activeElement).toBe(undoButton());
    });

    it('returns to the Load button after undoing a load', async () => {
      otherTab(wheel('A', 'x'), wheel('Dinner', 'pizza'));
      const { store, status, click, button, undoButton } = await setup();
      await click(button('Load Dinner'));
      await click(undoButton());
      expect(textOf(status)).toBe('Your earlier options are back.');
      expect(store.options()).toEqual(defaults);
      expect(document.activeElement).toBe(button('Load Dinner'));
    });

    it('goes to the name field after undoing the load of a wheel that is gone', async () => {
      otherTab(wheel('Dinner', 'pizza'), wheel('Other', 'x'));
      const { input, click, button, undoButton, type, submit } = await setup();
      await click(button('Load Dinner'));
      otherTab();
      // A refused save refreshes the list and keeps the undo.
      await type(' ');
      await submit();
      await click(undoButton());
      expect(document.activeElement).toBe(input);
    });

    it('keeps the row and the focus when a delete fails', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { status, click, button, names } = await setup();
      storage.failWrites = true;
      await click(button('Delete saved wheel Dinner'));
      expect(textOf(status)).toContain('Nothing was changed');
      expect(names()).toEqual(['Dinner']);
      expect(document.activeElement).toBe(button('Delete saved wheel Dinner'));
    });

    it('stays on Undo when the restore is refused', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { status, click, button, undoButton } = await setup();
      await click(button('Delete saved wheel Dinner'));
      otherTab(wheel('dinner', 'soup'));
      await click(undoButton());
      expect(textOf(status)).toBe('A wheel with that name is already saved. Nothing was changed.');
      expect(document.activeElement).toBe(undoButton());
    });

    it('focuses the name field when the replaced wheel is gone', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { input, click, type, submit, undoButton } = await setup();
      await type('Dinner');
      await submit();
      otherTab();
      await click(undoButton());
      expect(document.activeElement).toBe(input);
    });

    it('ignores a held Enter on Load, delete and Undo', async () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { click, button, undoButton, keydown } = await setup();
      await click(button('Load Dinner'));
      for (const target of [
        button('Load Dinner'),
        button('Delete saved wheel Dinner'),
        required(undoButton()),
      ]) {
        expect((await keydown(target, { key: 'Enter' })).defaultPrevented).toBe(false);
        expect((await keydown(target, { key: 'Enter', repeat: true })).defaultPrevented).toBe(true);
      }
    });
  });

  it('disables Load, delete and Undo while spinning, and the form answers', async () => {
    otherTab(wheel('Dinner', 'pizza'), wheel('Lunch', 'soup'));
    const { store, status, click, button, undoButton, stable, type, submit } = await setup();
    await click(button('Delete saved wheel Lunch'));
    store.spin();
    await stable();
    expect(button('Load Dinner').disabled).toBe(true);
    expect(button('Delete saved wheel Dinner').disabled).toBe(true);
    expect(undoButton()?.disabled).toBe(true);
    await type('New');
    await submit();
    expect(textOf(status)).toBe('Wait for the wheel to stop.');
    expect(readWheels(storage)).toEqual([wheel('Dinner', 'pizza')]);
  });

  describe('rename and move', () => {
    const stored = () => readWheels(storage)?.map((item) => item.name);

    async function three() {
      otherTab(wheel('A', 'x'), wheel('B', 'y'), wheel('C', 'z'));
      const view = await setup();
      const field = () => view.host.querySelector<HTMLInputElement>('#wom-rename-input');
      const editStatus = () => textOf(required(view.host.querySelector('#wom-rename-status')));
      const open = (name: string) => view.click(view.button(`Edit saved wheel ${name}`));
      const rename = async (value: string) => {
        required(field()).value = value;
        required(field()).dispatchEvent(new Event('input'));
        await view.stable();
      };
      const enter = async () => {
        required(field()?.form ?? null).dispatchEvent(
          new Event('submit', { cancelable: true, bubbles: true }),
        );
        await view.stable();
      };
      const text = (label: string) =>
        [...view.host.querySelectorAll('button')].find((item) => textOf(item) === label) ?? null;
      document.body.append(view.host);
      return { ...view, field, editStatus, open, rename, enter, text };
    }

    afterEach(() => {
      document.querySelectorAll('body > div').forEach((host) => {
        host.remove();
      });
    });

    it('shows Load, Edit and delete on a row at rest', async () => {
      const { host } = await three();
      const row = required(host.querySelector('.saved-item'));
      expect([...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual([
        'Load A',
        'Edit saved wheel A',
        'Delete saved wheel A',
      ]);
      expect(host.querySelector('#wom-rename-input')).toBeNull();
    });

    it('opens with the name selected, previews, renames and returns to Edit', async () => {
      const { field, editStatus, open, rename, enter, status, names, button } = await three();
      await open('B');
      expect(document.activeElement).toBe(field());
      expect(field()?.value).toBe('B');
      expect([field()?.selectionStart, field()?.selectionEnd]).toEqual([0, 1]);
      expect(editStatus()).toBe('Enter saves, Esc cancels.');
      await rename('Lunch');
      expect(editStatus()).toBe('Press Enter to rename it to "Lunch".');
      await enter();
      expect(names()).toEqual(['A', 'Lunch', 'C']);
      expect(textOf(status)).toBe('Renamed "B" to "Lunch".');
      expect(field()).toBeNull();
      expect(document.activeElement).toBe(button('Edit saved wheel Lunch'));
    });

    it('says nothing when the name is saved unchanged', async () => {
      const { open, enter, status, field } = await three();
      await open('B');
      await enter();
      expect(textOf(status)).toBe('');
      expect(field()).toBeNull();
    });

    it.each([
      ['a', 'A wheel with that name is already saved. Nothing was changed.'],
      [' ', 'Type a name first.'],
      ['x'.repeat(41), 'A name can be 40 characters at most.'],
    ])('previews and refuses %j, keeping the text', async (value, message) => {
      const { field, editStatus, open, rename, enter } = await three();
      await open('B');
      await rename(value);
      expect(editStatus()).toBe(message);
      expect(field()?.getAttribute('aria-invalid')).toBe('true');
      await enter();
      expect(editStatus()).toBe(message);
      expect(field()?.value).toBe(value);
      expect(stored()).toEqual(['A', 'B', 'C']);
    });

    it('shows a failed write in the row until the text changes', async () => {
      const { editStatus, open, rename, enter } = await three();
      await open('B');
      await rename('Lunch');
      storage.failWrites = true;
      await enter();
      expect(editStatus()).toContain('Nothing was changed');
      await rename('Lunch!');
      expect(editStatus()).toBe('Press Enter to rename it to "Lunch!".');
    });

    it('closes and says so when another tab has deleted the wheel', async () => {
      const { field, open, rename, enter, status, names, input } = await three();
      await open('B');
      await rename('Lunch');
      otherTab(wheel('A', 'x'));
      await enter();
      expect(textOf(status)).toBe('That wheel is no longer saved.');
      expect(names()).toEqual(['A']);
      expect(field()).toBeNull();
      expect(document.activeElement).toBe(input);
    });

    it('cancels with the button or Escape, back to Edit', async () => {
      const { field, open, rename, click, keydown, text, button, names } = await three();
      await open('B');
      await rename('Lunch');
      await click(text('Cancel'));
      expect(field()).toBeNull();
      expect(document.activeElement).toBe(button('Edit saved wheel B'));
      await open('C');
      expect(field()?.value).toBe('C');
      await keydown(required(field()), { key: 'Escape' });
      expect(field()).toBeNull();
      expect(document.activeElement).toBe(button('Edit saved wheel C'));
      expect(names()).toEqual(['A', 'B', 'C']);
    });

    it('ignores the second click of a double-click on Edit and Cancel, and a held Enter', async () => {
      const { field, open, secondClick, button, text, keydown } = await three();
      await secondClick(button('Edit saved wheel A'));
      expect(field()).toBeNull();
      expect(
        (await keydown(button('Edit saved wheel A'), { key: 'Enter', repeat: true }))
          .defaultPrevented,
      ).toBe(true);
      await open('A');
      await secondClick(text('Cancel'));
      expect(field()).not.toBeNull();
      expect(
        (await keydown(required(field()), { key: 'Enter', repeat: true })).defaultPrevented,
      ).toBe(true);
    });

    it('moves, with focus following the button and crossing over at an end', async () => {
      const { field, open, click, button, status } = await three();
      await open('B');
      expect(button('Move up saved wheel B').disabled).toBe(false);
      await click(button('Move up saved wheel B'));
      expect(textOf(status)).toBe('Moved "B" to position 1 of 3.');
      expect(button('Move up saved wheel B').disabled).toBe(true);
      expect(document.activeElement).toBe(button('Move down saved wheel B'));
      await click(button('Move down saved wheel B'));
      expect(document.activeElement).toBe(button('Move down saved wheel B'));
      await click(button('Move down saved wheel B'));
      expect(document.activeElement).toBe(button('Move up saved wheel B'));
      await click(button('Move up saved wheel B'));
      expect(document.activeElement).toBe(button('Move up saved wheel B'));
      expect(stored()).toEqual(['A', 'B', 'C']);
      expect(field()).not.toBeNull();
    });

    it('keeps the row open when a move fails', async () => {
      const { field, open, click, button, status } = await three();
      await open('B');
      storage.failWrites = true;
      await click(button('Move up saved wheel B'));
      expect(textOf(status)).toContain('Nothing was changed');
      expect(field()).not.toBeNull();
    });

    it('does not move on to Spin when a second click lands on Load after a move', async () => {
      const { open, click, secondClick, button, loads } = await three();
      await open('B');
      await click(button('Move up saved wheel B'));
      await secondClick(button('Load A'));
      expect(loads()).toBe(0);
    });

    it('returns to the right Load button after an undo while another row is open', async () => {
      const { open, click, button, undoButton } = await three();
      await click(button('Load C'));
      await open('A');
      await click(undoButton());
      expect(document.activeElement).toBe(button('Load C'));
    });

    it('disables Move while spinning, and Save name answers', async () => {
      const { store, open, rename, enter, editStatus, button, stable } = await three();
      await open('B');
      await rename('Lunch');
      store.spin();
      await stable();
      expect(button('Move up saved wheel B').disabled).toBe(true);
      expect(button('Move down saved wheel B').disabled).toBe(true);
      await enter();
      expect(editStatus()).toBe('Wait for the wheel to stop.');
    });
  });

  it.each(['submit', 'Escape'])(
    'empties the name field when typing and %s happen within one frame',
    async (how) => {
      const { input, stable } = await setup();
      input.value = 'Dinner';
      input.dispatchEvent(new Event('input'));
      if (how === 'submit') {
        required(input.form).dispatchEvent(new Event('submit', { cancelable: true }));
      } else {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      }
      await stable();
      expect(input.value).toBe('');
    },
  );
});
