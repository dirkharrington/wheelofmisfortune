import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { EN } from '../i18n/en';
import { ES } from '../i18n/es';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { required, textOf } from '../testing/dom';
import { FakePlatform } from '../testing/fake-platform';
import { labelsOf, opts } from '../testing/options';
import { WheelStore } from '../wheel/wheel.store';
import { OptionList } from './option-list';

describe('OptionList', () => {
  let platform: FakePlatform;

  async function setup(input = 'pizza, tacos x2, soup') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const store = TestBed.inject(WheelStore);
    store.clear();
    store.add(input);
    const fixture = TestBed.createComponent(OptionList);
    let needsFocus = 0;
    fixture.componentInstance.needsFocus.subscribe(() => (needsFocus += 1));
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);

    const find = (selector: string) => host.querySelector<HTMLElement>(selector);
    const editButton = (label: string) => find(`[aria-label="Edit ${label}"]`);
    const field = () => host.querySelector<HTMLInputElement>('.option-edit input');
    const status = () => textOf(required(find('#wom-edit-status')));
    const panelStatus = () => textOf(required(find('.options-status')));
    const text = (label: string) =>
      [...host.querySelectorAll('button')].find((button) => textOf(button) === label) ?? null;

    async function click(element: Element | null, detail = 1) {
      required(element).dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail }),
      );
      await fixture.whenStable();
    }

    async function type(value: string) {
      required(field()).value = value;
      required(field()).dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }

    async function enter() {
      const event = new Event('submit', { cancelable: true, bubbles: true });
      required(find('.option-edit')).dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    async function key(element: Element | null, init: KeyboardEventInit) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      required(element).dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    return {
      ...{ fixture, host, store, find, editButton, field, status, panelStatus, text },
      ...{ click, type, enter, key },
      needsFocus: () => needsFocus,
    };
  }

  beforeEach(() => {
    platform = new FakePlatform();
    document.body.replaceChildren();
  });

  it('opens a row with what to type to get the option, selected', async () => {
    const { editButton, field, status, click } = await setup();
    await click(editButton('tacos'));
    expect(field()?.value).toBe('tacos x2');
    expect(document.activeElement).toBe(field());
    expect(field()?.selectionEnd).toBe('tacos x2'.length);
    expect(status()).toBe('Enter saves, Esc cancels.');
    expect(editButton('tacos')).toBeNull();
  });

  it('saves in place on Enter and returns focus to the row', async () => {
    const { store, editButton, field, status, panelStatus, click, type, enter } = await setup();
    await click(editButton('tacos'));
    await type('nachos x3');
    expect(status()).toBe('Press Enter to save nachos (weight 3).');
    expect((await enter()).defaultPrevented).toBe(true);

    expect(labelsOf(store.options())).toEqual(['pizza', 'nachos', 'soup']);
    expect(store.options()[1]?.weight).toBe(3);
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(editButton('nachos'));
    expect(panelStatus()).toBe('Saved "nachos" (weight 3).');
  });

  it('says nothing and keeps the undo when nothing was changed', async () => {
    const { store, editButton, panelStatus, click, enter } = await setup();
    store.remove('soup');
    await click(editButton('tacos'));
    await enter();
    expect(store.canUndoOptions()).toBe(true);
    expect(panelStatus()).toBe('');
    expect(document.activeElement).toBe(editButton('tacos'));
  });

  it.each([
    [
      'Esc',
      async (app: Awaited<ReturnType<typeof setup>>) => {
        const event = await app.key(app.field(), { key: 'Escape' });
        expect(event.defaultPrevented).toBe(true);
      },
    ],
    ['Cancel', (app: Awaited<ReturnType<typeof setup>>) => app.click(app.text('Cancel'))],
  ])('leaves the option alone on %s and returns focus', async (_, cancel) => {
    const app = await setup();
    await app.click(app.editButton('tacos'));
    await app.type('nachos');
    await cancel(app);
    expect(app.field()).toBeNull();
    expect(labelsOf(app.store.options())).toEqual(['pizza', 'tacos', 'soup']);
    expect(document.activeElement).toBe(app.editButton('tacos'));
  });

  it('shows why the text is refused, and keeps the field open', async () => {
    const { store, editButton, field, status, click, type, enter } = await setup();
    await click(editButton('tacos'));
    await type('Pizza');
    expect(status()).toBe('That option is already on the wheel.');
    expect(field()?.getAttribute('aria-invalid')).toBe('true');
    await enter();
    expect(field()?.value).toBe('Pizza');
    await type('a, b');
    expect(status()).toBe("Change one option at a time: a name can't have a comma.");
    expect(labelsOf(store.options())).toEqual(['pizza', 'tacos', 'soup']);
  });

  it('drops the refusal once Undo has brought the option back', async () => {
    const { fixture, store, editButton, status, click, type, enter, text } = await setup();
    await click(editButton('pizza'));
    await type('pizza night');
    store.remove('pizza');
    await fixture.whenStable();
    await enter();
    expect(status()).toBe('That option is no longer on the wheel.');

    await click(text('Undo'));
    expect(status()).toBe('Press Enter to save pizza night.');
  });

  it('keeps the text when Enter comes while the wheel spins', async () => {
    const { fixture, store, editButton, field, status, click, type, enter } = await setup();
    store.spin();
    await fixture.whenStable();
    await click(editButton('tacos'));
    await type('nachos');
    await enter();
    expect(status()).toBe('Wait for the wheel to stop.');
    expect(field()?.value).toBe('nachos');
    await type('nachos!');
    expect(status()).toBe('Press Enter to save nachos!.');
  });

  it('keeps the text, and changes no other row, when a spin removes the option', async () => {
    const { fixture, store, editButton, field, status, click, type, enter, text, needsFocus } =
      await setup();
    store.setEliminate(true);
    await click(editButton('pizza'));
    await type('pizza night');
    store.spin();
    platform.flushTimers();
    await fixture.whenStable();

    expect(labelsOf(store.options())).toEqual(['tacos', 'soup']);
    expect(field()?.value).toBe('pizza night');
    expect(status()).toBe('That option is no longer on the wheel.');
    await enter();
    expect(labelsOf(store.options())).toEqual(['tacos', 'soup']);

    await click(text('Cancel'));
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(text('Clear all'));
    expect(needsFocus()).toBe(0);
  });

  it.each([
    ['there is nothing left', false],
    ['the wheel spins', true],
  ])('hands focus to the parent when the row has gone and %s', async (_, spin) => {
    const { fixture, store, editButton, click, text, needsFocus } = await setup();
    await click(editButton('pizza'));
    store.replaceOptions(spin ? opts('a', 'b') : []);
    if (spin) store.spin();
    await fixture.whenStable();
    await click(text('Cancel'));
    expect(needsFocus()).toBe(1);
  });

  it('edits one row at a time, and closes it on Clear all', async () => {
    const { host, editButton, field, click, text } = await setup();
    await click(editButton('pizza'));
    await click(editButton('soup'));
    expect(host.querySelectorAll('.option-edit')).toHaveLength(1);
    expect(field()?.value).toBe('soup');
    await click(text('Clear all'));
    expect(field()).toBeNull();
  });

  it('ignores a second click on Edit and Cancel, and on Save', async () => {
    const { editButton, field, click, text } = await setup();
    await click(editButton('pizza'), 2);
    expect(field()).toBeNull();
    await click(editButton('pizza'));
    await click(text('Cancel'), 2);
    expect(field()).not.toBeNull();
    const save = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 });
    required(text('Save')).dispatchEvent(save);
    expect(save.defaultPrevented).toBe(true);
  });

  it('pauses and resumes from the edit view, keeping what was typed', async () => {
    const { store, host, editButton, field, panelStatus, click, type, text } = await setup();
    await click(editButton('tacos'));
    await type('half typed');
    await click(text('Pause'));
    expect(store.options()[1]?.paused).toBe(true);
    expect(field()?.value).toBe('half typed');
    expect(document.activeElement).toBe(text('Resume'));
    expect(panelStatus()).toBe('Paused "tacos".');

    await click(text('Resume'), 2);
    expect(store.options()[1]?.paused).toBe(true);
    await click(text('Cancel'));
    const describedBy = required(editButton('tacos')).getAttribute('aria-describedby');
    expect(textOf(required(host.querySelector(`#${String(describedBy)}`)))).toBe('Paused');
    expect(editButton('pizza')?.getAttribute('aria-describedby')).toBeNull();
    expect(host.querySelectorAll('.option.is-paused')).toHaveLength(1);

    await click(editButton('tacos'));
    await click(text('Resume'));
    expect(store.options()[1]?.paused).toBe(false);
    expect(panelStatus()).toBe('Resumed "tacos".');
  });

  it('keeps a paused option paused when its name is edited', async () => {
    const { store, editButton, click, type, enter, panelStatus } = await setup();
    store.setPaused('tacos', true);
    await click(editButton('tacos'));
    await type('nachos');
    await enter();
    expect(store.options()[1]).toEqual({ label: 'nachos', weight: 1, paused: true });
    expect(panelStatus()).toBe('Saved "nachos".');
  });

  it('cannot pause while the wheel spins, or an option that has gone', async () => {
    const { fixture, store, editButton, click, text } = await setup();
    await click(editButton('tacos'));
    store.spin();
    await fixture.whenStable();
    expect(required(text('Pause')).disabled).toBe(true);
    platform.flushTimers();
    store.replaceOptions([]);
    await fixture.whenStable();
    expect(text('Pause')).toBeNull();
  });

  it('moves the open row, says where it went, and keeps focus on a Move button', async () => {
    const { store, editButton, field, panelStatus, click, type, text } = await setup();
    await click(editButton('pizza'));
    await type('half typed');
    expect(required(text('Move up')).disabled).toBe(true);
    await click(text('Move down'));
    expect(labelsOf(store.options())).toEqual(['tacos', 'pizza', 'soup']);
    expect(panelStatus()).toBe('Moved "pizza" to position 2 of 3.');
    expect(document.activeElement).toBe(text('Move down'));
    expect(field()?.value).toBe('half typed');

    // A second click in quick succession moves it again; at the end, focus goes to the other button.
    await click(text('Move down'), 2);
    expect(labelsOf(store.options())).toEqual(['tacos', 'soup', 'pizza']);
    expect(document.activeElement).toBe(text('Move up'));
    await click(text('Move up'));
    expect(document.activeElement).toBe(text('Move up'));
    await click(text('Move up'));
    expect(document.activeElement).toBe(text('Move down'));
    expect(panelStatus()).toBe('Moved "pizza" to position 1 of 3.');
  });

  it.each([
    ['Sort A to Z', 'Sorted A to Z.', ['pizza', 'soup', 'tacos']],
    ['Shuffle', 'Shuffled the options.', ['soup', 'tacos', 'pizza']],
  ])('%s can be undone, with focus back on it', async (name, done, order) => {
    const { store, panelStatus, click, text } = await setup();
    await click(text(name));
    expect(labelsOf(store.options())).toEqual(order);
    expect(panelStatus()).toBe(`${done} You can undo this.`);
    expect(document.activeElement).toBe(text(name));

    // A double-click's second click would replace the undo with one for the new order.
    await click(text(name), 2);
    await click(text('Undo'));
    expect(labelsOf(store.options())).toEqual(['pizza', 'tacos', 'soup']);
    expect(document.activeElement).toBe(text(name));
  });

  it('says when sorting or shuffling changed nothing', async () => {
    const { panelStatus, click, text } = await setup('a, b');
    await click(text('Sort A to Z'));
    expect(panelStatus()).toBe('Already sorted.');
    platform.randomValues = [1];
    await click(text('Shuffle'));
    expect(panelStatus()).toBe('The shuffle kept the same order.');
    expect(text('Undo')).toBeNull();
  });

  it('offers no order buttons for one option, and disables them during a spin', async () => {
    const { fixture, store, editButton, click, text } = await setup('a, b');
    await click(editButton('a'));
    store.spin();
    await fixture.whenStable();
    for (const name of ['Sort A to Z', 'Shuffle', 'Move down']) {
      expect(required(text(name)).disabled).toBe(true);
    }
    platform.flushTimers();
    store.remove('b');
    await fixture.whenStable();
    expect(text('Sort A to Z')).toBeNull();
    expect(text('Shuffle')).toBeNull();
    expect(required(text('Move up')).disabled).toBe(true);
    expect(required(text('Move down')).disabled).toBe(true);
  });

  it('ignores a held Enter on Edit and in the field', async () => {
    const { editButton, field, click, key } = await setup();
    const held = { key: 'Enter', repeat: true };
    expect((await key(editButton('pizza'), held)).defaultPrevented).toBe(true);
    await click(editButton('pizza'));
    expect((await key(field(), held)).defaultPrevented).toBe(true);
  });

  it('loads the Spanish "Cena" over the English "Dinner", and Undo leads back to the first list', async () => {
    const { store, find, panelStatus, text, click, fixture } = await setup('pizza, tacos');
    const first = store.options();
    await click(text('Dinner'));
    expect(labelsOf(store.options())).toEqual(EN.starters.dinner.options);

    TestBed.inject(SettingsStore).set({ language: 'es' });
    await fixture.whenStable();
    expect(panelStatus()).toBe('Se carg\u00f3 la ruleta de ejemplo "Cena". Puedes deshacerlo.');
    await click(find('[aria-label="Cena, ruleta de ejemplo"]'));
    expect(labelsOf(store.options())).toEqual(ES.starters.dinner.options);
    await click(text('Deshacer'));
    expect(store.options()).toEqual(first);
  });
});
