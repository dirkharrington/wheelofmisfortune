import type { FileText, Platform, Tone } from '../platform/platform';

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

  preferredLanguages: readonly string[] = ['en-US'];
  /** What `lang` on the page was last set to. */
  pageLanguage = '';

  languages(): readonly string[] {
    return this.preferredLanguages;
  }

  setPageLanguage(language: string): void {
    this.pageLanguage = language;
  }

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

  /** Whether the pretend browser is full screen. Held requests wait for releaseFullScreen(). */
  fullScreen = false;
  fullScreenRefused = false;
  fullScreenHeld = false;
  readonly fullScreenCalls: boolean[] = [];
  private heldFullScreen: (() => void)[] = [];
  private readonly fullScreenListeners = new Set<(on: boolean) => void>();

  setFullScreen(on: boolean): Promise<boolean> {
    this.fullScreenCalls.push(on);
    const apply = () => {
      if (this.fullScreenRefused) return false;
      if (this.fullScreen !== on) {
        this.fullScreen = on;
        this.announceFullScreen(on);
      }
      return true;
    };
    // As the browser platform does: with no full screen to leave it answers at once, even while a request to enter is
    // still on its way.
    const nothingToDo = !on && !this.fullScreen;
    if (!this.fullScreenHeld || nothingToDo) return Promise.resolve(apply());
    return new Promise((resolve) => {
      this.heldFullScreen.push(() => {
        resolve(apply());
      });
    });
  }

  /** Answers every held request, in the order they were made. */
  releaseFullScreen(): void {
    for (const answer of this.heldFullScreen.splice(0)) answer();
  }

  announceFullScreen(on: boolean): void {
    for (const listener of this.fullScreenListeners) listener(on);
  }

  /** As when someone presses Esc and the browser keeps the key to itself. */
  browserLeavesFullScreen(): void {
    this.fullScreen = false;
    this.announceFullScreen(false);
  }

  onFullScreenChange(listener: (on: boolean) => void): () => void {
    this.fullScreenListeners.add(listener);
    return () => {
      this.fullScreenListeners.delete(listener);
    };
  }

  get fullScreenListenerCount(): number {
    return this.fullScreenListeners.size;
  }

  /** What was asked to sound, and whether it was silenced. There is no sound while soundMissing is set. */
  readonly sounds: { tones: readonly Tone[]; stopped: boolean }[] = [];
  soundMissing = false;

  playTones(tones: readonly Tone[]): (() => void) | null {
    if (this.soundMissing) return null;
    const sound = { tones, stopped: false };
    this.sounds.push(sound);
    return () => {
      sound.stopped = true;
    };
  }

  /** How often the page was asked to load again; refused while reloadFails is set. */
  reloads = 0;
  reloadFails = false;
  private readonly updateListeners = new Set<() => void>();

  onUpdateReady(listener: () => void): () => void {
    this.updateListeners.add(listener);
    return () => {
      this.updateListeners.delete(listener);
    };
  }

  /** As when the service worker has installed a new version. */
  updateReady(): void {
    this.updateListeners.forEach((listener) => {
      listener();
    });
  }

  get updateListenerCount(): number {
    return this.updateListeners.size;
  }

  reload(): boolean {
    this.reloads += 1;
    return !this.reloadFails;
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
