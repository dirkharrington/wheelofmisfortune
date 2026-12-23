import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { type WheelOption, foldKey, sameOptions } from '../domain/options';
import { type ShareError, writeFileText } from '../domain/portable';
import {
  type ImportPlan,
  MAX_WHEELS,
  type SavedWheel,
  type WheelsError,
  checkSave,
  planImport,
  sameWheel,
} from '../domain/saved-wheel';
import { PLATFORM } from '../platform/platform';
import { readWheels, writeWheels } from '../storage/wheels-storage';
import { WheelStore } from '../wheel/wheel.store';

export type WheelsAction =
  | 'saved'
  | 'replaced'
  | 'loaded'
  | 'deleted'
  | 'load-undone'
  | 'restored'
  | 'renamed'
  | 'moved'
  // For these two the name is ''.
  | 'imported'
  | 'import-undone';
export type WheelsResult =
  | {
      ok: true;
      action: WheelsAction;
      name: string;
      /** Only on 'loaded' and 'load-undone' that changed misfortune mode: what it is now. */
      eliminate?: boolean;
    }
  | { ok: false; error: WheelsError };

/** Misfortune mode before the first of the covered loads that changed it, and what the last of them set. */
interface ModeChange {
  before: boolean;
  set: boolean;
}

/** `before` and `after` are the same array when only the mode was loaded. */
interface LoadUndo {
  kind: 'load';
  name: string;
  before: readonly WheelOption[];
  after: readonly WheelOption[];
  mode: ModeChange | null;
}

type Undo =
  | LoadUndo
  | { kind: 'replace'; before: SavedWheel; after: SavedWheel }
  | { kind: 'delete'; wheel: SavedWheel }
  | { kind: 'import'; before: readonly SavedWheel[]; after: readonly SavedWheel[] };

function done(action: WheelsAction, name: string, eliminate?: boolean): WheelsResult {
  return eliminate === undefined
    ? { ok: true, action, name }
    : { ok: true, action, name, eliminate };
}

function refused(error: WheelsError): WheelsResult {
  return { ok: false, error };
}

function findWheel(wheels: readonly SavedWheel[], name: string): SavedWheel | undefined {
  const key = foldKey(name);
  return wheels.find((wheel) => foldKey(wheel.name) === key);
}

/** The same wheels in the same order. */
function sameWheels(a: readonly SavedWheel[], b: readonly SavedWheel[]): boolean {
  return (
    a.length === b.length &&
    a.every((wheel, i) => b.slice(i, i + 1).some((other) => sameWheel(wheel, other)))
  );
}

/** A load of the mode alone, which lapses as soon as the mode is no longer what it set. */
function onlyMode(undo: LoadUndo): boolean {
  return undo.before === undo.after;
}

/**
 * The saved wheels and their one step of undo (ADR 0005). Every change reads storage first and works on what it read,
 * so another tab's wheels survive, and nothing is written after a failed read.
 */
@Injectable({ providedIn: 'root' })
export class SavedWheelsStore {
  private readonly platform = inject(PLATFORM);
  private readonly wheelStore = inject(WheelStore);
  private readonly wheelsState = signal<readonly SavedWheel[]>([]);
  private readonly unreadableState = signal(false);
  private readonly undoState = signal<Undo | null>(null);

  readonly wheels = this.wheelsState.asReadonly();
  readonly unreadable = this.unreadableState.asReadonly();
  readonly canUndo = computed(() => {
    const undo = this.undoState();
    if (undo === null) return false;
    if (undo.kind !== 'load') return true;
    // Every change to the options makes a new array, so the undo of a load lapses with the first one.
    if (undo.after !== this.wheelStore.options()) return false;
    return !onlyMode(undo) || this.wheelStore.eliminate() === undo.mode?.set;
  });

  constructor() {
    this.read();
    // A mode has no identity, as an options array has, so an undo of the mode alone is dropped once it changes: changing
    // it back must not revive the undo.
    effect(() => {
      const mode = this.wheelStore.eliminate();
      untracked(() => {
        const undo = this.undoState();
        if (undo?.kind === 'load' && onlyMode(undo) && undo.mode?.set !== mode) {
          this.undoState.set(null);
        }
      });
    });
  }

  save(input: string, replace: boolean): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const options = this.wheelStore.options();
    const check = checkSave(input, options, stored);
    if (!check.ok) return refused(check.error);
    const { name, replaces } = check;
    if (replaces !== null && !replace) return refused('exists');

    const wheel: SavedWheel = { name, options, eliminate: this.wheelStore.eliminate() };
    const next =
      replaces === null
        ? [...stored, wheel]
        : stored.map((other) => (other === replaces ? wheel : other));
    if (!this.write(next)) return refused('storage');
    this.undoState.set(
      replaces === null ? null : { kind: 'replace', before: replaces, after: wheel },
    );
    return done(replaces === null ? 'saved' : 'replaced', name);
  }

  load(name: string): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const wheel = findWheel(stored, name);
    if (wheel === undefined) return refused('missing');

    return done('loaded', wheel.name, this.apply(wheel));
  }

  /** Puts the wheel's options and mode on screen. Returns the mode when that changed it. */
  private apply(wheel: SavedWheel): boolean | undefined {
    const before = this.wheelStore.options();
    const mode = this.wheelStore.eliminate();
    const set = wheel.eliminate === mode ? undefined : wheel.eliminate;
    if (!sameOptions(before, wheel.options)) {
      this.wheelStore.replaceOptions(wheel.options, false, set);
      this.undoState.set({
        kind: 'load',
        name: wheel.name,
        before,
        after: this.wheelStore.options(),
        mode: set === undefined ? null : { before: mode, set },
      });
    } else if (set === undefined) {
      if (this.undoState()?.kind !== 'load') this.undoState.set(null);
    } else {
      // Only the mode differs: the options stay as they are, and so does the result.
      const pending = this.undoState();
      // A pending undo of loaded options now covers this load too.
      const kept =
        pending?.kind === 'load' && !onlyMode(pending) && pending.after === before ? pending : null;
      this.wheelStore.setEliminate(set);
      this.undoState.set({
        kind: 'load',
        name: wheel.name,
        before: kept?.before ?? before,
        after: before,
        mode: { before: kept?.mode?.before ?? mode, set },
      });
    }
    return set;
  }

  remove(name: string): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const wheel = findWheel(stored, name);
    if (wheel === undefined) return refused('missing');
    if (!this.write(stored.filter((other) => other !== wheel))) return refused('storage');
    this.undoState.set({ kind: 'delete', wheel });
    return done('deleted', wheel.name);
  }

  /** Keeps the place and the options. A new name drops the undo, which knows the wheel by its old one. */
  rename(name: string, input: string): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const wheel = findWheel(stored, name);
    if (wheel === undefined) return refused('missing');
    const others = stored.filter((other) => other !== wheel);
    const check = checkSave(input, wheel.options, others);
    if (!check.ok) return refused(check.error);
    if (check.replaces !== null) return refused('exists');
    if (check.name !== wheel.name) {
      const renamed: SavedWheel = { ...wheel, name: check.name };
      if (!this.write(stored.map((other) => (other === wheel ? renamed : other)))) {
        return refused('storage');
      }
      this.undoState.set(null);
    }
    return done('renamed', check.name);
  }

  /** One place up or down in the stored list. At either end nothing changes. */
  move(name: string, by: -1 | 1): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const from = stored.findIndex((wheel) => foldKey(wheel.name) === foldKey(name));
    const wheel = stored[from];
    if (wheel === undefined) return refused('missing');
    const to = from + by;
    if (to >= 0 && to < stored.length) {
      const next = stored.filter((other) => other !== wheel);
      next.splice(to, 0, wheel);
      if (!this.write(next)) return refused('storage');
      this.undoState.set(null);
    }
    return done('moved', wheel.name);
  }

  /** Every saved wheel, as the text of a file. 'missing' when none is saved. */
  exportText():
    { ok: true; text: string } | { ok: false; error: WheelsError } | ({ ok: false } & ShareError) {
    const stored = this.read();
    if (stored === null) return { ok: false, error: 'storage' };
    if (stored.length === 0) return { ok: false, error: 'missing' };
    return writeFileText(stored);
  }

  /** What an import would do to what is stored now. */
  planImport(incoming: readonly SavedWheel[]): ImportPlan | { ok: false; error: 'storage' } {
    const stored = this.read();
    return stored === null ? { ok: false, error: 'storage' } : planImport(incoming, stored);
  }

  /**
   * Plans again on what is stored. `mayReplace` is what the preview showed as replaced: any other wheel that would be
   * replaced, or one that has changed since, refuses the whole import with 'exists'.
   */
  importWheels(incoming: readonly SavedWheel[], mayReplace: readonly SavedWheel[]): WheelsResult {
    if (this.wheelStore.spinning()) return refused('spinning');
    const stored = this.read();
    if (stored === null) return refused('storage');
    const plan = planImport(incoming, stored);
    if (!plan.ok) return refused(plan.error);
    const lost = stored.filter((wheel) => !plan.wheels.includes(wheel));
    // By name and options: an import keeps the mode, so a change to it loses nothing.
    const agreed = (wheel: SavedWheel) =>
      mayReplace.some(
        (seen) => seen.name === wheel.name && sameOptions(seen.options, wheel.options),
      );
    if (!lost.every(agreed)) return refused('exists');
    if (plan.added.length + plan.replaced.length > 0) {
      if (!this.write(plan.wheels)) return refused('storage');
      this.undoState.set({ kind: 'import', before: stored, after: plan.wheels });
    }
    return done('imported', '');
  }

  undo(): WheelsResult | null {
    const undo = this.undoState();
    if (undo === null || !this.canUndo()) return null;
    if (this.wheelStore.spinning()) return refused('spinning');
    if (undo.kind === 'load') return this.undoLoad(undo);

    const stored = this.read();
    if (stored === null) return refused('storage');
    if (undo.kind === 'import') {
      // Only while the list is what the import wrote, so nothing done since is lost.
      if (!sameWheels(stored, undo.after)) return refused('exists');
      if (!this.write(undo.before)) return refused('storage');
      this.undoState.set(null);
      return done('import-undone', '');
    }
    let next: SavedWheel[];
    let restored: SavedWheel;
    if (undo.kind === 'replace') {
      const current = findWheel(stored, undo.after.name);
      if (current === undefined) return refused('missing');
      // Only while it is still what this tab wrote, so another tab's newer version isn't lost.
      if (!sameWheel(current, undo.after)) return refused('exists');
      restored = undo.before;
      next = stored.map((other) => (other === current ? undo.before : other));
    } else {
      if (findWheel(stored, undo.wheel.name) !== undefined) return refused('exists');
      if (stored.length >= MAX_WHEELS) return refused('full');
      restored = undo.wheel;
      next = [...stored, undo.wheel];
    }
    if (!this.write(next)) return refused('storage');
    this.undoState.set(null);
    return done('restored', restored.name);
  }

  /** The mode goes back only if a covered load changed it, and it is still what the last one set. */
  private undoLoad(undo: LoadUndo): WheelsResult {
    const current = this.wheelStore.eliminate();
    const { mode } = undo;
    // An undo of the mode alone is only offered while the mode is what was set, so there is always a change to make.
    const changed = onlyMode(undo) || (mode?.set === current && mode.before !== current);
    const back = changed ? !current : undefined;
    // Cleared first: the change of mode below must not be taken for one made by hand.
    this.undoState.set(null);
    if (onlyMode(undo)) this.wheelStore.setEliminate(!current);
    else this.wheelStore.replaceOptions(undo.before, false, back);
    return done('load-undone', undo.name, back);
  }

  private read(): SavedWheel[] | null {
    const wheels = readWheels(this.platform.storage);
    this.unreadableState.set(wheels === null);
    if (wheels !== null) this.wheelsState.set(wheels);
    return wheels;
  }

  private write(wheels: readonly SavedWheel[]): boolean {
    if (!writeWheels(this.platform.storage, wheels)) return false;
    this.wheelsState.set(wheels);
    return true;
  }
}
