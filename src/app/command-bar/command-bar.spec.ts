import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { FakePlatform } from '../testing/fake-platform';
import { required, textOf } from '../testing/dom';
import { WheelStore } from '../wheel/wheel.store';
import { CommandBar } from './command-bar';
import { opts } from '../testing/options';

describe('CommandBar', () => {
  let platform: FakePlatform;

  async function setup() {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const store = TestBed.inject(WheelStore);
    store.clear();
    const fixture = TestBed.createComponent(CommandBar);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = required(element.querySelector('input'));
    const form = required(element.querySelector('form'));
    const status = required(element.querySelector<HTMLElement>('#wom-option-status'));

    async function type(value: string) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }

    async function submit() {
      const event = new Event('submit', { cancelable: true });
      form.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    /** A paste, with the caret or selection where asked. jsdom has no ClipboardEvent, and pastes nothing itself. */
    async function paste(text: string | null, start = input.value.length, end = start) {
      input.setSelectionRange(start, end);
      const event = new Event('paste', { cancelable: true });
      const clipboardData = text === null ? null : { getData: () => text };
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      input.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    return { fixture, store, input, status, type, submit, paste };
  }

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('starts empty with no status', async () => {
    const { input, status } = await setup();
    expect(input.value).toBe('');
    expect(textOf(status)).toBe('');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.hasAttribute('maxlength')).toBe(false);
  });

  it('previews what Enter will add', async () => {
    const { status, type } = await setup();
    await type('pizza, tacos');
    expect(textOf(status)).toBe('Press Enter to add pizza, tacos.');
  });

  it('previews errors and marks the field invalid', async () => {
    const { input, status, type, store } = await setup();
    store.add('pizza');
    await type('Pizza');
    expect(textOf(status)).toBe('That option is already on the wheel.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(status.classList.contains('is-error')).toBe(true);
  });

  it('adds one option on submit, clears the field and says so', async () => {
    const { input, status, type, submit, store } = await setup();
    await type('pizza');
    const event = await submit();
    expect(event.defaultPrevented).toBe(true);
    expect(store.options()).toEqual(opts('pizza'));
    expect(input.value).toBe('');
    expect(textOf(status)).toBe('Added pizza.');
  });

  it('ignores the second click of a double-click on Add', async () => {
    const { fixture, status, type, store } = await setup();
    const add = required(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[type="submit"]'),
    );
    await type('pizza');
    for (const detail of [1, 2]) {
      add.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
      await fixture.whenStable();
    }
    expect(store.options()).toEqual(opts('pizza'));
    expect(textOf(status)).toBe('Added pizza.');
  });

  it('says the weight before and after adding', async () => {
    const { status, type, submit } = await setup();
    await type('dishes x2');
    expect(textOf(status)).toBe('Press Enter to add dishes (weight 2).');
    await type('pizza, dishes x2');
    expect(textOf(status)).toBe('Press Enter to add pizza, dishes (weight 2).');
    await type('dishes x2');
    await submit();
    expect(textOf(status)).toBe('Added dishes (weight 2).');
    await type('trash x11');
    expect(textOf(status)).toBe(
      'A weight goes from 1 to 10. To keep the number in the name, add x1 after it.',
    );
  });

  it('adds several options and counts them', async () => {
    const { status, type, submit, store } = await setup();
    await type('a, b, c');
    await submit();
    expect(store.options()).toEqual(opts('a', 'b', 'c'));
    expect(textOf(status)).toBe('Added 3 options.');
  });

  it('keeps the text and shows the error when adding fails', async () => {
    const { input, status, submit } = await setup();
    await submit();
    expect(textOf(status)).toBe('Type an option first.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('clears the outcome as soon as the user types', async () => {
    const { status, type, submit } = await setup();
    await type('pizza');
    await submit();
    await type('');
    expect(textOf(status)).toBe('');
  });

  it('clears the field on Escape', async () => {
    const { fixture, input, status, type } = await setup();
    await type('half typed');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(textOf(status)).toBe('');
  });

  it('focuses the field on request', async () => {
    const { fixture, input } = await setup();
    fixture.componentInstance.focus();
    expect(document.activeElement).toBe(input);
  });

  describe('pasting', () => {
    it('turns lines into a comma-separated list and skips the blank ones', async () => {
      const { input, status, paste, submit, store } = await setup();
      const event = await paste('pizza\r\n\n  tacos  \rsushi\u2028soup\n');
      expect(event.defaultPrevented).toBe(true);
      expect(input.value).toBe('pizza, tacos, sushi, soup');
      expect(input.selectionStart).toBe(input.value.length);
      expect(textOf(status)).toBe('Press Enter to add pizza, tacos, sushi, soup.');
      await submit();
      expect(store.options()).toEqual(opts('pizza', 'tacos', 'sushi', 'soup'));
    });

    it.each([
      ['pizza', 5, 5, 'pizza, a, b', 11],
      ['pizza, ', 7, 7, 'pizza, a, b', 11],
      ['pizza', 0, 0, 'a, b, pizza', 6],
      [', pizza', 0, 0, 'a, b, pizza', 4],
      ['one two three', 4, 7, 'one , a, b,  three', 12],
      ['old', 0, 3, 'a, b', 4],
    ])('keeps a list apart from "%s" (%i to %i)', async (before, start, end, after, caret) => {
      const { input, type, paste } = await setup();
      await type(before);
      await paste('a\nb', start, end);
      expect(input.value).toBe(after);
      expect(input.selectionStart).toBe(caret);
      expect(input.selectionEnd).toBe(caret);
    });

    it('puts a single copied line where the caret is, without its line break', async () => {
      const { input, type, paste } = await setup();
      await type('pizza ');
      await paste('night\n');
      expect(input.value).toBe('pizza night');
    });

    it.each(['tacos, sushi', '\n\n', ''])('leaves %j to the browser', async (text) => {
      const { input, type, paste } = await setup();
      await type('pizza');
      expect((await paste(text)).defaultPrevented).toBe(false);
      expect(input.value).toBe('pizza');
    });

    it('leaves a paste with no clipboard data to the browser', async () => {
      const { paste } = await setup();
      expect((await paste(null)).defaultPrevented).toBe(false);
    });

    it.each([
      ['one line', 'x'.repeat(2401)],
      ['a list', `${'x'.repeat(1200)}\n${'y'.repeat(1199)}`],
    ])('refuses %s that is too long whole, rather than cut it', async (_, text) => {
      const { input, status, type, paste } = await setup();
      await type('pizza');
      expect((await paste(text)).defaultPrevented).toBe(true);
      expect(input.value).toBe('pizza');
      expect(textOf(status)).toBe(
        "That's too much text at once (2400 characters at most). Nothing was pasted.",
      );
      expect(input.getAttribute('aria-invalid')).toBe('true');
    });

    it('counts the selection that the paste replaces', async () => {
      const { type, paste } = await setup();
      await type('pizza');
      expect((await paste('x'.repeat(2400), 0, 5)).defaultPrevented).toBe(false);
      expect((await paste('x'.repeat(2400), 0, 4)).defaultPrevented).toBe(true);
    });
  });

  it.each(['submit', 'Escape'])(
    'empties the field when typing and %s happen within one frame',
    async (how) => {
      const { fixture, input } = await setup();
      input.value = 'pizza';
      input.dispatchEvent(new Event('input'));
      if (how === 'submit') {
        required(input.form).dispatchEvent(new Event('submit', { cancelable: true }));
      } else {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      }
      await fixture.whenStable();
      expect(input.value).toBe('');
    },
  );
});
