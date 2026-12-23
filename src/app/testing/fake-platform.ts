import type { FileText, Platform } from '../platform/platform';

/** An in-memory Storage that can be told to fail, for tests. */
export class MemoryStorage implements Storage {
  failReads = false;
  failWrites = false;
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    if (this.failReads) throw new DOMException('blocked', 'SecurityError');
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError');
    this.items.set(key, value);
  }
}

interface PendingTimer {
  callback: () => void;
  delayMs: number;
  cancelled: boolean;
}

/** A Platform for tests: deterministic random values, manual timers and switchable media queries. */
export class FakePlatform implements Platform {
  storage: Storage | null = new MemoryStorage();
  reducedMotion = false;
  dark = false;
  framed = false;
  /** What was saved as a file; saving fails while savingFails is set. */
  readonly savedFiles: { name: string; text: string }[] = [];
  savingFails = false;
  /** What reading the next chosen file answers. */
  fileText: FileText = { ok: false, error: 'unreadable' };
  nowMs = 1_700_000_000_000;
  /** Values handed out by fillRandom, in turn; 0 once they run out. */
  randomValues: number[] = [];
  readonly timers: PendingTimer[] = [];
  private readonly schemeListeners = new Set<() => void>();

  fillRandom = (array: Uint32Array<ArrayBuffer>): Uint32Array<ArrayBuffer> => {
    array[0] = this.randomValues.shift() ?? 0;
    return array;
  };

  now(): number {
    return this.nowMs;
  }

  setTimer(callback: () => void, delayMs: number): () => void {
    const timer: PendingTimer = { callback, delayMs, cancelled: false };
    this.timers.push(timer);
    return () => {
      timer.cancelled = true;
    };
  }

  /** Runs every pending, uncancelled timer. */
  flushTimers(): void {
    for (const timer of this.timers.splice(0)) {
      if (!timer.cancelled) timer.callback();
    }
  }

  prefersReducedMotion(): boolean {
    return this.reducedMotion;
  }

  prefersDark(): boolean {
    return this.dark;
  }

  isFramed(): boolean {
    return this.framed;
  }

  saveTextFile(name: string, text: string): boolean {
    if (this.savingFails) return false;
    this.savedFiles.push({ name, text });
    return true;
  }

  /** The address's `#` part, and what was copied. Copying fails while copyFails is set. */
  fragment = '';
  readonly copied: string[] = [];
  copyFails = false;
  private readonly fragmentListeners = new Set<() => void>();

  copyText(text: string): Promise<boolean> {
    if (this.copyFails) return Promise.resolve(false);
    this.copied.push(text);
    return Promise.resolve(true);
  }

  pageAddress(): string {
    return 'https://example.test/wheel/';
  }

  readFragment(): string {
    return this.fragment;
  }

  clearFragment(): boolean {
    this.fragment = '';
    return true;
  }

  onFragmentChange(listener: () => void): () => void {
    this.fragmentListeners.add(listener);
    return () => {
      this.fragmentListeners.delete(listener);
    };
  }

  /** As when someone changes only the `#` part in an open tab. */
  changeFragment(fragment: string): void {
    this.fragment = fragment;
    this.fragmentListeners.forEach((listener) => {
      listener();
    });
  }

  readTextFile(): Promise<FileText> {
    return Promise.resolve(this.fileText);
  }

  onColorSchemeChange(listener: () => void): () => void {
    this.schemeListeners.add(listener);
    return () => {
      this.schemeListeners.delete(listener);
    };
  }

  /** Simulates the system switching colour scheme. */
  setDark(dark: boolean): void {
    this.dark = dark;
    for (const listener of this.schemeListeners) listener();
  }

  get schemeListenerCount(): number {
    return this.schemeListeners.size;
  }
}
