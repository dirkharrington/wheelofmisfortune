import { InjectionToken, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import type { FillRandom } from '../domain/random';
import { serviceWorkerScript } from './service-worker-script';

export type FileText =
  { ok: true; text: string } | { ok: false; error: 'too-large' | 'unreadable' };

/** How long a saved file's object URL is kept: some browsers read it after the click returns. */
const RELEASE_AFTER_MS = 10_000;

/** A short note: when, for how long, how high and how loud. */
export interface Tone {
  /** From now. */
  atMs: number;
  durationMs: number;
  frequencyHz: number;
  /** 0 to 1. */
  gain: number;
}

/** Every browser API the app uses. Only createBrowserPlatform touches real globals (CLAUDE.md). */
export interface Platform {
  /** null when storage is unavailable or blocked. */
  storage: Storage | null;
  fillRandom: FillRandom;
  now(): number;
  /** Runs the callback once after the delay; returns a function that cancels it. */
  setTimer(callback: () => void, delayMs: number): () => void;
  prefersReducedMotion(): boolean;
  prefersDark(): boolean;
  /** Calls the listener when the system colour scheme changes; returns a function that unsubscribes. */
  onColorSchemeChange(listener: () => void): () => void;
  /** The page is shown inside a frame: window.top is another window (ADR 0008). */
  isFramed(): boolean;
  /** Offers the text to the person as a file to save. True means it was handed to the browser. */
  saveTextFile(name: string, text: string): boolean;
  /** The file's text. Its size is checked before a byte is read; bytes that aren't UTF-8 are 'unreadable'. */
  readTextFile(file: Blob, maxBytes: number): Promise<FileText>;
  /** Writes to the clipboard; call from a click or key handler. False when the browser refuses. Never reads it. */
  copyText(text: string): Promise<boolean>;
  /** This page's origin and path, without query or fragment. */
  pageAddress(): string;
  /** The address's `#` part with its `#`; '' when there is none. */
  readFragment(): string;
  /** Takes the `#` part out of the address, adding no history entry and reloading nothing. */
  clearFragment(): boolean;
  /** Calls the listener when only the `#` part changes; returns a function that unsubscribes. */
  onFragmentChange(listener: () => void): () => void;
  /** Call from a click or key handler to enter. False when the browser can't or won't. */
  setFullScreen(on: boolean): Promise<boolean>;
  /** Calls the listener with whether the page is full screen now; returns a function that unsubscribes. */
  onFullScreenChange(listener: (on: boolean) => void): () => void;
  /**
   * Schedules the tones; returns a function that silences them at once. Null when there is no sound here. Call from a
   * click or key handler the first time, or the browser keeps the sound off.
   */
  playTones(tones: readonly Tone[]): (() => void) | null;
  /** Calls the listener when a new version is installed; returns a function that unsubscribes. */
  onUpdateReady(listener: () => void): () => void;
  /**
   * The browser's languages, most preferred first, without the tags that Intl refuses: it throws on one. May be empty.
   */
  languages(): readonly string[];
  /** Sets the language of the page, which screen readers and hyphenation go by. */
  setPageLanguage(language: string): void;
  /** Loads the page again, which gives it the newest version. False when the browser won't. */
  reload(): boolean;
}

/** A sound no longer than this, such as the chime, goes with nothing on the screen, so it may come a little late. */
const SHORT_SOUND_MS = 500;
const LATEST_MS = 2000;

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const DARK_SCHEME = '(prefers-color-scheme: dark)';

function isLanguageTag(tag: string): boolean {
  try {
    return Intl.getCanonicalLocales(tag).length === 1;
  } catch {
    return false;
  }
}

function safeStorage(win: Window): Storage | null {
  try {
    return win.localStorage;
  } catch {
    // Reading localStorage throws a SecurityError when the browser blocks storage.
    return null;
  }
}

/** How much of the tones to leave out when the sound wakes this late: none of a short one, unless its moment is gone. */
function missed(tones: readonly Tone[], lateMs: number): number {
  const lengthMs = Math.max(...tones.map((tone) => tone.atMs + tone.durationMs));
  return lengthMs <= SHORT_SOUND_MS && lateMs <= LATEST_MS ? 0 : lateMs;
}

/** One oscillator for each tone, fading out so that it doesn't click. What is over by `lateMs` is left out. */
function schedule(audio: AudioContext, output: AudioNode, tones: readonly Tone[], lateMs: number) {
  for (const { atMs, durationMs, frequencyHz, gain } of tones) {
    // Tones don't overlap, so at most one is already under way; it plays for what is left of it.
    if (atMs + durationMs <= lateMs) continue;
    const start = audio.currentTime + Math.max(atMs - lateMs, 0) / 1000;
    const end = audio.currentTime + (atMs + durationMs - lateMs) / 1000;
    const oscillator = audio.createOscillator();
    const level = audio.createGain();
    oscillator.frequency.value = frequencyHz;
    level.gain.setValueAtTime(gain, start);
    level.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(level);
    level.connect(output);
    oscillator.start(start);
    oscillator.stop(end);
  }
}

export function createBrowserPlatform(
  win: Window,
  updates: Pick<SwUpdate, 'versionUpdates'> | null = null,
): Platform {
  /** One for the page, made when the first sound is asked for. */
  let context: AudioContext | null = null;
  const media = (query: string): MediaQueryList | null =>
    typeof win.matchMedia === 'function' ? win.matchMedia(query) : null;
  return {
    onUpdateReady: (listener) => {
      // Only this one: a version that was detected may still fail to install. Never activateUpdate(), which would
      // switch the files under a running page (ADR 0009).
      const subscription = updates?.versionUpdates
        .pipe(filter((event) => event.type === 'VERSION_READY'))
        .subscribe(() => {
          listener();
        });
      return () => subscription?.unsubscribe();
    },
    reload: () => {
      try {
        win.location.reload();
        return true;
      } catch {
        return false;
      }
    },
    // Some browsers have no list, whatever the type says.
    languages: () => ((win.navigator as Partial<Navigator>).languages ?? []).filter(isLanguageTag),
    setPageLanguage: (language) => {
      win.document.documentElement.lang = language;
    },
    storage: safeStorage(win),
    fillRandom: (array) => win.crypto.getRandomValues(array),
    now: () => Date.now(),
    setTimer: (callback, delayMs) => {
      const id = win.setTimeout(callback, delayMs);
      return () => {
        win.clearTimeout(id);
      };
    },
    prefersReducedMotion: () => media(REDUCED_MOTION)?.matches === true,
    prefersDark: () => media(DARK_SCHEME)?.matches === true,
    onColorSchemeChange: (listener) => {
      const list = media(DARK_SCHEME);
      if (list === null) return () => undefined;
      list.addEventListener('change', listener);
      return () => {
        list.removeEventListener('change', listener);
      };
    },
    isFramed: () => win.top !== win.self,
    saveTextFile: (name, text) => {
      const { Blob, URL, document } = win as Window & typeof globalThis;
      try {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        win.setTimeout(() => {
          URL.revokeObjectURL(url);
        }, RELEASE_AFTER_MS);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        return true;
      } catch {
        return false;
      }
    },
    copyText: async (text) => {
      try {
        // Called before any await, so that it still counts as the click's doing.
        await win.navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    pageAddress: () => `${win.location.origin}${win.location.pathname}`,
    readFragment: () => win.location.hash,
    clearFragment: () => {
      try {
        const { pathname, search } = win.location;
        win.history.replaceState(win.history.state, '', `${pathname}${search}`);
        return true;
      } catch {
        return false;
      }
    },
    onFragmentChange: (listener) => {
      win.addEventListener('hashchange', listener);
      return () => {
        win.removeEventListener('hashchange', listener);
      };
    },
    setFullScreen: async (on) => {
      const { document } = win as Window & typeof globalThis;
      try {
        // Asked for before any await, so that it still counts as the click's doing.
        if (on) await document.documentElement.requestFullscreen();
        else if (document.fullscreenElement) await document.exitFullscreen();
        return true;
      } catch {
        return false;
      }
    },
    onFullScreenChange: (listener) => {
      const { document } = win as Window & typeof globalThis;
      const changed = () => {
        listener(Boolean(document.fullscreenElement));
      };
      document.addEventListener('fullscreenchange', changed);
      return () => {
        document.removeEventListener('fullscreenchange', changed);
      };
    },
    playTones: (tones) => {
      const { AudioContext, performance } = win as Window & typeof globalThis;
      try {
        const audio = (context ??= new AudioContext());
        // Everything goes through one node, so that cutting it off silences the lot.
        const output = audio.createGain();
        output.connect(audio.destination);
        let stopped = false;
        if (audio.state === 'running') {
          schedule(audio, output, tones, 0);
        } else {
          // A sleeping context's clock stands still, so what is scheduled now would all come late. Wait for it, then
          // leave out what the wheel has already gone past.
          const asked = performance.now();
          audio
            .resume()
            .then(() => {
              if (!stopped)
                schedule(audio, output, tones, missed(tones, performance.now() - asked));
            })
            .catch(() => undefined);
        }
        return () => {
          stopped = true;
          output.disconnect();
        };
      } catch {
        return null;
      }
    },
    readTextFile: async (file, maxBytes) => {
      if (file.size > maxBytes) return { ok: false, error: 'too-large' };
      try {
        const bytes = await file.arrayBuffer();
        return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
      } catch {
        return { ok: false, error: 'unreadable' };
      }
    },
  };
}

/** The service worker's address, for app.config.ts, which runs before anything can be injected. */
export function browserServiceWorkerScript(): string {
  return serviceWorkerScript(window);
}

/** The composition root: the one place that hands the real window to the app. */
export const PLATFORM = new InjectionToken<Platform>('wom.platform', {
  providedIn: 'root',
  factory: () => createBrowserPlatform(window, inject(SwUpdate, { optional: true })),
});
