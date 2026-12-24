import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFileText } from '../domain/portable';
import type { SavedWheel } from '../domain/saved-wheel';
import type { FileText } from '../platform/platform';
import { PLATFORM } from '../platform/platform';
import { defaultState } from '../storage/persisted-state';
import { readWheels, writeWheels } from '../storage/wheels-storage';
import { required, textOf } from '../testing/dom';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { WheelStore } from '../wheel/wheel.store';
import { SavedWheels } from './saved-wheels';
import { opts } from '../testing/options';
import { EN } from '../i18n/en';

const wheel = (name: string, ...labels: string[]): SavedWheel => ({
  name,
  options: opts(...labels),
});
const defaults = defaultState(EN.samples).options;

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

  describe('wheel files', () => {
    const json = (...wheels: SavedWheel[]) => {
      const result = writeFileText(wheels);
      return result.ok ? result.text : '';
    };

    async function files(...stored: SavedWheel[]) {
      if (stored.length > 0) otherTab(...stored);
      const view = await setup();
      document.body.append(view.host);
      const { host, click, stable } = view;
      const byText = (label: string) =>
        [...host.querySelectorAll('button')].find((item) => textOf(item) === label) ?? null;
      const exportButton = () => required(byText('Export wheels'));
      const importButton = () => required(byText('Import from a file'));
      const fileInput = required(host.querySelector<HTMLInputElement>('input[type="file"]'));
      const fileStatus = () => textOf(required(host.querySelector('.file-status')));
      const preview = () => host.querySelector('.import-preview');
      /** As the browser does once a file is picked. */
      async function pick(text: string | null) {
        if (text !== null) platform.fileText = { ok: true, text };
        Object.defineProperty(fileInput, 'files', { configurable: true, value: [new Blob()] });
        fileInput.dispatchEvent(new Event('change'));
        await new Promise((resolve) => setTimeout(resolve));
        await stable();
      }
      const confirm = () => click(byText('Import'));
      return {
        ...view,
        ...{ byText, exportButton, importButton, fileInput, fileStatus, preview, pick, confirm },
      };
    }

    afterEach(() => {
      document.querySelectorAll('body > div').forEach((host) => {
        host.remove();
      });
    });

    describe('export', () => {
      it('saves every wheel to wheels.json and says who can read it', async () => {
        const { click, exportButton, fileStatus } = await files(wheel('A', 'x'), wheel('B', 'y'));
        await click(exportButton());
        expect(platform.savedFiles).toEqual([
          { name: 'wheels.json', text: json(wheel('A', 'x'), wheel('B', 'y')) },
        ]);
        expect(fileStatus()).toBe(
          'Saving 2 wheels to "wheels.json". Anyone who has the file can read it.',
        );
      });

      it('says one wheel in the singular, and ignores a second click', async () => {
        const { click, secondClick, exportButton, fileStatus } = await files(wheel('A', 'x'));
        await click(exportButton());
        await secondClick(exportButton());
        expect(platform.savedFiles).toHaveLength(1);
        expect(fileStatus()).toContain('Saving 1 wheel to');
      });

      it.each([
        ['nothing saved', 'Save a wheel first, then export.'],
        ['blocked storage', "Your saved wheels can't be read, so nothing was exported."],
        ['a browser that cannot', "This browser couldn't save the file."],
        [
          'a hidden label',
          '"Dinner" has an option with a hidden character or nothing to see, so nothing was exported. ' +
            'Load that wheel, edit or remove the option, save it again, then export.',
        ],
      ])('explains %s', async (why, message) => {
        if (why === 'a browser that cannot') platform.savingFails = true;
        const stored =
          why === 'a hidden label'
            ? [wheel('Dinner', 'piz\u200Bza')]
            : why === 'nothing saved'
              ? []
              : [wheel('A', 'x')];
        const { click, exportButton, fileStatus } = await files(...stored);
        if (why === 'blocked storage') storage.failReads = true;
        await click(exportButton());
        expect(fileStatus()).toBe(message);
        expect(platform.savedFiles).toEqual([]);
      });
    });

    it('is fixed by typing a name with a hidden character again under Edit', async () => {
      const view = await files(wheel('Din\u200Bner', 'x'));
      const { click, exportButton, fileStatus, button, host, stable } = view;
      await click(exportButton());
      expect(fileStatus()).toBe(
        'The name of "Din\u200Bner" has a hidden character, so nothing was exported. ' +
          'Choose Edit on that wheel, type its name again, save it, then export.',
      );
      await click(button('Edit saved wheel Din\u200Bner'));
      const field = required(host.querySelector<HTMLInputElement>('#wom-rename-input'));
      field.value = 'Dinner';
      field.dispatchEvent(new Event('input'));
      await stable();
      required(field.form).dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await stable();
      await click(exportButton());
      expect(platform.savedFiles).toEqual([
        { name: 'wheels.json', text: json(wheel('Dinner', 'x')) },
      ]);
    });

    describe('import', () => {
      const dinner: SavedWheel = {
        name: 'Dinner',
        options: [
          { label: 'sushi', weight: 3, paused: false },
          { label: '<b>curry</b>', weight: 1, paused: true },
        ],
      };

      it('opens the file picker from the button, once for a double-click', async () => {
        const { click, secondClick, importButton, fileInput } = await files();
        const open = vi.spyOn(fileInput, 'click');
        await click(importButton());
        await secondClick(importButton());
        expect(open).toHaveBeenCalledOnce();
      });

      it('empties the field after each choice, so that the same file can be chosen again', async () => {
        const { pick, fileInput } = await files();
        const emptied = vi.fn();
        Object.defineProperty(fileInput, 'value', { configurable: true, set: emptied });
        await pick('{}');
        await pick('{}');
        expect(emptied.mock.calls).toEqual([[''], ['']]);
      });

      it('does nothing when the picker is left without a file', async () => {
        const { fileInput, stable, fileStatus } = await files();
        fileInput.dispatchEvent(new Event('change'));
        await stable();
        expect(fileStatus()).toBe('');
      });

      it('shows what would change, with every weight and pause, before anything does', async () => {
        const view = await files(wheel('Dinner', 'pizza'), wheel('Same, old', 's'));
        const { pick, preview, host } = view;
        await pick(json(dinner, wheel('New', 'n'), wheel('Same, old', 's')));
        const text = textOf(required(preview()));
        expect(text).toContain('Replace "Dinner"');
        expect(text).toContain('sushi (weight 3)');
        expect(text).toContain('<b>curry</b> (paused)');
        expect(text).toContain('Add "New"');
        expect(text).toContain('"Same, old" is already saved as it is.');
        expect(preview()?.querySelector('b')).toBeNull();
        expect(document.activeElement).toBe(host.querySelector('.import-title'));
        expect(readWheels(storage)).toEqual([wheel('Dinner', 'pizza'), wheel('Same, old', 's')]);
      });

      it('imports on a yes, focuses Undo, and one Undo takes it back', async () => {
        const { pick, confirm, preview, status, undoButton, importButton, click, fileStatus } =
          await files(wheel('Dinner', 'pizza'));
        await pick(json(dinner, wheel('New', 'n')));
        await confirm();
        expect(readWheels(storage)).toEqual([dinner, wheel('New', 'n')]);
        expect(preview()).toBeNull();
        expect(fileStatus()).toBe('');
        expect(textOf(status)).toBe('Imported: 1 added, 1 replaced. You can undo this.');
        expect(document.activeElement).toBe(undoButton());

        await click(undoButton());
        expect(readWheels(storage)).toEqual([wheel('Dinner', 'pizza')]);
        expect(textOf(status)).toBe('Import undone. Your saved wheels are as they were.');
        expect(document.activeElement).toBe(importButton());
      });

      it('says so when the list has changed since the import', async () => {
        const { pick, confirm, status, undoButton, click } = await files();
        await pick(json(wheel('New', 'n')));
        await confirm();
        otherTab(wheel('New', 'n'), wheel('Theirs', 't'));
        await click(undoButton());
        expect(textOf(status)).toBe(
          "Your saved wheels have changed since the import, so it can't be undone. Nothing was changed.",
        );
        expect(readWheels(storage)).toHaveLength(2);
      });

      it.each([
        ['Cancel', 'button'],
        ['Escape', 'key'],
      ])('changes nothing on %s, and goes back to Import', async (_, how) => {
        const view = await files(wheel('A', 'x'));
        const { pick, click, byText, keydown, preview, host, importButton, fileStatus } = view;
        await pick(json(wheel('New', 'n')));
        if (how === 'button') await click(byText('Cancel'));
        else await keydown(required(host.querySelector('.import-title')), { key: 'Escape' });
        expect(preview()).toBeNull();
        expect(fileStatus()).toBe('Nothing was imported.');
        expect(document.activeElement).toBe(importButton());
        expect(readWheels(storage)).toEqual([wheel('A', 'x')]);
      });

      it('takes no second click or held Enter as an answer', async () => {
        const { pick, secondClick, byText, keydown, preview } = await files();
        await pick(json(wheel('New', 'n')));
        for (const label of ['Import', 'Cancel']) {
          await secondClick(byText(label));
          const held = await keydown(required(byText(label)), { key: 'Enter', repeat: true });
          expect(held.defaultPrevented).toBe(true);
        }
        expect(preview()).not.toBeNull();
        expect(readWheels(storage)).toEqual([]);
      });

      it.each([
        ['{', 'Damaged or cut short'],
        ['{}', "This isn't a Wheel of Misfortune wheel."],
      ])('refuses %j with a reason', async (text, reason) => {
        const { pick, preview, fileStatus, host } = await files(wheel('A', 'x'));
        await pick(text);
        expect(fileStatus()).toContain(`Couldn't import that file. ${reason}`);
        expect(host.querySelector('.file-status')?.classList.contains('is-error')).toBe(true);
        expect(preview()).toBeNull();
        expect(readWheels(storage)).toEqual([wheel('A', 'x')]);
      });

      it.each([
        ['too-large', 'Too big to be a wheel.'],
        ['unreadable', 'Damaged or cut short'],
      ] as const)('explains a file that is %s', async (error, reason) => {
        const { pick, fileStatus } = await files();
        platform.fileText = { ok: false, error };
        await pick(null);
        expect(fileStatus()).toContain(reason);
      });

      it('refuses a file that would pass ten wheels before asking anything', async () => {
        const ten = Array.from({ length: 10 }, (_, i) => wheel(`W${String(i)}`, 'a'));
        const { pick, preview, fileStatus, importButton } = await files(...ten);
        await pick(json(wheel('New', 'n')));
        expect(fileStatus()).toBe(
          'That would make more than 10 saved wheels. Delete some first. Nothing was changed.',
        );
        expect(preview()).toBeNull();
        expect(document.activeElement).toBe(importButton());
      });

      it('says when storage cannot be read', async () => {
        const { pick, preview, fileStatus } = await files();
        storage.failReads = true;
        await pick(json(wheel('New', 'n')));
        expect(fileStatus()).toBe("Your saved wheels can't be read, so nothing was imported.");
        expect(preview()).toBeNull();
      });

      it('asks nothing when every wheel is already saved', async () => {
        const { pick, preview, fileStatus } = await files(wheel('A', 'x'));
        await pick(json(wheel('A', 'x')));
        expect(fileStatus()).toBe(
          'Every wheel in that file is already saved. Nothing was changed.',
        );
        expect(preview()).toBeNull();
      });

      it('shows a new preview when another tab changed what it would replace', async () => {
        const { pick, confirm, preview, fileStatus } = await files(wheel('Dinner', 'pizza'));
        await pick(json(wheel('Dinner', 'sushi')));
        otherTab(wheel('Dinner', 'curry'));
        await confirm();
        expect(readWheels(storage)).toEqual([wheel('Dinner', 'curry')]);
        expect(fileStatus()).toBe(
          'Your saved wheels changed, so nothing was imported. Check this new preview.',
        );
        expect(preview()).not.toBeNull();
        await confirm();
        expect(readWheels(storage)).toEqual([wheel('Dinner', 'sushi')]);
      });

      it('goes back to Import when another tab has already saved them all', async () => {
        const { pick, confirm, preview, fileStatus, importButton } = await files(
          wheel('Dinner', 'pizza'),
        );
        await pick(json(wheel('Dinner', 'sushi')));
        otherTab(wheel('Dinner', 'sushi'));
        await confirm();
        // The list now matches the file, so the import is nothing to do.
        expect(preview()).toBeNull();
        expect(fileStatus()).toContain('Every wheel in that file is already saved.');
        expect(document.activeElement).toBe(importButton());
      });

      it('closes the preview when the new one cannot be made', async () => {
        const { pick, confirm, preview, fileStatus } = await files();
        await pick(json(wheel('New', 'n')));
        otherTab(...Array.from({ length: 10 }, (_, i) => wheel(`W${String(i)}`, 'a')));
        await confirm();
        expect(preview()).toBeNull();
        expect(fileStatus()).toContain('more than 10 saved wheels');
      });

      it('keeps the preview when nothing can be written', async () => {
        const { pick, confirm, preview, fileStatus } = await files();
        await pick(json(wheel('New', 'n')));
        storage.failWrites = true;
        await confirm();
        expect(fileStatus()).toContain('storage is blocked or full');
        expect(preview()).not.toBeNull();
      });

      it('cannot be confirmed while the wheel spins', async () => {
        const { pick, byText, store, stable } = await files();
        await pick(json(wheel('New', 'n')));
        store.spin();
        await stable();
        expect(byText('Import')?.disabled).toBe(true);
      });

      it('shows only the file chosen last when an earlier one is slow', async () => {
        const { pick, preview, stable } = await files();
        const answers: ((value: FileText) => void)[] = [];
        platform.readTextFile = () => new Promise((resolve) => answers.push(resolve));
        await pick(null);
        await pick(null);
        answers[1]?.({ ok: true, text: json(wheel('Second', 's')) });
        answers[0]?.({ ok: true, text: json(wheel('First', 'f')) });
        await new Promise((resolve) => setTimeout(resolve));
        await stable();
        expect(textOf(required(preview()))).toContain('Add "Second"');
        expect(textOf(required(preview()))).not.toContain('First');
      });
    });
  });

  describe('misfortune mode', () => {
    const same = (name: string, eliminate: boolean) => ({ name, options: defaults, eliminate });
    const attached = async (...list: SavedWheel[]) => {
      if (list.length > 0) otherTab(...list);
      return setup();
    };

    it('is named in the list, and describes Load, only for a wheel saved with it on', async () => {
      const { host, button } = await attached(
        same('<a b>', true),
        same('Off', false),
        wheel('None', 'x'),
      );
      expect([...host.querySelectorAll('.saved-mode')].map(textOf)).toEqual(['Misfortune mode on']);
      const id = button('Load <a b>').getAttribute('aria-describedby') ?? '';
      expect(id).toBe('wom-wheel-mode-0');
      expect(textOf(required(host.querySelector(`#${id}`)))).toBe('Misfortune mode on');
      expect(button('Load Off').getAttribute('aria-describedby')).toBeNull();
      expect(button('Load None').getAttribute('aria-describedby')).toBeNull();
    });

    it('is named after a save and a replace only when on', async () => {
      const { store, status, type, submit } = await attached();
      await type('A');
      await submit();
      expect(textOf(status)).toBe('Saved "A".');
      store.setEliminate(true);
      await type('B');
      await submit();
      expect(textOf(status)).toBe('Saved "B", with misfortune mode on.');
      await type('A');
      await submit();
      expect(textOf(status)).toBe('Replaced "A", with misfortune mode on. You can undo this.');
    });

    it('is named after a load that changes it, and after its undo', async () => {
      const { status, click, button, undoButton } = await attached({
        ...wheel('A', 'x'),
        eliminate: true,
      });
      await click(button('Load A'));
      expect(textOf(status)).toBe('Loaded "A". Misfortune mode is now on. You can undo this.');
      await click(undoButton());
      expect(textOf(status)).toBe('Your earlier options are back. Misfortune mode is off again.');
    });

    it('is no longer named once it is changed by hand, while the options can still be undone', async () => {
      const { store, status, click, button, undoButton, stable } = await attached({
        ...wheel('A', 'x'),
        eliminate: true,
      });
      await click(button('Load A'));
      store.setEliminate(false);
      await stable();
      expect(textOf(status)).toBe('Loaded "A". You can undo this.');
      await click(undoButton());
      expect(textOf(status)).toBe('Your earlier options are back.');
    });

    it('is no longer named after an undo either, once it is changed by hand', async () => {
      const { store, status, click, button, undoButton, stable } = await attached(
        { ...wheel('A', 'x'), eliminate: true },
        same('On', true),
      );
      await click(button('Load A'));
      await click(undoButton());
      store.setEliminate(true);
      await stable();
      expect(textOf(status)).toBe('Your earlier options are back.');

      store.setEliminate(false);
      await click(button('Load On'));
      await click(undoButton());
      expect(textOf(status)).toBe('Misfortune mode is off again.');
      store.setEliminate(true);
      await stable();
      expect(textOf(status)).toBe('');
    });

    it('is all that is said when only the mode was loaded and undone', async () => {
      const { store, status, click, button, undoButton } = await attached(same('Off', false));
      store.setEliminate(true);
      await click(button('Load Off'));
      expect(textOf(status)).toBe('Loaded "Off". Misfortune mode is now off. You can undo this.');
      await click(undoButton());
      expect(textOf(status)).toBe('Misfortune mode is on again.');
    });

    it('drops the offer with the Undo when the mode is changed by hand', async () => {
      const { store, status, click, button, undoButton, stable } = await attached(same('On', true));
      await click(button('Load On'));
      store.setEliminate(false);
      await stable();
      expect(undoButton()).toBeNull();
      expect(textOf(status)).toBe('');
    });

    it.each([
      [true, " Misfortune mode isn't part of the file."],
      [false, ''],
    ])('is mentioned on export when on: %j', async (eliminate, more) => {
      const { host, click } = await attached(same('A', eliminate));
      const button = [...host.querySelectorAll('button')].find(
        (item) => textOf(item) === 'Export wheels',
      );
      await click(required(button ?? null));
      expect(textOf(required(host.querySelector('.file-status')))).toBe(
        `Saving 1 wheel to "wheels.json". Anyone who has the file can read it.${more}`,
      );
    });
  });
});
