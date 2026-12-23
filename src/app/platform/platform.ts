import { InjectionToken } from '@angular/core';
import type { FillRandom } from '../domain/random';
import { serviceWorkerScript } from './service-worker-script';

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
