import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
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

  describe('languages', () => {
    const languagesOf = (navigator: object) => {
      const { win } = fakeWindow({});
      return createBrowserPlatform(Object.assign(win, { navigator })).languages();
    };

    it('gives them in the browser’s order, without the tags that Intl throws on', () => {
      const languages = ['es-MX', 'en-US@posix', 'C', '', 'x y', 'en', 'es-419'];
      const usable = languagesOf({ languages });
      expect(usable).toEqual(['es-MX', 'en', 'es-419']);
      expect(() => new Intl.DateTimeFormat([...usable])).not.toThrow();
    });

    it('gives none when the browser has no list', () => {
      expect(languagesOf({})).toEqual([]);
      expect(languagesOf({ languages: [] })).toEqual([]);
    });
  });

  it('sets the language of the page', () => {
    const { win } = fakeWindow({});
    const page = document.implementation.createHTMLDocument();
    createBrowserPlatform(Object.assign(win, { document: page })).setPageLanguage('es');
    expect(page.documentElement.lang).toBe('es');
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

describe('saveTextFile', () => {
  function downloadWindow() {
    const link = { href: '', download: '', click: vi.fn() };
    const timers: { callback: () => void; delayMs: number }[] = [];
    const blobs: { parts: string[]; type: string }[] = [];
    const url = { createObjectURL: vi.fn(() => 'blob:wheels'), revokeObjectURL: vi.fn() };
    const win = {
      Blob: function Blob(parts: string[], { type }: { type: string }) {
        blobs.push({ parts, type });
      },
      URL: url,
      document: { createElement: vi.fn(() => link) },
      setTimeout: (callback: () => void, delayMs: number) => timers.push({ callback, delayMs }),
    };
    return { platform: createBrowserPlatform(win as unknown as Window), link, timers, blobs, url };
  }

  it('offers the text as a download, and releases its URL afterwards', () => {
    const { platform, link, timers, blobs, url } = downloadWindow();
    expect(platform.saveTextFile('wheels.json', '{}')).toBe(true);
    expect(blobs).toEqual([{ parts: ['{}'], type: 'application/json' }]);
    expect(link).toMatchObject({ href: 'blob:wheels', download: 'wheels.json' });
    expect(link.click).toHaveBeenCalledOnce();
    expect(url.revokeObjectURL).not.toHaveBeenCalled();
    timers[0]?.callback();
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:wheels');
    expect(timers[0]?.delayMs).toBeGreaterThan(0);
  });

  it('answers false when the browser refuses, and still releases the URL', () => {
    const { platform, link, timers, url } = downloadWindow();
    link.click.mockImplementation(() => {
      throw new Error('refused');
    });
    expect(platform.saveTextFile('wheels.json', '{}')).toBe(false);
    timers[0]?.callback();
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:wheels');
  });
});

describe('readTextFile', () => {
  const platform = createBrowserPlatform(window);
  function blob(bytes: number[], size = bytes.length) {
    const arrayBuffer = vi.fn(() => Promise.resolve(new Uint8Array(bytes).buffer));
    return { file: { size, arrayBuffer } as unknown as Blob, arrayBuffer };
  }

  it('reads UTF-8, without a byte order mark', async () => {
    const { file } = blob([0xef, 0xbb, 0xbf, 0x63, 0xc3, 0xa9]);
    expect(await platform.readTextFile(file, 10)).toEqual({ ok: true, text: 'c\u00e9' });
  });

  it('never reads a file over the limit', async () => {
    const { file, arrayBuffer } = blob([], 131_073);
    expect(await platform.readTextFile(file, 131_072)).toEqual({ ok: false, error: 'too-large' });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(await platform.readTextFile(blob([0x61], 5).file, 5)).toMatchObject({ ok: true });
  });

  it('refuses bytes that are not UTF-8, and a file that cannot be read', async () => {
    const unreadable = { ok: false, error: 'unreadable' };
    expect(await platform.readTextFile(blob([0x61, 0xff]).file, 10)).toEqual(unreadable);
    const gone = { size: 1, arrayBuffer: () => Promise.reject(new Error('gone')) };
    expect(await platform.readTextFile(gone as unknown as Blob, 10)).toEqual(unreadable);
  });
});

describe('links and the clipboard', () => {
  function linkWindow() {
    const writeText = vi.fn(() => Promise.resolve());
    const replaceState = vi.fn();
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    const location = {
      origin: 'https://example.test',
      pathname: '/wheel/',
      search: '?a=1',
      hash: '#wheel=abc',
    };
    const win = {
      crypto: {},
      localStorage: null,
      location,
      navigator: { clipboard: { writeText } },
      history: { state: { kept: true }, replaceState },
      addEventListener,
      removeEventListener,
    } as unknown as Window;
    const platform = createBrowserPlatform(win);
    return { platform, win, writeText, replaceState, addEventListener, removeEventListener };
  }

  it('writes the clipboard, and says when the browser refuses', async () => {
    const { platform, writeText } = linkWindow();
    await expect(platform.copyText('x')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('x');
    writeText.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    await expect(platform.copyText('x')).resolves.toBe(false);
  });

  it('has no clipboard outside a secure context', async () => {
    const { platform, win } = linkWindow();
    Object.defineProperty(win, 'navigator', { value: {} });
    await expect(platform.copyText('x')).resolves.toBe(false);
  });

  it('gives the address without query or `#` part, and reads the `#` part', () => {
    const { platform } = linkWindow();
    expect(platform.pageAddress()).toBe('https://example.test/wheel/');
    expect(platform.readFragment()).toBe('#wheel=abc');
  });

  it('clears the `#` part without a new history entry, and says when it can not', () => {
    const { platform, replaceState } = linkWindow();
    expect(platform.clearFragment()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith({ kept: true }, '', '/wheel/?a=1');
    replaceState.mockImplementationOnce(() => {
      throw new DOMException('too often', 'SecurityError');
    });
    expect(platform.clearFragment()).toBe(false);
  });

  it('subscribes to changes of the `#` part', () => {
    const { platform, addEventListener, removeEventListener } = linkWindow();
    const listener = vi.fn();
    const unsubscribe = platform.onFragmentChange(listener);
    expect(addEventListener).toHaveBeenCalledWith('hashchange', listener);
    unsubscribe();
    expect(removeEventListener).toHaveBeenCalledWith('hashchange', listener);
  });
});

describe('full screen', () => {
  function screenWindow() {
    const document = {
      fullscreenElement: null as object | null,
      documentElement: { requestFullscreen: vi.fn(() => Promise.resolve()) },
      exitFullscreen: vi.fn(() => Promise.resolve()),
      addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
      removeEventListener: vi.fn(),
    };
    const platform = createBrowserPlatform({ document } as unknown as Window);
    return { platform, document };
  }

  it('asks for the whole page, and leaves only when there is something to leave', async () => {
    const { platform, document } = screenWindow();
    await expect(platform.setFullScreen(true)).resolves.toBe(true);
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledOnce();
    await expect(platform.setFullScreen(false)).resolves.toBe(true);
    expect(document.exitFullscreen).not.toHaveBeenCalled();
    document.fullscreenElement = document.documentElement;
    await expect(platform.setFullScreen(false)).resolves.toBe(true);
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
  });

  it('answers false when the browser refuses, or has no full screen at all', async () => {
    const { platform, document } = screenWindow();
    document.documentElement.requestFullscreen.mockRejectedValueOnce(new TypeError('no'));
    await expect(platform.setFullScreen(true)).resolves.toBe(false);
    Object.assign(document, { documentElement: {} });
    await expect(platform.setFullScreen(true)).resolves.toBe(false);
  });

  it('reports each change with where the page is now, until unsubscribed', () => {
    const { platform, document } = screenWindow();
    const listener = vi.fn();
    const unsubscribe = platform.onFullScreenChange(listener);
    const [type, changed] = document.addEventListener.mock.calls[0] ?? [];
    expect(type).toBe('fullscreenchange');
    changed?.();
    document.fullscreenElement = document.documentElement;
    changed?.();
    expect(listener.mock.calls).toEqual([[false], [true]]);
    unsubscribe();
    expect(document.removeEventListener).toHaveBeenCalledWith('fullscreenchange', changed);
  });
});

describe('playTones', () => {
  function audioWindow(state = 'running') {
    const made: { frequency: number; start: number; stop: number; level: number; end: number }[] =
      [];
    const outputs: { disconnect: ReturnType<typeof vi.fn> }[] = [];
    let resumed: () => void = () => undefined;
    let refused: () => void = () => undefined;
    const audio = {
      state,
      currentTime: 10,
      destination: {},
      resume: vi.fn(
        () =>
          new Promise<void>((resolve, reject) => {
            resumed = resolve;
            refused = () => {
              reject(new Error('not allowed'));
            };
          }),
      ),
      createGain: vi.fn(() => {
        const node = {
          level: 0,
          end: 0,
          gain: {
            setValueAtTime: (value: number) => {
              node.level = value;
            },
            linearRampToValueAtTime: (value: number, at: number) => {
              expect(value).toBe(0);
              node.end = at;
            },
          },
          to: null as object | null,
          connect: (to: object) => {
            node.to = to;
          },
          disconnect: vi.fn(),
        };
        outputs.push(node);
        return node;
      }),
      createOscillator: vi.fn(() => {
        const note = { frequency: 0, start: 0, stop: 0, level: 0, end: 0 };
        made.push(note);
        let level = { level: 0, end: 0 };
        return {
          frequency: {
            set value(hz: number) {
              note.frequency = hz;
            },
          },
          connect: (node: { level: number; end: number }) => {
            level = node;
          },
          start: (at: number) => {
            note.start = at;
          },
          stop: (at: number) => {
            note.stop = at;
            note.level = level.level;
            note.end = level.end;
          },
        };
      }),
    };
    let now = 1000;
    const AudioContext = vi.fn(function () {
      return audio;
    });
    const win = { AudioContext, performance: { now: () => now } } as unknown as Window;
    return {
      platform: createBrowserPlatform(win),
      audio,
      made,
      outputs,
      AudioContext,
      wake: async (afterMs: number) => {
        now += afterMs;
        resumed();
        await Promise.resolve();
      },
      refuse: async () => {
        refused();
        await Promise.resolve();
      },
    };
  }

  const tones = [
    { atMs: 0, durationMs: 100, frequencyHz: 440, gain: 0.5 },
    { atMs: 200, durationMs: 100, frequencyHz: 880, gain: 0.25 },
    { atMs: 500, durationMs: 100, frequencyHz: 660, gain: 0.1 },
  ];

  it('makes one context at the first sound, and schedules each tone on its clock', () => {
    const { platform, AudioContext, made } = audioWindow();
    expect(AudioContext).not.toHaveBeenCalled();
    platform.playTones(tones.slice(0, 2));
    platform.playTones([]);
    expect(AudioContext).toHaveBeenCalledOnce();
    expect(made).toEqual([
      { frequency: 440, start: 10, stop: 10.1, level: 0.5, end: 10.1 },
      { frequency: 880, start: 10.2, stop: 10.3, level: 0.25, end: 10.3 },
    ]);
  });

  it('silences everything at once when stopped', () => {
    const { platform, outputs, audio } = audioWindow();
    const stop = platform.playTones(tones);
    const [output] = outputs as unknown as { to: object; disconnect: () => void }[];
    expect(output?.to).toBe(audio.destination);
    // Each tone's level goes into that one node.
    for (const level of outputs.slice(1) as unknown as { to: object }[]) {
      expect(level.to).toBe(output);
    }
    expect(output?.disconnect).not.toHaveBeenCalled();
    stop?.();
    expect(output?.disconnect).toHaveBeenCalledOnce();
  });

  it('leaves out what has gone by when the context wakes late, so nothing comes in a burst', async () => {
    const { platform, made, wake } = audioWindow('suspended');
    platform.playTones(tones);
    expect(made).toEqual([]);
    await wake(250);
    // The first is over, the second has 50 ms left, the third is still to come.
    expect(made.map((note) => note.frequency)).toEqual([880, 660]);
    expect(made[0]?.start).toBeCloseTo(10);
    expect(made[0]?.stop).toBeCloseTo(10.05);
    expect(made[1]?.start).toBeCloseTo(10.25);
  });

  it('plays a short sound whole when the context wakes a little late, and not at all when much too late', async () => {
    // As long as the chime for a result, which is over before Firefox has woken up.
    const chime = tones.slice(0, 2);
    const soon = audioWindow('suspended');
    soon.platform.playTones(chime);
    await soon.wake(400);
    expect(soon.made.map(({ start, stop }) => [start, stop])).toEqual([
      [10, 10.1],
      [10.2, 10.3],
    ]);
    const late = audioWindow('suspended');
    late.platform.playTones(chime);
    await late.wake(5000);
    expect(late.made).toEqual([]);
  });

  it('plays nothing that was stopped while the context was asleep', async () => {
    const { platform, made, wake } = audioWindow('suspended');
    platform.playTones(tones)?.();
    await wake(0);
    expect(made).toEqual([]);
  });

  it('stays quiet when the browser will not wake the context', async () => {
    const { platform, made, refuse } = audioWindow('suspended');
    expect(platform.playTones(tones)).not.toBeNull();
    await refuse();
    expect(made).toEqual([]);
  });

  it('answers null where there is no sound, or it throws', () => {
    expect(createBrowserPlatform({} as Window).playTones(tones)).toBeNull();
    const { platform, audio } = audioWindow();
    audio.createOscillator.mockImplementationOnce(() => {
      throw new Error('no more');
    });
    expect(platform.playTones(tones)).toBeNull();
  });
});

describe('updates', () => {
  const versions = ['VERSION_DETECTED', 'VERSION_INSTALLATION_FAILED', 'NO_NEW_VERSION_DETECTED'];

  it('reports only a version that is ready, until unsubscribed', () => {
    const versionUpdates = new Subject<VersionEvent>();
    const listener = vi.fn();
    const stop = createBrowserPlatform(window, { versionUpdates }).onUpdateReady(listener);
    for (const type of versions) versionUpdates.next({ type } as VersionEvent);
    expect(listener).not.toHaveBeenCalled();
    versionUpdates.next({ type: 'VERSION_READY' } as VersionEvent);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    versionUpdates.next({ type: 'VERSION_READY' } as VersionEvent);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('has nothing to report without a service worker', () => {
    const stop = createBrowserPlatform(window).onUpdateReady(vi.fn());
    expect(stop).not.toThrow();
  });

  it('loads the page again, and says when it cannot', () => {
    const reload = vi.fn();
    const win = { location: { reload } } as unknown as Window;
    expect(createBrowserPlatform(win).reload()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    reload.mockImplementation(() => {
      throw new Error('refused');
    });
    expect(createBrowserPlatform(win).reload()).toBe(false);
  });
});
