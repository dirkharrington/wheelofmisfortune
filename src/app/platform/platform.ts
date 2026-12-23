import { InjectionToken } from '@angular/core';
import type { FillRandom } from '../domain/random';
import { serviceWorkerScript } from './service-worker-script';

export type FileText =
  { ok: true; text: string } | { ok: false; error: 'too-large' | 'unreadable' };

/** How long a saved file's object URL is kept: some browsers read it after the click returns. */
const RELEASE_AFTER_MS = 10_000;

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
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const DARK_SCHEME = '(prefers-color-scheme: dark)';

function safeStorage(win: Window): Storage | null {
  try {
    return win.localStorage;
  } catch {
    // Reading localStorage throws a SecurityError when the browser blocks storage.
    return null;
  }
}

export function createBrowserPlatform(win: Window): Platform {
  const media = (query: string): MediaQueryList | null =>
    typeof win.matchMedia === 'function' ? win.matchMedia(query) : null;
  return {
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
  factory: () => createBrowserPlatform(window),
});
