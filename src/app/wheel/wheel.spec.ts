import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { textOf } from '../testing/dom';
import { Wheel } from './wheel';
import { opts } from '../testing/options';

async function render(labels: readonly string[], rotation = 0, durationMs = 0) {
  const fixture = TestBed.createComponent(Wheel);
  fixture.componentRef.setInput('options', opts(...labels));
  fixture.componentRef.setInput('rotation', rotation);
  fixture.componentRef.setInput('durationMs', durationMs);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Wheel', () => {
  it('draws one slice and one label per option', async () => {
    const element = await render(['Dishes', 'Trash', 'Laundry']);
    expect(element.querySelectorAll('path.slice')).toHaveLength(3);
    const labels = [...element.querySelectorAll('text.slice-label')].map(textOf);
    expect(labels).toEqual(['1. Dishes', '2. Trash', '3. Laundry']);
    expect([...element.querySelectorAll('.slice-number')].map(textOf)).toEqual(['1.', '2.', '3.']);
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Wheel with 3 options: Dishes, Trash, Laundry',
    );
    expect(element.querySelector('path.slice')?.getAttribute('data-color')).toBe('0');
    expect(element.querySelector('text.slice-label')?.getAttribute('transform')).toMatch(
      /^rotate\(-?[\d.]+ -?[\d.]+ -?[\d.]+\)$/,
    );
  });

  it('turns the transition off, not only to zero, when there is no time to take', async () => {
    const still = await render(['a', 'b'], 0, 0);
    expect(still.querySelector('.wheel-rotor')?.classList).toContain('is-still');
    TestBed.resetTestingModule();
    const turning = await render(['a', 'b'], 90, 4200);
    expect(turning.querySelector('.wheel-rotor')?.classList).not.toContain('is-still');
  });

  it('shrinks only the labels that would not fit', async () => {
    const element = await render(['Dishes', 'Take out the trash', 'Laundry']);
    const sizes = [...element.querySelectorAll('text.slice-label')].map((label) =>
      Number(label.getAttribute('font-size')),
    );
    expect(sizes[0]).toBe(11);
    expect(sizes[1]).toBeLessThan(11);
    expect(sizes[2]).toBe(11);
  });

  it('sizes the numbered label, which high contrast shows, to fit as well', async () => {
    const element = await render(['Dishes', 'Take out the trash', 'Laundry']);
    for (const label of element.querySelectorAll<SVGElement>('text.slice-label')) {
      const numbered = Number.parseFloat(label.style.getPropertyValue('--wom-numbered-size'));
      expect(numbered).toBeLessThanOrEqual(Number(label.getAttribute('font-size')));
      expect(numbered).toBeGreaterThan(0);
    }
  });

  it('applies the rotation and transition time', async () => {
    const element = await render(['a', 'b'], 1890, 4200);
    const rotor = element.querySelector<SVGGElement>('g.wheel-rotor');
    expect(rotor?.style.transform).toBe('rotate(1890deg)');
    expect(rotor?.style.transitionDuration).toBe('4200ms');
  });

  it('keeps a lone label level and below the hub, however far the wheel has turned', async () => {
    const element = await render(['Dishes'], 1890);
    const label = element.querySelector('text.slice-label');
    expect(label?.getAttribute('transform')).toBe('rotate(-1890)');
    expect(label?.getAttribute('x')).toBe('0');
    expect(label?.getAttribute('y')).toBe('40');
  });

  it('sizes slices by weight, names the weights, and leaves thin slices unlabelled', async () => {
    const fixture = TestBed.createComponent(Wheel);
    fixture.componentRef.setInput('options', [
      { label: 'a', weight: 10, paused: false },
      { label: 'b', weight: 10, paused: false },
      { label: 'c', weight: 10, paused: false },
      { label: 'd', weight: 10, paused: false },
      // 360 / 41 = 8.8 degrees.
      { label: 'thin', weight: 1, paused: false },
    ]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('path.slice')).toHaveLength(5);
    expect([...element.querySelectorAll('text.slice-label')].map(textOf)).toEqual([
      '1. a',
      '2. b',
      '3. c',
      '4. d',
    ]);
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Wheel with 5 options: a \u00d710, b \u00d710, c \u00d710, d \u00d710, thin',
    );
  });

  it('draws an empty wheel', async () => {
    const element = await render([]);
    expect(element.querySelectorAll('path.slice')).toHaveLength(0);
    expect(element.querySelector('circle.slice-empty')).not.toBeNull();
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toBe('Empty wheel');
  });
});
