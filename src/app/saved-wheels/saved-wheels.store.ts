import { Injectable, computed, inject, signal } from '@angular/core';
import { foldKey } from '../domain/options';
import { MAX_WHEELS, type SavedWheel, type WheelsError, checkSave } from '../domain/saved-wheel';
import { PLATFORM } from '../platform/platform';
import { readWheels, writeWheels } from '../storage/wheels-storage';
import { WheelStore } from '../wheel/wheel.store';

export type WheelsAction = 'saved' | 'replaced' | 'loaded' | 'deleted' | 'load-undone' | 'restored';
export type WheelsResult =
  { ok: true; action: WheelsAction; name: string } | { ok: false; error: WheelsError };

type Undo =
  | { kind: 'load'; name: string; before: readonly string[]; after: readonly string[] }
  | { kind: 'replace'; before: SavedWheel; after: SavedWheel }
  | { kind: 'delete'; wheel: SavedWheel };

function done(action: WheelsAction, name: string): WheelsResult {
  return { ok: true, action, name };
}

function refused(error: WheelsError): WheelsResult {
  return { ok: false, error };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

function findWheel(wheels: readonly SavedWheel[], name: string): SavedWheel | undefined {
  const key = foldKey(name);
  return wheels.find((wheel) => foldKey(wheel.name) === key);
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
    // Every change to the options makes a new array, so the undo of a load lapses with the first one.
    return undo.kind !== 'load' || undo.after === this.wheelStore.options();
  });

  constructor() {
    this.read();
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

    const wheel: SavedWheel = { name, options };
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

    const before = this.wheelStore.options();
    if (sameList(before, wheel.options)) {
      if (this.undoState()?.kind !== 'load') this.undoState.set(null);
    } else {
      this.wheelStore.replaceOptions(wheel.options);
      const after = this.wheelStore.options();
      this.undoState.set({ kind: 'load', name: wheel.name, before, after });
    }
    return done('loaded', wheel.name);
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

  undo(): WheelsResult | null {
    const undo = this.undoState();
    if (undo === null || !this.canUndo()) return null;
    if (this.wheelStore.spinning()) return refused('spinning');
    if (undo.kind === 'load') {
      this.wheelStore.replaceOptions(undo.before);
      this.undoState.set(null);
      return done('load-undone', undo.name);
    }

    const stored = this.read();
    if (stored === null) return refused('storage');
    let next: SavedWheel[];
    let restored: SavedWheel;
    if (undo.kind === 'replace') {
      const current = findWheel(stored, undo.after.name);
      if (current === undefined) return refused('missing');
      // Only while it is still what this tab wrote, so another tab's newer version isn't lost.
      if (current.name !== undo.after.name || !sameList(current.options, undo.after.options)) {
        return refused('exists');
      }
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
