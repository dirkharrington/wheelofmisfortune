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

    return { fixture, store, input, status, type, submit };
  }

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('starts empty with no status', async () => {
    const { input, status } = await setup();
    expect(input.value).toBe('');
    expect(textOf(status)).toBe('');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.getAttribute('maxlength')).toBe('400');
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
});
