import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileText } from '../domain/portable';
import type { SavedWheel } from '../domain/saved-wheel';
import { PLATFORM } from '../platform/platform';
import { defaultState } from '../storage/persisted-state';
import { WHEELS_KEY, readWheels, writeWheels } from '../storage/wheels-storage';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { WheelStore } from '../wheel/wheel.store';
import { SavedWheelsStore } from './saved-wheels.store';
import { opts } from '../testing/options';

const wheel = (name: string, ...labels: string[]): SavedWheel => ({
  name,
  options: opts(...labels),
});
const ten = Array.from({ length: 10 }, (_, i) => wheel(`Wheel ${String(i)}`, 'a', 'b'));
const defaults = defaultState().options;

describe('SavedWheelsStore', () => {
  let platform: FakePlatform;
  let storage: MemoryStorage;

  function create() {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    return { saved: TestBed.inject(SavedWheelsStore), wheels: TestBed.inject(WheelStore) };
  }

  /** What another tab would see, and what it can write behind this one's back. */
  const stored = () => readWheels(storage);
  const otherTab = (...wheels: SavedWheel[]) => writeWheels(storage, wheels);
  const names = (list: readonly SavedWheel[] | null) => list?.map((item) => item.name);

  beforeEach(() => {
    platform = new FakePlatform();
    storage = platform.storage as MemoryStorage;
  });

  it('starts from the stored wheels, with nothing to undo', () => {
    otherTab(wheel('Dinner', 'pizza'));
    const { saved } = create();
    expect(saved.wheels()).toEqual([wheel('Dinner', 'pizza')]);
    expect(saved.unreadable()).toBe(false);
    expect(saved.canUndo()).toBe(false);
    expect(saved.undo()).toBeNull();
  });

  describe('save', () => {
    it('adds the current options under the name, at the end', () => {
      otherTab(wheel('First', 'x'));
      const { saved } = create();
      expect(saved.save('  Chores ', false)).toEqual({ ok: true, action: 'saved', name: 'Chores' });
      expect(stored()).toEqual([wheel('First', 'x'), { name: 'Chores', options: defaults }]);
      expect(saved.wheels()).toEqual(stored());
    });

    it('keeps the place of a replaced wheel and takes the name as typed', () => {
      otherTab(wheel('A', 'x'), wheel('Dinner', 'y'), wheel('C', 'z'));
      const { saved } = create();
      expect(saved.save('dinner', true)).toEqual({ ok: true, action: 'replaced', name: 'dinner' });
      expect(names(stored())).toEqual(['A', 'dinner', 'C']);
      expect(stored()?.[1]?.options).toEqual(defaults);
    });

    it('keeps the wheels another tab saved since this one looked', () => {
      const { saved } = create();
      otherTab(wheel('A', 'x'));
      expect(saved.save('B', false)).toMatchObject({ ok: true });
      expect(names(stored())).toEqual(['A', 'B']);
    });

    it('refuses once when another tab has taken the name, then replaces', () => {
      const { saved } = create();
      otherTab(wheel('Dinner', 'pizza'));
      expect(saved.save('dinner', false)).toEqual({ ok: false, error: 'exists' });
      expect(stored()).toEqual([wheel('Dinner', 'pizza')]);
      expect(saved.wheels()).toEqual(stored());
      expect(saved.save('dinner', true)).toMatchObject({ ok: true, action: 'replaced' });
    });

    it('saves as new when the wheel to replace is gone', () => {
      const { saved } = create();
      expect(saved.save('Dinner', true)).toMatchObject({ ok: true, action: 'saved' });
    });

    it('applies the save rules to the stored list', () => {
      const { saved, wheels } = create();
      otherTab(...ten);
      expect(saved.save('More', false)).toEqual({ ok: false, error: 'full' });
      expect(saved.wheels()).toHaveLength(10);
      expect(saved.save(' ', false)).toEqual({ ok: false, error: 'empty-name' });
      wheels.clear();
      expect(saved.save('Empty', false)).toEqual({ ok: false, error: 'no-options' });
      expect(stored()).toEqual(ten);
    });
  });

  describe('load', () => {
    it('replaces the options and can be undone', () => {
      otherTab(wheel('Dinner', 'pizza', 'tacos'));
      const { saved, wheels } = create();
      expect(saved.load('DINNER')).toEqual({ ok: true, action: 'loaded', name: 'Dinner' });
      expect(wheels.options()).toEqual(opts('pizza', 'tacos'));
      expect(saved.canUndo()).toBe(true);
      expect(saved.undo()).toEqual({ ok: true, action: 'load-undone', name: 'Dinner' });
      expect(wheels.options()).toEqual(defaults);
      expect(saved.canUndo()).toBe(false);
    });

    it('keeps the unsaved options undoable when the same wheel is loaded again', () => {
      otherTab(wheel('Dinner', 'pizza', 'tacos'));
      const { saved, wheels } = create();
      saved.load('Dinner');
      const loaded = wheels.options();
      expect(saved.load('Dinner')).toMatchObject({ ok: true });
      expect(wheels.options()).toBe(loaded);
      saved.undo();
      expect(wheels.options()).toEqual(defaults);
    });

    it('drops any other undo when the options already match', () => {
      const { saved } = create();
      saved.save('Same', false);
      saved.save('Gone', false);
      saved.remove('Gone');
      expect(saved.canUndo()).toBe(true);
      saved.load('Same');
      expect(saved.canUndo()).toBe(false);
    });

    it('treats the same options in another order as a change', () => {
      otherTab({ name: 'Reversed', options: [...defaults].reverse() });
      const { saved, wheels } = create();
      saved.load('Reversed');
      expect(wheels.options()).toEqual([...defaults].reverse());
      expect(saved.canUndo()).toBe(true);
    });

    it('brings back what misfortune mode removed, and the mode stays on', () => {
      const { saved, wheels } = create();
      saved.save('All', false);
      wheels.setEliminate(true);
      wheels.spin();
      platform.flushTimers();
      expect(wheels.options()).toHaveLength(defaults.length - 1);
      saved.load('All');
      expect(wheels.options()).toEqual(defaults);
      expect(wheels.eliminate()).toBe(true);
    });

    it('lapses the undo as soon as the options change', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved, wheels } = create();
      saved.load('Dinner');
      wheels.add('soup');
      wheels.remove('soup');
      expect(saved.canUndo()).toBe(false);
      expect(saved.undo()).toBeNull();
      expect(wheels.options()).toEqual(opts('pizza'));
    });

    it('reports a wheel deleted elsewhere as missing', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved, wheels } = create();
      otherTab();
      expect(saved.load('Dinner')).toEqual({ ok: false, error: 'missing' });
      expect(saved.wheels()).toEqual([]);
      expect(wheels.options()).toEqual(defaults);
    });
  });

  describe('remove', () => {
    it('deletes, and undo saves the wheel again at the end', () => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { saved } = create();
      expect(saved.remove('a')).toEqual({ ok: true, action: 'deleted', name: 'A' });
      expect(names(stored())).toEqual(['B']);
      expect(saved.undo()).toEqual({ ok: true, action: 'restored', name: 'A' });
      expect(stored()).toEqual([wheel('B', 'y'), wheel('A', 'x')]);
      expect(saved.canUndo()).toBe(false);
    });

    it('reports a wheel that is already gone', () => {
      const { saved } = create();
      expect(saved.remove('Dinner')).toEqual({ ok: false, error: 'missing' });
    });

    it('cannot restore over a name another tab has since used', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved } = create();
      saved.remove('Dinner');
      otherTab(wheel('dinner', 'sushi'));
      expect(saved.undo()).toEqual({ ok: false, error: 'exists' });
      expect(stored()).toEqual([wheel('dinner', 'sushi')]);
      expect(saved.canUndo()).toBe(true);
    });

    it('cannot restore into a full list', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved } = create();
      saved.remove('Dinner');
      otherTab(...ten);
      expect(saved.undo()).toEqual({ ok: false, error: 'full' });
      expect(stored()).toEqual(ten);
    });
  });

  describe('undo of a replace', () => {
    function replaced() {
      otherTab(wheel('A', 'x'), wheel('Dinner', 'pizza'), wheel('C', 'z'));
      const created = create();
      created.saved.save('dinner', true);
      return created;
    }

    it('puts the old name and options back in place', () => {
      const { saved } = replaced();
      expect(saved.undo()).toEqual({ ok: true, action: 'restored', name: 'Dinner' });
      expect(stored()).toEqual([wheel('A', 'x'), wheel('Dinner', 'pizza'), wheel('C', 'z')]);
    });

    it.each([
      ['options', wheel('dinner', 'sushi')],
      ['name', { name: 'DINNER', options: defaults }],
    ])('leaves a wheel whose %s another tab changed', (_, theirs) => {
      const { saved } = replaced();
      otherTab(theirs);
      expect(saved.undo()).toEqual({ ok: false, error: 'exists' });
      expect(stored()).toEqual([theirs]);
      expect(saved.canUndo()).toBe(true);
    });

    it('reports a wheel another tab deleted', () => {
      const { saved } = replaced();
      otherTab();
      expect(saved.undo()).toEqual({ ok: false, error: 'missing' });
      expect(stored()).toEqual([]);
    });
  });

  describe('the one undo', () => {
    it('is dropped by saving a new wheel', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved } = create();
      saved.remove('Dinner');
      saved.save('New', false);
      expect(saved.canUndo()).toBe(false);
    });

    it('is kept by a failed action', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved } = create();
      saved.remove('Dinner');
      saved.save('', false);
      saved.load('Nothing');
      saved.remove('Nothing');
      expect(saved.undo()).toMatchObject({ ok: true, action: 'restored' });
    });
  });

  it('changes nothing while the wheel spins', () => {
    otherTab(wheel('Dinner', 'pizza'), wheel('Lunch', 'soup'));
    const { saved, wheels } = create();
    saved.remove('Lunch');
    wheels.spin();
    const refused = { ok: false, error: 'spinning' };
    expect(saved.save('New', false)).toEqual(refused);
    expect(saved.load('Dinner')).toEqual(refused);
    expect(saved.remove('Dinner')).toEqual(refused);
    expect(saved.undo()).toEqual(refused);
    expect(stored()).toEqual([wheel('Dinner', 'pizza')]);
    expect(wheels.options()).toEqual(defaults);
  });

  it('refuses the undo of a load while spinning', () => {
    otherTab(wheel('Dinner', 'pizza', 'soup'));
    const { saved, wheels } = create();
    saved.load('Dinner');
    wheels.spin();
    expect(saved.undo()).toEqual({ ok: false, error: 'spinning' });
    expect(wheels.options()).toEqual(opts('pizza', 'soup'));
  });

  describe('when storage fails', () => {
    const failed = { ok: false, error: 'storage' };

    it('says it cannot be read from the first read on', () => {
      storage.failReads = true;
      const { saved } = create();
      expect(saved.unreadable()).toBe(true);
      expect(saved.wheels()).toEqual([]);
      storage.failReads = false;
      saved.save('Dinner', false);
      expect(saved.unreadable()).toBe(false);
    });

    it('never writes after a failed read, though the write would work', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const before = storage.getItem(WHEELS_KEY);
      const { saved, wheels } = create();
      storage.failReads = true;
      expect(saved.save('New', false)).toEqual(failed);
      expect(saved.save('Dinner', true)).toEqual(failed);
      expect(saved.load('Dinner')).toEqual(failed);
      expect(saved.remove('Dinner')).toEqual(failed);
      expect(saved.unreadable()).toBe(true);
      expect(names(saved.wheels())).toEqual(['Dinner']);
      expect(wheels.options()).toEqual(defaults);
      storage.failReads = false;
      expect(storage.getItem(WHEELS_KEY)).toBe(before);
    });

    it('keeps a pending undo of a delete when it cannot read', () => {
      otherTab(wheel('Dinner', 'pizza'));
      const { saved } = create();
      saved.remove('Dinner');
      storage.failReads = true;
      expect(saved.undo()).toEqual(failed);
      storage.failReads = false;
      expect(stored()).toEqual([]);
      expect(saved.undo()).toMatchObject({ ok: true });
    });

    it('changes nothing when a save, replace, delete or restore cannot be written', () => {
      otherTab(wheel('Dinner', 'pizza'), wheel('Lunch', 'soup'));
      const { saved } = create();
      saved.remove('Lunch');
      const before = storage.getItem(WHEELS_KEY);
      storage.failWrites = true;
      expect(saved.save('New', false)).toEqual(failed);
      expect(saved.save('Dinner', true)).toEqual(failed);
      expect(saved.remove('Dinner')).toEqual(failed);
      expect(saved.undo()).toEqual(failed);
      expect(storage.getItem(WHEELS_KEY)).toBe(before);
      expect(saved.wheels()).toEqual([wheel('Dinner', 'pizza')]);
      storage.failWrites = false;
      expect(saved.undo()).toEqual({ ok: true, action: 'restored', name: 'Lunch' });
    });

    it('works without any storage object', () => {
      platform.storage = null;
      const { saved } = create();
      expect(saved.unreadable()).toBe(true);
      expect(saved.save('Dinner', false)).toEqual(failed);
    });
  });

  it('overwrites stored text that is not a list of wheels', () => {
    storage.setItem(WHEELS_KEY, '{nope');
    const { saved } = create();
    expect(saved.wheels()).toEqual([]);
    expect(saved.unreadable()).toBe(false);
    expect(saved.save('Dinner', false)).toMatchObject({ ok: true });
    expect(names(stored())).toEqual(['Dinner']);
  });

  describe('rename', () => {
    it('keeps the place and the options, and a change another tab made', () => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { saved } = create();
      otherTab(wheel('A', 'x'), wheel('B', 'other'), wheel('C', 'z'));
      expect(saved.rename('a', '  Lunch ')).toEqual({ ok: true, action: 'renamed', name: 'Lunch' });
      expect(stored()).toEqual([wheel('Lunch', 'x'), wheel('B', 'other'), wheel('C', 'z')]);
      expect(saved.wheels()).toEqual(stored());
    });

    it('allows a change of case only, and commas', () => {
      otherTab(wheel('dinner', 'x'));
      const { saved } = create();
      expect(saved.rename('dinner', 'Dinner')).toMatchObject({ ok: true });
      expect(saved.rename('Dinner', 'Fish, chips')).toMatchObject({ ok: true });
      expect(names(stored())).toEqual(['Fish, chips']);
    });

    it.each([
      ['b', 'exists'],
      [' ', 'empty-name'],
      ['x'.repeat(41), 'name-too-long'],
    ])('refuses %j as %s', (input, error) => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { saved } = create();
      expect(saved.rename('A', input)).toEqual({ ok: false, error });
      expect(names(stored())).toEqual(['A', 'B']);
    });

    it('refuses a name another tab has just taken, and reports a wheel it deleted', () => {
      otherTab(wheel('A', 'x'));
      const { saved } = create();
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      expect(saved.rename('A', 'B')).toEqual({ ok: false, error: 'exists' });
      expect(names(saved.wheels())).toEqual(['A', 'B']);
      otherTab(wheel('B', 'y'));
      expect(saved.rename('A', 'C')).toEqual({ ok: false, error: 'missing' });
      expect(names(saved.wheels())).toEqual(['B']);
    });

    it('drops the undo, which the same name again keeps', () => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { saved } = create();
      saved.remove('B');
      expect(saved.rename('A', 'A')).toMatchObject({ ok: true });
      expect(saved.canUndo()).toBe(true);
      saved.rename('A', 'C');
      expect(saved.canUndo()).toBe(false);
    });
  });

  describe('move', () => {
    const three = [wheel('A', 'x'), wheel('B', 'y'), wheel('C', 'z')];

    it("shifts one place in the stored list, another tab's wheels included", () => {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const { saved } = create();
      otherTab(...three);
      expect(saved.move('c', -1)).toEqual({ ok: true, action: 'moved', name: 'C' });
      expect(names(stored())).toEqual(['A', 'C', 'B']);
      expect(saved.move('A', 1)).toMatchObject({ ok: true });
      expect(names(stored())).toEqual(['C', 'A', 'B']);
      expect(saved.wheels()).toEqual(stored());
    });

    it('changes nothing at either end, and keeps the undo', () => {
      otherTab(...three, wheel('D', 'w'));
      const { saved } = create();
      saved.remove('D');
      const writes = vi.spyOn(storage, 'setItem');
      expect(saved.move('A', -1)).toMatchObject({ ok: true });
      expect(saved.move('C', 1)).toMatchObject({ ok: true });
      expect(writes).not.toHaveBeenCalled();
      expect(saved.canUndo()).toBe(true);
      saved.move('A', 1);
      expect(saved.canUndo()).toBe(false);
    });

    it('reports a wheel another tab deleted', () => {
      otherTab(...three);
      const { saved } = create();
      otherTab();
      expect(saved.move('B', 1)).toEqual({ ok: false, error: 'missing' });
      expect(saved.wheels()).toEqual([]);
    });
  });

  describe.each([
    ['rename', (saved: SavedWheelsStore) => saved.rename('A', 'C')],
    ['move', (saved: SavedWheelsStore) => saved.move('A', 1)],
  ])('%s', (_, change) => {
    function withTwo() {
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      return create();
    }

    it.each(['failReads', 'failWrites'] as const)('changes nothing when %s', (failure) => {
      const { saved } = withTwo();
      storage[failure] = true;
      expect(change(saved)).toEqual({ ok: false, error: 'storage' });
      storage[failure] = false;
      expect(names(stored())).toEqual(['A', 'B']);
    });

    it('waits for the wheel to stop', () => {
      const { saved, wheels } = withTwo();
      wheels.spin();
      expect(change(saved)).toEqual({ ok: false, error: 'spinning' });
      expect(names(stored())).toEqual(['A', 'B']);
    });
  });

  describe('export', () => {
    it("writes every stored wheel, another tab's included", () => {
      const { saved } = create();
      otherTab(wheel('A', 'x'), wheel('B', 'y'));
      const result = saved.exportText();
      expect(result.ok && readFileText(result.text)).toEqual({
        ok: true,
        wheels: [wheel('A', 'x'), wheel('B', 'y')],
      });
    });

    it('says when there is nothing, or nothing can be read', () => {
      const { saved } = create();
      expect(saved.exportText()).toEqual({ ok: false, error: 'missing' });
      storage.failReads = true;
      expect(saved.exportText()).toEqual({ ok: false, error: 'storage' });
    });

    it('names the wheel with a label that cannot be shared', () => {
      otherTab(wheel('Dinner', 'piz\u200Bza'));
      const { saved } = create();
      expect(saved.exportText()).toEqual({ ok: false, error: 'hidden-label', wheel: 'Dinner' });
    });
  });

  describe('import', () => {
    const incoming = [wheel('Dinner', 'sushi'), wheel('New', 'n')];
    const before = [wheel('A', 'x'), wheel('Dinner', 'pizza')];
    const after = [wheel('A', 'x'), wheel('Dinner', 'sushi'), wheel('New', 'n')];

    function ready() {
      otherTab(...before);
      return create();
    }

    it('plans on what is stored, and merges it', () => {
      const { saved } = create();
      otherTab(...before);
      expect(saved.planImport(incoming)).toMatchObject({ added: ['New'], replaced: ['Dinner'] });
      expect(saved.importWheels(incoming, [wheel('Dinner', 'pizza')])).toEqual({
        ok: true,
        action: 'imported',
        name: '',
      });
      expect(stored()).toEqual(after);
      expect(saved.wheels()).toEqual(after);
    });

    it.each([
      ['has changed', [wheel('Dinner', 'curry')]],
      ['has another name', [wheel('DINNER', 'pizza')]],
      ['appeared', [wheel('Dinner', 'pizza'), wheel('New', 'theirs')]],
    ])('writes nothing when a wheel it would replace %s since the preview', (_, theirs) => {
      const { saved } = ready();
      otherTab(...theirs);
      const writes = vi.spyOn(storage, 'setItem');
      expect(saved.importWheels(incoming, [wheel('Dinner', 'pizza')])).toEqual({
        ok: false,
        error: 'exists',
      });
      expect(writes).not.toHaveBeenCalled();
      expect(stored()).toEqual(theirs);
    });

    it('keeps a wheel another tab added since the preview', () => {
      const { saved } = ready();
      otherTab(...before, wheel('Theirs', 't'));
      expect(saved.importWheels(incoming, [wheel('Dinner', 'pizza')])).toMatchObject({ ok: true });
      expect(names(stored())).toEqual(['A', 'Dinner', 'Theirs', 'New']);
    });

    it('writes nothing when the list would pass ten', () => {
      const { saved } = ready();
      otherTab(...ten);
      expect(saved.importWheels(incoming, [])).toEqual({ ok: false, error: 'full' });
      expect(stored()).toEqual(ten);
    });

    it.each(['failReads', 'failWrites'] as const)('writes nothing when %s', (failure) => {
      const { saved } = ready();
      storage[failure] = true;
      expect(saved.importWheels(incoming, [wheel('Dinner', 'pizza')])).toEqual({
        ok: false,
        error: 'storage',
      });
      storage[failure] = false;
      expect(stored()).toEqual(before);
      expect(saved.canUndo()).toBe(false);
    });

    it('cannot plan on storage that cannot be read', () => {
      const { saved } = ready();
      storage.failReads = true;
      expect(saved.planImport(incoming)).toEqual({ ok: false, error: 'storage' });
    });

    it('waits for the wheel to stop', () => {
      const { saved, wheels } = ready();
      wheels.spin();
      expect(saved.importWheels(incoming, [])).toEqual({ ok: false, error: 'spinning' });
    });

    it('writes nothing and keeps the undo when every wheel is already saved', () => {
      const { saved } = ready();
      saved.remove('A');
      const writes = vi.spyOn(storage, 'setItem');
      expect(saved.importWheels([wheel('Dinner', 'pizza')], [])).toMatchObject({ ok: true });
      expect(writes).not.toHaveBeenCalled();
      expect(saved.undo()).toMatchObject({ action: 'restored' });
    });

    it('is taken back by one undo', () => {
      const { saved } = ready();
      saved.importWheels(incoming, before);
      expect(saved.undo()).toEqual({ ok: true, action: 'import-undone', name: '' });
      expect(stored()).toEqual(before);
      expect(saved.canUndo()).toBe(false);
    });

    it.each([
      ['added', [...after, wheel('Theirs', 't')]],
      ['changed', [wheel('A', 'x'), wheel('Dinner', 'sushi'), wheel('New', 'theirs')]],
      ['moved', [wheel('Dinner', 'sushi'), wheel('A', 'x'), wheel('New', 'n')]],
    ])('is not undone once another tab has %s a wheel', (_, theirs) => {
      const { saved } = ready();
      saved.importWheels(incoming, before);
      otherTab(...theirs);
      expect(saved.undo()).toEqual({ ok: false, error: 'exists' });
      expect(stored()).toEqual(theirs);
    });

    it('stays undoable when the undo cannot be written', () => {
      const { saved } = ready();
      saved.importWheels(incoming, before);
      storage.failWrites = true;
      expect(saved.undo()).toEqual({ ok: false, error: 'storage' });
      expect(saved.canUndo()).toBe(true);
    });
  });
});
