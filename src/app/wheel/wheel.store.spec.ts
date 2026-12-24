import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { indexAtPointer } from '../domain/wheel-geometry';
import { PLATFORM } from '../platform/platform';
import { SavedWheelsStore } from '../saved-wheels/saved-wheels.store';
import {
  OLD_STORAGE_KEY,
  STORAGE_KEY,
  defaultState,
  parseState,
  readState,
  writeState,
} from '../storage/persisted-state';
import { RESULTS_KEY, parseResults } from '../storage/results-storage';
import { required } from '../testing/dom';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { SPIN_LENGTHS_MS } from '../domain/settings';
import { SettingsStore } from '../settings/settings.store';
import { EXTRA_TURNS, WheelStore } from './wheel.store';
import { labelsOf, opts } from '../testing/options';
import { EN } from '../i18n/en';
import { ES } from '../i18n/es';

describe('WheelStore', () => {
  let platform: FakePlatform;

  function createStore(): WheelStore {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    return TestBed.inject(WheelStore);
  }

  function stored() {
    return required(readState(platform.storage, EN.samples));
  }

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('starts from the defaults when nothing is stored', () => {
    const store = createStore();
    expect(store.options()).toEqual(defaultState(EN.samples).options);
    expect(store.eliminate()).toBe(false);
    expect(store.history()).toEqual([]);
    expect(store.rotation()).toBe(0);
    expect(store.spinDurationMs()).toBe(0);
    expect(store.spinning()).toBe(false);
    expect(store.result()).toBeNull();
    expect(store.canSpin()).toBe(true);
  });

  it('starts from the Spanish samples in Spanish, and leaves them alone on a switch', () => {
    platform.preferredLanguages = ['es-MX'];
    const store = createStore();
    const samples = store.options();
    expect(labelsOf(samples)).toEqual(ES.samples);
    TestBed.inject(SettingsStore).set({ language: 'en' });
    expect(store.options()).toBe(samples);
  });

  it('starts from stored state', () => {
    writeState(platform.storage, {
      options: opts('A', 'B'),
      eliminate: true,
      history: [{ label: 'A', atMs: 5 }],
    });
    const store = createStore();
    expect(store.options()).toEqual(opts('A', 'B'));
    expect(store.eliminate()).toBe(true);
    expect(store.history()).toEqual([{ label: 'A', atMs: 5 }]);
  });

  it('adds options and persists them', () => {
    const store = createStore();
    store.clear();
    expect(store.add('pizza, tacos')).toEqual({ ok: true, options: opts('pizza', 'tacos') });
    expect(store.options()).toEqual(opts('pizza', 'tacos'));
    expect(stored().options).toEqual(opts('pizza', 'tacos'));
  });

  it('adds nothing for invalid input', () => {
    const store = createStore();
    const before = store.options();
    expect(store.add('Do the dishes')).toEqual({ ok: false, error: 'duplicate' });
    expect(store.options()).toBe(before);
  });

  it('removes and clears options', () => {
    const store = createStore();
    store.remove('Do the dishes');
    expect(labelsOf(store.options())).not.toContain('Do the dishes');
    expect(labelsOf(stored().options)).not.toContain('Do the dishes');
    store.clear();
    expect(store.options()).toEqual(opts());
    expect(store.canSpin()).toBe(false);
  });

  it('saves misfortune mode', () => {
    const store = createStore();
    store.setEliminate(true);
    expect(store.eliminate()).toBe(true);
    expect(stored().eliminate).toBe(true);
  });

  it('spins to the drawn winner and records it when the timer fires', () => {
    const store = createStore();
    store.clear();
    store.add('a, b, c, d');
    // randomIndex(4) takes 6 % 4 = 2; randomFraction takes 500 / 1000 = 0.5, so jitter 0.
    platform.randomValues = [6, 500];
    platform.nowMs = 123;

    expect(store.spin()).toBe(true);
    expect(store.spinning()).toBe(true);
    expect(store.canSpin()).toBe(false);
    expect(store.spinDurationMs()).toBe(SPIN_LENGTHS_MS.normal);
    expect(store.rotation()).toBeGreaterThanOrEqual(EXTRA_TURNS * 360);
    expect(indexAtPointer(store.rotation(), [1, 1, 1, 1])).toBe(2);
    expect(platform.timers.map((t) => t.delayMs)).toEqual([SPIN_LENGTHS_MS.normal]);
    expect(store.result()).toBeNull();

    platform.flushTimers();
    expect(store.spinning()).toBe(false);
    expect(store.result()).toBe('c');
    expect(store.history()).toEqual([{ label: 'c', atMs: 123 }]);
    expect(store.options()).toEqual(opts('a', 'b', 'c', 'd'));
    expect(stored().history).toEqual([{ label: 'c', atMs: 123 }]);
  });

  it('draws by weight, turns to the winner, and removes it whatever its weight', () => {
    const store = createStore();
    store.clear();
    store.add('a x2, b x7, c');
    store.setEliminate(true);
    // randomIndex(10) takes 8, which is in b's 2..8; randomFraction takes 500, so no jitter.
    platform.randomValues = [8, 500];
    store.spin();
    expect(indexAtPointer(store.rotation(), [2, 7, 1])).toBe(1);
    platform.flushTimers();
    expect(store.result()).toBe('b');
    expect(labelsOf(store.options())).toEqual(['a', 'c']);
  });

  it('removes the winner in misfortune mode', () => {
    const store = createStore();
    store.clear();
    store.add('a, b, c');
    store.setEliminate(true);
    platform.randomValues = [1];
    store.spin();
    platform.flushTimers();
    expect(store.result()).toBe('b');
    expect(store.options()).toEqual(opts('a', 'c'));
    expect(stored().options).toEqual(opts('a', 'c'));
  });

  it('skips the animation with reduced motion', () => {
    platform.reducedMotion = true;
    const store = createStore();
    store.spin();
    expect(store.spinDurationMs()).toBe(0);
    expect(platform.timers.map((t) => t.delayMs)).toEqual([0]);
  });

  describe('spin length', () => {
    it.each(['none', 'short', 'normal', 'long'] as const)('turns for the chosen %s', (length) => {
      const store = createStore();
      TestBed.inject(SettingsStore).set({ spinLength: length });
      store.spin();
      expect(store.spinDurationMs()).toBe(SPIN_LENGTHS_MS[length]);
      expect(platform.timers.map((t) => t.delayMs)).toEqual([SPIN_LENGTHS_MS[length]]);
    });

    it('is zero with reduced motion whatever is chosen', () => {
      platform.reducedMotion = true;
      const store = createStore();
      TestBed.inject(SettingsStore).set({ spinLength: 'long' });
      store.spin();
      expect(store.spinDurationMs()).toBe(0);
      expect(platform.timers.map((t) => t.delayMs)).toEqual([0]);
    });

    it('applies a change during a spin to the next one only', () => {
      const store = createStore();
      store.spin();
      const rotation = store.rotation();
      TestBed.inject(SettingsStore).set({ spinLength: 'short' });
      expect(store.spinDurationMs()).toBe(SPIN_LENGTHS_MS.normal);
      expect(store.rotation()).toBe(rotation);
      expect(platform.timers).toHaveLength(1);
      platform.flushTimers();
      store.spin();
      expect(store.spinDurationMs()).toBe(SPIN_LENGTHS_MS.short);
    });
  });

  describe('skipping a spin', () => {
    function spinToC(): WheelStore {
      const store = createStore();
      store.clear();
      store.add('a, b, c, d');
      store.setEliminate(true);
      // randomIndex(4) takes 6 % 4 = 2, so c.
      platform.randomValues = [6, 500];
      platform.nowMs = 9;
      store.spin();
      return store;
    }

    it('ends on the winner already drawn, once, and the timer never fires again', () => {
      const store = spinToC();
      const rotation = store.rotation();
      // Anything drawn now would be another option.
      platform.randomValues = [1, 0];

      expect(store.skipSpin()).toBe(true);
      expect(store.spinning()).toBe(false);
      expect(store.spinDurationMs()).toBe(0);
      expect(store.rotation()).toBe(rotation);
      expect(store.result()).toBe('c');
      expect(store.history()).toEqual([{ label: 'c', atMs: 9 }]);
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'd']);
      expect(stored().history).toEqual([{ label: 'c', atMs: 9 }]);
      expect(platform.timers.map((t) => t.cancelled)).toEqual([true]);

      platform.flushTimers();
      expect(store.history()).toHaveLength(1);
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'd']);
    });

    it('does nothing when the wheel is not spinning', () => {
      const store = spinToC();
      store.skipSpin();
      expect(store.skipSpin()).toBe(false);
      expect(store.history()).toHaveLength(1);
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'd']);
    });

    it('lets the next spin animate again', () => {
      const store = spinToC();
      store.skipSpin();
      store.spin();
      expect(store.spinDurationMs()).toBe(SPIN_LENGTHS_MS.normal);
    });
  });

  it('keeps the newest 100 results, and clears, restores and stores all of them', () => {
    const store = createStore();
    const spin = (atMs: number) => {
      platform.nowMs = atMs;
      store.spin();
      platform.flushTimers();
    };
    const key = () => platform.storage?.getItem(RESULTS_KEY) ?? null;
    const recent = () => parseState(platform.storage?.getItem(STORAGE_KEY) ?? null, []).history;
    for (let i = 0; i < 101; i += 1) spin(i);
    const history = store.history();
    expect(history).toHaveLength(100);
    expect(history[0]?.atMs).toBe(100);
    expect(recent()).toEqual(history.slice(0, 10));
    expect(parseResults(key())).toEqual(history);

    store.clearHistory();
    expect(store.history()).toEqual([]);
    expect(recent()).toEqual([]);
    expect(key()).toBeNull();

    expect(store.undoHistory()).toBe(true);
    expect(store.history()).toEqual(history);
    expect(recent()).toEqual(history.slice(0, 10));
    expect(parseResults(key())).toEqual(history);

    store.clearHistory();
    spin(200);
    expect(store.canUndoHistory()).toBe(false);
    expect(store.undoHistory()).toBe(false);
    expect(store.history()).toHaveLength(1);
  });

  it('replaces the options, clearing the result and keeping everything else', () => {
    const store = createStore();
    store.setEliminate(true);
    store.spin();
    platform.flushTimers();
    const rotation = store.rotation();
    const history = store.history();

    expect(store.replaceOptions(opts('x', 'y'))).toBe(true);
    expect(store.options()).toEqual(opts('x', 'y'));
    expect(store.result()).toBeNull();
    expect(store.eliminate()).toBe(true);
    expect(store.rotation()).toBe(rotation);
    expect(store.history()).toBe(history);
    expect(stored().options).toEqual(opts('x', 'y'));
  });

  it('does not replace the options while spinning', () => {
    const store = createStore();
    store.spin();
    expect(store.replaceOptions(opts('x'))).toBe(false);
    expect(store.options()).toEqual(defaultState(EN.samples).options);
  });

  it('ignores changes while spinning', () => {
    const store = createStore();
    store.spin();
    expect(store.spin()).toBe(false);
    expect(store.add('new one')).toEqual({ ok: false, error: 'spinning' });
    store.remove('Do the dishes');
    store.clear();
    expect(store.options()).toEqual(defaultState(EN.samples).options);
  });

  describe('paused options', () => {
    const paused = { label: 'b', weight: 3, paused: true };

    function withPaused(...more: string[]): WheelStore {
      writeState(platform.storage, {
        ...defaultState(EN.samples),
        options: [...opts('a'), paused, ...opts(...more)],
      });
      return createStore();
    }

    it('keeps them in the list and leaves them off the wheel and out of the draw', () => {
      const store = withPaused('c');
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'c']);
      expect(labelsOf(store.active())).toEqual(['a', 'c']);
      store.setEliminate(true);
      platform.randomValues = [1];
      store.spin();
      platform.flushTimers();
      expect(store.result()).toBe('c');
      // The paused one keeps its weight through the write.
      expect(stored().options).toEqual([...opts('a'), paused]);
    });

    it('pauses and resumes in place, and stores it', () => {
      const store = withPaused('c');
      store.setPaused('a', true);
      expect(store.options().map((option) => option.paused)).toEqual([true, true, false]);
      expect(labelsOf(store.active())).toEqual(['c']);
      expect(stored().options[0]?.paused).toBe(true);
      expect(store.canSpin()).toBe(false);
      store.setPaused('b', false);
      expect(store.options()[1]).toEqual({ ...paused, paused: false });
      expect(store.canSpin()).toBe(true);
    });

    it('changes nothing when already so, unknown, or spinning', () => {
      const store = withPaused('c');
      store.remove('c');
      const options = store.options();
      store.setPaused('b', true);
      store.setPaused('nobody', true);
      expect(store.options()).toBe(options);
      expect(store.canUndoOptions()).toBe(true);
      store.undoOptions();
      store.spin();
      store.setPaused('a', true);
      expect(store.active()).toHaveLength(2);
    });

    it('ends the undo, which would otherwise take the pause back', () => {
      const store = withPaused('c', 'd');
      store.remove('d');
      store.setPaused('a', true);
      expect(store.canUndoOptions()).toBe(false);
    });

    it('is never drawn, whatever the draw', () => {
      const store = withPaused('c', 'd');
      for (let draw = 0; draw < 3; draw += 1) {
        platform.randomValues = [draw, 500];
        store.spin();
        platform.flushTimers();
        expect(store.result()).not.toBe('b');
      }
    });

    it('counts for duplicates and for the 24', () => {
      const store = withPaused();
      expect(store.add('B')).toEqual({ ok: false, error: 'duplicate' });
      store.add(Array.from({ length: 22 }, (_, i) => `o${String(i)}`).join(','));
      expect(store.options()).toHaveLength(24);
      expect(store.add('one more')).toEqual({ ok: false, error: 'too-many' });
    });

    it('stays paused through a saved wheel and a reload', () => {
      const store = withPaused('c');
      const saved = TestBed.inject(SavedWheelsStore);
      saved.save('Mine', false);
      store.setPaused('b', false);
      saved.load('Mine');
      expect(store.options()[1]).toEqual(paused);
      saved.undo();
      expect(store.options()[1]?.paused).toBe(false);
      saved.load('Mine');
      TestBed.resetTestingModule();
      expect(createStore().options()[1]).toEqual(paused);
    });

    it('needs two options that are not paused to spin', () => {
      const store = withPaused();
      expect(store.canSpin()).toBe(false);
    });
  });

  it('refuses to spin with fewer than two options', () => {
    const store = createStore();
    store.clear();
    store.add('alone');
    expect(store.spin()).toBe(false);
    expect(platform.timers).toEqual([]);
  });

  it('keeps working when storage fails', () => {
    platform.storage = null;
    const store = createStore();
    store.clear();
    expect(store.add('a, b')).toEqual({ ok: true, options: opts('a', 'b') });
    expect(store.options()).toEqual(opts('a', 'b'));
  });

  it('destroys cleanly when idle', () => {
    const store = createStore();
    TestBed.resetTestingModule();
    expect(store.spinning()).toBe(false);
  });

  it('cancels a running spin when destroyed', () => {
    const store = createStore();
    store.spin();
    TestBed.resetTestingModule();
    expect(platform.timers[0]?.cancelled).toBe(true);
    platform.flushTimers();
    expect(store.result()).toBeNull();
    expect(platform.storage?.getItem(STORAGE_KEY)).toBeNull();
  });

  describe('undo', () => {
    function withOptions(input: string): WheelStore {
      const store = createStore();
      store.clear();
      store.add(input);
      return store;
    }

    it('puts a removed option back in its place, once', () => {
      const store = withOptions('a, b, c');
      expect(store.canUndoOptions()).toBe(false);
      expect(store.undoOptions()).toBe(false);
      store.remove('b');
      expect(store.canUndoOptions()).toBe(true);

      expect(store.undoOptions()).toBe(true);
      expect(store.options()).toEqual(opts('a', 'b', 'c'));
      expect(stored().options).toEqual(opts('a', 'b', 'c'));
      expect(store.canUndoOptions()).toBe(false);
      expect(store.undoOptions()).toBe(false);
    });

    it('puts a cleared list back in order, without the shown result', () => {
      const store = withOptions('c, a, b');
      store.spin();
      platform.flushTimers();
      store.clear();

      expect(store.undoOptions()).toBe(true);
      expect(store.options()).toEqual(opts('c', 'a', 'b'));
      expect(store.result()).toBeNull();
    });

    it('keeps one step: the latest removal', () => {
      const store = withOptions('a, b, c');
      store.remove('a');
      store.remove('b');
      store.undoOptions();
      expect(store.options()).toEqual(opts('b', 'c'));
      expect(store.canUndoOptions()).toBe(false);
    });

    it('keeps the list from before an undoable replace only', () => {
      const store = withOptions('a, b');
      expect(store.replaceOptions(opts('x'), true)).toBe(true);
      expect(store.undoOptions()).toBe(true);
      expect(store.options()).toEqual(opts('a', 'b'));
    });

    it('lapses when the options change in any other way', () => {
      const store = withOptions('a, b, c');
      for (const change of [
        () => store.add('d'),
        () => store.replaceOptions(opts('p', 'q', 'r')),
        () => {
          store.setEliminate(true);
          store.spin();
          platform.flushTimers();
        },
      ]) {
        store.remove(store.options()[0]?.label ?? '');
        expect(store.canUndoOptions()).toBe(true);
        change();
        expect(store.canUndoOptions()).toBe(false);
        expect(store.undoOptions()).toBe(false);
      }
    });

    it('survives a change that leaves the options alone', () => {
      const store = withOptions('a, b, c');
      store.remove('a');
      store.add('b');
      store.setEliminate(false);
      store.spin();
      platform.flushTimers();
      expect(store.canUndoOptions()).toBe(true);
    });

    it('ends with an edit, which keeps the place and is stored', () => {
      const store = withOptions('a, b, c');
      store.remove('c');
      expect(store.edit('a', 'z x2')).toMatchObject({ ok: true });
      expect(labelsOf(store.options())).toEqual(['z', 'b']);
      expect(stored().options[0]).toEqual({ label: 'z', weight: 2, paused: false });
      expect(store.canUndoOptions()).toBe(false);
    });

    it('stays after an edit that changes nothing or is refused', () => {
      const store = withOptions('a, b, c');
      store.remove('c');
      const options = store.options();
      store.edit('a', 'a');
      store.edit('a', 'b');
      expect(store.edit('gone', 'd')).toEqual({ ok: false, error: 'missing' });
      expect(store.options()).toBe(options);
      expect(store.canUndoOptions()).toBe(true);
    });

    it('refuses an edit while the wheel spins', () => {
      const store = withOptions('a, b');
      store.spin();
      expect(store.edit('a', 'z')).toEqual({ ok: false, error: 'spinning' });
      expect(labelsOf(store.options())).toEqual(['a', 'b']);
    });

    it('moves an option one place, ending the undo, but not past either end', () => {
      const store = withOptions('a, b, c, d');
      store.remove('d');
      const options = store.options();
      store.move('a', -1);
      store.move('c', 1);
      store.move('gone', 1);
      expect(store.options()).toBe(options);
      expect(store.canUndoOptions()).toBe(true);

      store.move('c', -1);
      expect(labelsOf(store.options())).toEqual(['a', 'c', 'b']);
      expect(labelsOf(stored().options)).toEqual(['a', 'c', 'b']);
      expect(store.canUndoOptions()).toBe(false);
      store.move('a', 1);
      expect(labelsOf(store.options())).toEqual(['c', 'a', 'b']);
    });

    it('sorts as the language chosen does, and as the browser does on "system"', () => {
      platform.preferredLanguages = ['es-MX'];
      const collator = vi.spyOn(Intl, 'Collator');
      const store = createStore();
      store.replaceOptions(opts('oso', '\u00f1and\u00fa', 'nube'));
      store.sort();
      expect(collator.mock.lastCall?.[0]).toBeUndefined();

      TestBed.inject(SettingsStore).set({ language: 'es' });
      store.sort();
      expect(collator.mock.lastCall?.[0]).toBe('es-MX');
      // In English the \u00f1 would count as an n, and come first.
      expect(labelsOf(store.options())).toEqual(['nube', '\u00f1and\u00fa', 'oso']);
      collator.mockRestore();
    });

    it('sorts by label, ignoring case, with accents and numbers in their places', () => {
      const store = withOptions('Zebra, \u00e9clair, apple 10, Eel, apple 2, \u00c4pfel, ebb');
      const before = labelsOf(store.options());
      store.sort();
      const sorted = ['\u00c4pfel', 'apple 2', 'apple 10', 'ebb', '\u00e9clair', 'Eel', 'Zebra'];
      expect(labelsOf(store.options())).toEqual(sorted);
      expect(labelsOf(stored().options)).toEqual(sorted);
      expect(store.undoOptions()).toBe(true);
      expect(labelsOf(store.options())).toEqual(before);
    });

    it('keeps the order of labels that compare as equal', () => {
      // A soft hyphen is no duplicate, but the collator ignores it.
      const store = withOptions('b, a\u00adx, ax');
      store.sort();
      expect(labelsOf(store.options())).toEqual(['a\u00adx', 'ax', 'b']);
    });

    it('shuffles with the platform randomness, and can be undone', () => {
      const store = withOptions('a, b, c');
      platform.randomValues = [0, 0];
      store.shuffle();
      expect(labelsOf(store.options())).toEqual(['c', 'b', 'a']);
      expect(labelsOf(stored().options)).toEqual(['c', 'b', 'a']);
      store.undoOptions();
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'c']);
    });

    it('keeps the earlier undo when sorting or shuffling leaves the order as it is', () => {
      const store = withOptions('a, b, c');
      store.remove('c');
      const options = store.options();
      store.sort();
      platform.randomValues = [1];
      store.shuffle();
      expect(store.options()).toBe(options);
      store.undoOptions();
      expect(labelsOf(store.options())).toEqual(['a', 'b', 'c']);
    });

    it('does not move, sort or shuffle while spinning', () => {
      const store = withOptions('b, a');
      store.spin();
      const options = store.options();
      store.move('b', 1);
      store.sort();
      store.shuffle();
      expect(store.options()).toBe(options);
      expect(platform.timers).toHaveLength(1);
    });

    it('is refused while the wheel spins', () => {
      const store = withOptions('a, b, c');
      store.spin();
      platform.flushTimers();
      store.clearHistory();
      store.remove('a');
      store.spin();

      expect(store.undoOptions()).toBe(false);
      expect(store.undoHistory()).toBe(false);
      expect(store.options()).toEqual(opts('b', 'c'));
    });

    it('puts cleared results back, once', () => {
      const store = createStore();
      expect(store.undoHistory()).toBe(false);
      store.spin();
      platform.flushTimers();
      const history = store.history();
      store.clearHistory();
      store.clearHistory(); // Nothing left to clear: the first undo stays.
      expect(store.canUndoHistory()).toBe(true);

      expect(store.undoHistory()).toBe(true);
      expect(store.history()).toEqual(history);
      expect(stored().history).toEqual(history);
      expect(store.canUndoHistory()).toBe(false);
      expect(store.undoHistory()).toBe(false);
    });

    it('drops cleared results with the next result', () => {
      const store = createStore();
      store.spin();
      platform.flushTimers();
      store.clearHistory();
      store.spin();
      platform.flushTimers();
      expect(store.canUndoHistory()).toBe(false);
      expect(store.history()).toHaveLength(1);
    });

    it('does not clear the results while spinning', () => {
      const store = createStore();
      store.spin();
      platform.flushTimers();
      store.spin();
      store.clearHistory();
      expect(store.history()).toHaveLength(1);
      expect(store.canUndoHistory()).toBe(false);
    });

    it('does not revive the undo of a load', () => {
      const store = createStore();
      const saved = TestBed.inject(SavedWheelsStore);
      store.clear();
      store.add('x, y');
      saved.save('Other', false);
      store.clear();
      store.add('a, b');
      saved.load('Other');
      expect(saved.canUndo()).toBe(true);
      store.remove('x');
      expect(saved.canUndo()).toBe(false);
      store.undoOptions();
      expect(store.options()).toEqual(opts('x', 'y'));
      expect(saved.canUndo()).toBe(false);
    });
  });

  describe('saving', () => {
    const memory = () => platform.storage as MemoryStorage;
    const current =
      '{"options":[{"label":"mine","weight":3},{"label":"yours"}],"eliminate":true,"history":[]}';
    const old = '{"options":["older"],"eliminate":false,"history":[]}';

    /** Every change the store has, a spin and its end included. */
    function changeEverything(store: WheelStore): void {
      store.add('soup');
      store.edit('soup', 'stew x2');
      store.setPaused('stew', true);
      store.setPaused('stew', false);
      store.move('stew', -1);
      store.sort();
      store.shuffle();
      store.remove('stew');
      store.undoOptions();
      store.replaceOptions(opts('a', 'b', 'c'), true);
      store.setEliminate(true);
      store.spin();
      platform.flushTimers();
      store.clearHistory();
      store.undoHistory();
      store.clear();
    }

    it.each([
      ['both keys', current],
      ['the old key only', null],
    ])('writes nothing after a failed read at start, with %s in place', (_, now) => {
      if (now !== null) memory().setItem(STORAGE_KEY, now);
      memory().setItem(OLD_STORAGE_KEY, old);
      memory().failReads = true;
      const store = createStore();
      expect(store.saving()).toBe('unreadable');
      expect(store.options()).toEqual(defaultState(EN.samples).options);

      memory().failReads = false;
      const writes = vi.spyOn(memory(), 'setItem');
      changeEverything(store);
      expect(writes).not.toHaveBeenCalled();
      expect(store.saving()).toBe('unreadable');
      expect(memory().getItem(STORAGE_KEY)).toBe(now);
      expect(memory().getItem(OLD_STORAGE_KEY)).toBe(old);
    });

    it('follows each write', () => {
      const store = createStore();
      expect(store.saving()).toBe('ok');
      memory().failWrites = true;
      store.add('soup');
      expect(store.saving()).toBe('failed');
      memory().failWrites = false;
      store.add('stew');
      expect(store.saving()).toBe('ok');
      expect(labelsOf(stored().options)).toContain('soup');
    });

    it("is 'failed' from the start, and stays so, without storage", () => {
      platform.storage = null;
      const store = createStore();
      expect(store.saving()).toBe('failed');
      expect(store.options()).toEqual(defaultState(EN.samples).options);
      store.add('soup');
      expect(store.saving()).toBe('failed');
    });
  });
});
