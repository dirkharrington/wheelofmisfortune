import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeQr, qrPath } from '../domain/qr';
import { PLATFORM } from '../platform/platform';
import { required, textOf } from '../testing/dom';
import { FakePlatform } from '../testing/fake-platform';
import { opts } from '../testing/options';
import { WheelStore } from '../wheel/wheel.store';
import { ShareLink } from './share-link';

describe('ShareLink', () => {
  let platform: FakePlatform;

  beforeEach(() => {
    platform = new FakePlatform();
  });

  afterEach(() => {
    document.querySelectorAll('body > div').forEach((host) => {
      host.remove();
    });
  });

  async function setup(...labels: string[]) {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const store = TestBed.inject(WheelStore);
    store.replaceOptions(opts(...labels));
    const fixture = TestBed.createComponent(ShareLink);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    await fixture.whenStable();
    const toggle = required(host.querySelector<HTMLButtonElement>('.share-code-toggle'));
    const copy = required(host.querySelector('button'));
    const status = () => textOf(required(host.querySelector('.share-status')));
    const svg = () => host.querySelector('svg');
    async function click(target: HTMLElement, detail = 1) {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
      await fixture.whenStable();
    }
    return { fixture, host, store, toggle, copy, status, svg, click };
  }

  it('draws exactly the address that Copy link copies', async () => {
    const { toggle, copy, svg, click } = await setup('pizza', 'sushi');
    await click(copy);
    await click(toggle);
    const code = required(encodeQr(required(platform.copied[0] ?? null)));
    expect(svg()?.querySelector('path')?.getAttribute('d')).toBe(qrPath(code));
  });

  it('is a named image of whole pixels, with a ground and a hint, read out as shown', async () => {
    const { toggle, host, status, svg, click } = await setup('a');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-describedby')).toBe('wom-share-note');
    await click(toggle);

    const drawing = required(svg());
    const modules = Number(drawing.getAttribute('viewBox')?.split(' ')[2]);
    const width = Number(drawing.getAttribute('width'));
    expect(drawing.getAttribute('role')).toBe('img');
    expect(drawing.getAttribute('aria-label')).toBe('QR code for the link to this wheel');
    expect(drawing.getAttribute('height')).toBe(String(width));
    expect(width).toBe(modules * Math.floor(272 / modules));
    expect(drawing.querySelector('rect')?.getAttribute('width')).toBe(String(modules));
    expect(textOf(required(host.querySelector('.share-code-hint')))).toBe(
      'Scan it with another device to open this wheel.',
    );
    expect(status()).toBe('QR code shown.');
    expect(host.querySelector('.share-status')?.classList).toContain('visually-hidden');
    expect(textOf(toggle)).toBe('Hide QR code');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(toggle);
  });

  it('closes by the same button, and ignores the second click of a double-click', async () => {
    const { toggle, status, svg, click } = await setup('a');
    await click(toggle);
    await click(toggle, 2);
    expect(svg()).not.toBeNull();
    await click(toggle);
    expect(svg()).toBeNull();
    expect(status()).toBe('');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves a later message when it is closed', async () => {
    const { toggle, copy, status, click } = await setup('a');
    await click(toggle);
    await click(copy);
    await click(toggle);
    expect(status()).toBe('Link copied.');
  });

  it('goes when the options change, and does not come back', async () => {
    const { toggle, store, status, svg, fixture, click } = await setup('a', 'b');
    await click(toggle);
    store.remove('b');
    await fixture.whenStable();
    expect(svg()).toBeNull();
    expect(status()).toBe('');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    store.undoOptions();
    await fixture.whenStable();
    expect(svg()).toBeNull();
  });

  it('says that paused options are left out', async () => {
    const { toggle, store, host, status, fixture, click } = await setup('a', 'b');
    store.setPaused('b', true);
    await fixture.whenStable();
    await click(toggle);
    expect(textOf(required(host.querySelector('.share-code-hint')))).toBe(
      'Scan it with another device to open this wheel. Paused options are left out.',
    );
    expect(status()).toBe('QR code shown. Paused options are left out.');
  });

  it.each([
    [
      'a wheel too big',
      Array.from({ length: 24 }, (_, i) => `${String(i + 10)}${'w'.repeat(38)}`),
      'This wheel is too big for a QR code. Copy the link instead.',
    ],
    ['nothing to share', [], "Add an option that isn't paused, then copy the link."],
    [
      'a hidden character',
      ['pi\u200Bzza'],
      'An option has a hidden character or nothing to see, so no link was made. Edit or remove it, then try again.',
    ],
  ])('draws nothing for %s, and says why', async (_name, labels, message) => {
    const { toggle, status, svg, host, click } = await setup(...labels);
    await click(toggle);
    expect(svg()).toBeNull();
    expect(status()).toBe(message);
    expect(host.querySelector('.share-status')?.classList).toContain('is-error');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});
