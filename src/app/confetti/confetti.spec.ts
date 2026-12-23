import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { FakePlatform } from '../testing/fake-platform';
import { WheelStore } from '../wheel/wheel.store';
import { CONFETTI_MS, Confetti, PIECES } from './confetti';

describe('Confetti', () => {
  let platform: FakePlatform;

  async function setup(confetti = true) {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const settings = TestBed.inject(SettingsStore);
    settings.set({ confetti });
    const store = TestBed.inject(WheelStore);
    const fixture = TestBed.createComponent(Confetti);
    const host = fixture.nativeElement as HTMLElement;
    const stable = () => fixture.whenStable();
    await stable();
    const pieces = () => [...host.querySelectorAll<HTMLElement>('.confetti-piece')];
    async function spin() {
      store.spin();
      await stable();
      platform.flushTimers();
      await stable();
    }
    return { fixture, host, settings, store, pieces, spin, stable };
  }

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('showers for a winner, hidden from screen readers, and is gone when done', async () => {
    const { host, pieces, spin, stable } = await setup();
    expect(host.classList).toContain('confetti');
    expect(pieces()).toEqual([]);
    await spin();
    expect(pieces()).toHaveLength(PIECES);
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(platform.timers.map((timer) => timer.delayMs)).toEqual([CONFETTI_MS]);
    platform.flushTimers();
    await stable();
    expect(pieces()).toEqual([]);
    expect(host.childElementCount).toBe(0);
  });

  it('places each piece by the random source', async () => {
    const { pieces, store, stable } = await setup();
    store.spin();
    // The first piece's six draws, in thousandths but for the colour.
    platform.randomValues = [250, 500, 500, 750, 750, 11];
    platform.flushTimers();
    await stable();
    const [first] = pieces();
    expect(first?.style.left).toBe('25%');
    expect(first?.style.animationDelay).toBe('200ms');
    expect(first?.style.animationDuration).toBe('2200ms');
    expect(first?.style.getPropertyValue('--wom-drift')).toBe('40px');
    expect(first?.style.getPropertyValue('--wom-turn')).toBe('180deg');
    expect(first?.getAttribute('data-color')).toBe('3');
  });

  it('clears the last shower when a new spin starts', async () => {
    const { pieces, store, spin, stable } = await setup();
    await spin();
    store.spin();
    await stable();
    expect(pieces()).toEqual([]);
    expect(platform.timers.map((timer) => timer.cancelled)).toEqual([true, false]);
  });

  it('shows none when it is off, and takes away what falls when switched off', async () => {
    const off = await setup(false);
    await off.spin();
    expect(off.pieces()).toEqual([]);
    off.settings.set({ confetti: true });
    await off.spin();
    expect(off.pieces()).toHaveLength(PIECES);
    off.settings.set({ confetti: false });
    await off.stable();
    expect(off.pieces()).toEqual([]);
  });

  it('shows none with reduced motion, switched on after the setting was stored', async () => {
    const { pieces, spin } = await setup();
    platform.reducedMotion = true;
    await spin();
    expect(pieces()).toEqual([]);
    expect(platform.timers).toEqual([]);
  });
});
