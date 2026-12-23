import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PLATFORM, browserServiceWorkerScript, createBrowserPlatform } from './platform';

interface FakeWindowOptions {
  matches?: boolean;
  withMatchMedia?: boolean;
  blockStorage?: boolean;
}

function fakeWindow(options: FakeWindowOptions) {
  const mocks = {
    getRandomValues: vi.fn((array: Uint32Array) => array.fill(42)),
    setTimeout: vi.fn(() => 7),
    clearTimeout: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const list = {
    matches: options.matches ?? false,
    addEventListener: mocks.addEventListener,
    removeEventListener: mocks.removeEventListener,
  };
  const storage = {} as Storage;
  const win = {
    crypto: { getRandomValues: mocks.getRandomValues },
    setTimeout: mocks.setTimeout,
    clearTimeout: mocks.clearTimeout,
    matchMedia: options.withMatchMedia === false ? undefined : vi.fn(() => list),
  };
  Object.defineProperty(win, 'localStorage', {
    get: () => {
      if (options.blockStorage === true) throw new DOMException('blocked', 'SecurityError');
      return storage;
    },
  });
  return { win: win as unknown as Window, mocks, storage };
}

describe('createBrowserPlatform', () => {
  it('passes storage, random values, time and timers through to the window', () => {
    const { win, mocks, storage } = fakeWindow({});
    const platform = createBrowserPlatform(win);
    expect(platform.storage).toBe(storage);
    expect([...platform.fillRandom(new Uint32Array(1))]).toEqual([42]);
    expect(platform.now()).toBeGreaterThan(0);

    const callback = vi.fn();
    const cancel = platform.setTimer(callback, 250);
    expect(mocks.setTimeout).toHaveBeenCalledWith(callback, 250);
    cancel();
    expect(mocks.clearTimeout).toHaveBeenCalledWith(7);
  });

  it('reports blocked storage as null', () => {
    const { win } = fakeWindow({ blockStorage: true });
    expect(createBrowserPlatform(win).storage).toBeNull();
  });

  it('reads media queries and subscribes to colour scheme changes', () => {
    const { win, mocks } = fakeWindow({ matches: true });
    const platform = createBrowserPlatform(win);
    expect(platform.prefersReducedMotion()).toBe(true);
    expect(platform.prefersDark()).toBe(true);

    const listener = vi.fn();
    const unsubscribe = platform.onColorSchemeChange(listener);
    expect(mocks.addEventListener).toHaveBeenCalledWith('change', listener);
    unsubscribe();
    expect(mocks.removeEventListener).toHaveBeenCalledWith('change', listener);
  });

  it('reports false when queries do not match', () => {
    const { win } = fakeWindow({ matches: false });
    const platform = createBrowserPlatform(win);
    expect(platform.prefersReducedMotion()).toBe(false);
    expect(platform.prefersDark()).toBe(false);
  });

  it('works without matchMedia', () => {
    const { win, mocks } = fakeWindow({ withMatchMedia: false });
    const platform = createBrowserPlatform(win);
    expect(platform.prefersReducedMotion()).toBe(false);
    expect(platform.prefersDark()).toBe(false);
    const unsubscribe = platform.onColorSchemeChange(vi.fn());
    expect(unsubscribe).not.toThrow();
    expect(mocks.addEventListener).not.toHaveBeenCalled();
  });
});

describe('PLATFORM', () => {
  it('defaults to the browser platform for the real window', () => {
    const platform = TestBed.inject(PLATFORM);
    expect(platform.storage).toBe(window.localStorage);
    expect(platform.fillRandom(new Uint32Array(4))).toHaveLength(4);
  });
});

describe('isFramed', () => {
  it('is false in a window of its own, and true when the top window is another one', () => {
    const own = {} as { self: unknown; top: unknown };
    own.self = own;
    own.top = own;
    expect(createBrowserPlatform(own as unknown as Window).isFramed()).toBe(false);

    own.top = {};
    expect(createBrowserPlatform(own as unknown as Window).isFramed()).toBe(true);
  });
});

describe('browserServiceWorkerScript', () => {
  it('names the service worker for the real window', () => {
    expect(browserServiceWorkerScript()).toBe('ngsw-worker.js');
  });
});
