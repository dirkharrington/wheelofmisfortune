import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { defaultState, writeState } from '../storage/persisted-state';
import { SettingsStore } from '../settings/settings.store';
import { required, textOf } from '../testing/dom';
import { FakePlatform } from '../testing/fake-platform';
import { WheelStore } from '../wheel/wheel.store';
import { Results } from './results';
import { EN } from '../i18n/en';

describe('Results', () => {
  let platform: FakePlatform;

  beforeEach(() => {
    platform = new FakePlatform();
  });

  /** Stores results newest first, then shows the panel. */
  async function setup(labels: string[], atMs = platform.nowMs) {
    const history = labels.map((label, i) => ({ label, atMs: atMs - i }));
    writeState(platform.storage, { ...defaultState(EN.samples), history });
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    const fixture = TestBed.createComponent(Results);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    await fixture.whenStable();
    const all = (selector: string) => [...host.querySelectorAll(selector)].map(textOf);
    const toggle = () => host.querySelector<HTMLButtonElement>('.results-toggle');
    async function click(element: HTMLElement | null, detail = 1) {
      required(element).dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
      await fixture.whenStable();
    }
    return { fixture, host, all, toggle, click, store: TestBed.inject(WheelStore) };
  }

  const names = (length: number) => Array.from({ length }, (_, i) => `n${String(i)}`);

  it('says there are no spins yet, with no headings, note or buttons', async () => {
    const { host, all } = await setup([]);
    expect(all('.panel-title')).toEqual(['Recent results 0 / 100']);
    expect(all('.history-list li')).toEqual(['No spins yet.']);
    expect(host.querySelector('h3, .results-note, .count-list, button')).toBeNull();
  });

  it('counts each name, read out as "Pizza, 2 times", under its own headings', async () => {
    const { all, host } = await setup(['Pizza', 'Sushi', 'pizza']);
    expect(all('h3')).toEqual(['How often', 'Newest first']);
    expect(all('.count-label')).toEqual(['Pizza', 'Sushi']);
    expect(all('.count-times [aria-hidden="true"]')).toEqual(['2', '1']);
    expect(all('.count-times .visually-hidden')).toEqual([', 2 times', ', 1 time']);
    expect(all('.history-label')).toEqual(['Pizza', 'Sushi', 'pizza']);
    expect(all('.results-note')).toEqual(['Counted over the 3 spins kept here, 100 at most.']);
    expect(all('.panel-count')).toEqual(['3 / 100']);
    expect(host.querySelector('[aria-live] .count-list, .count-list[aria-live]')).toBeNull();
  });

  it('says "1 spin" for one', async () => {
    const { all } = await setup(['Pizza']);
    expect(all('.results-note')).toEqual(['Counted over the 1 spin kept here, 100 at most.']);
  });

  it('has no button to show more at 10 results', async () => {
    const { all, toggle } = await setup(names(10));
    expect(toggle()).toBeNull();
    expect(all('.history-item')).toHaveLength(10);
    expect(all('.count-item')).toHaveLength(10);
  });

  it('shows and hides everything with one button above the lists, which keeps focus', async () => {
    const { all, host, toggle, click } = await setup(names(37));
    const button = required(toggle());
    expect(textOf(button)).toBe('Show all results');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(all('.history-item')).toHaveLength(10);
    expect(all('.count-item')).toHaveLength(10);
    const list = required(host.querySelector('.count-list'));
    expect(button.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    button.focus();
    await click(button);
    expect(textOf(button)).toBe('Show fewer results');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(all('.history-item')).toHaveLength(37);
    expect(all('.count-item')).toHaveLength(37);
    expect(document.activeElement).toBe(button);

    // The second click of a double-click.
    await click(button, 2);
    expect(all('.history-item')).toHaveLength(37);

    await click(button);
    expect(all('.history-item')).toHaveLength(10);
    expect(all('.count-item')).toHaveLength(10);
    expect(document.activeElement).toBe(button);
  });

  it.each([
    [['es-MX', 'en-US'], 'es-MX'],
    [['en-GB'], 'en-GB'],
  ])(
    'gives the time alone for today, and the date with it for another day: %j',
    async (preferred, locale) => {
      platform.preferredLanguages = preferred;
      const noon = new Date(2026, 5, 15, 12, 0).getTime();
      platform.nowMs = noon;
      const yesterday = new Date(2026, 5, 14, 12, 0).getTime();
      writeState(platform.storage, {
        ...defaultState(EN.samples),
        history: [
          { label: 'today', atMs: noon },
          { label: 'before', atMs: yesterday },
        ],
      });
      TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
      const fixture = TestBed.createComponent(Results);
      await fixture.whenStable();
      const times = () =>
        [...(fixture.nativeElement as HTMLElement).querySelectorAll('time')].map(textOf);
      const time = { hour: 'numeric', minute: '2-digit' } as const;
      const expected = (language: string) =>
        [
          new Intl.DateTimeFormat(language, time).format(noon),
          new Intl.DateTimeFormat(language, { ...time, month: 'short', day: 'numeric' }).format(
            yesterday,
          ),
        ].map((text) => text.replace(/\s+/g, ' '));
      expect(times()).toEqual(expected(locale));

      // Chosen, though the browser doesn't have it for one of the two: then the plain one.
      TestBed.inject(SettingsStore).set({ language: 'es' });
      await fixture.whenStable();
      expect(times()).toEqual(expected(locale === 'es-MX' ? 'es-MX' : 'es'));
    },
  );
});
