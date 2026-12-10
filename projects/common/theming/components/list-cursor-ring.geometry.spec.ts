/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

// Runs in a real Chromium (the `test-geometry` target). The option and menu
// cursor tints read about 1.1:1 against the surface, and the selected tint
// replaced the cursor tint on a selected row, so the cursor vanished there
// (review K11). The cursor now carries a second channel: a 2px inset ring in
// the strong primary rung, direction-neutral, at least 3:1 against the cursor
// tint, the selected tint and the surface in every scheme.

const BLUE = 'oklch(0.55 0.15 250)';

type Scheme = 'light-root' | 'dark-root' | 'dark-island';

const SCHEMES: readonly Scheme[] = ['light-root', 'dark-root', 'dark-island'];

@Component({
  selector: 'cngx-list-cursor-ring-host',
  standalone: true,
  styleUrls: ['../../../core/theming/system-tokens.css', './cngx-listbox.css', './cngx-menu.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <section
      class="scope"
      style="background: var(--cngx-color-surface); color: var(--cngx-color-text)"
    >
      <div cngxListbox>
        <div cngxOption class="cngx-option--highlighted opt-cursor">Apple</div>
        <div cngxOption class="cngx-option--selected opt-selected">Banana</div>
        <div cngxOption class="cngx-option--selected cngx-option--highlighted opt-both">Cherry</div>
        <div cngxOption class="opt-plain">Damson</div>
      </div>
      <div cngxMenu class="menu">
        <div cngxMenuItem class="cngx-menu-item--highlighted menu-cursor">
          <span class="cngx-menu-item__label">Copy</span>
        </div>
        <div cngxMenuItem class="menu-plain">
          <span class="cngx-menu-item__label">Paste</span>
        </div>
        <div
          cngxMenuItem
          class="cngx-menu-item--disabled cngx-menu-item--highlighted menu-disabled-cursor"
        >
          <span class="cngx-menu-item__label">Cut</span>
        </div>
      </div>
    </section>
  `,
})
class ListCursorRingHost {}

let mountedRoot: HTMLElement | null = null;

function mount(scheme: Scheme = 'light-root'): HTMLElement {
  if (scheme === 'dark-root') {
    document.documentElement.setAttribute('data-color-scheme', 'dark');
  }
  const fixture = TestBed.createComponent(ListCursorRingHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  if (scheme === 'dark-island') {
    one(mountedRoot, '.scope').classList.add('dark');
  }
  return mountedRoot;
}

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el;
}

const read = (root: ParentNode, selector: string, property: string): string =>
  computedValue(one(root, selector), property);

function outline(root: ParentNode, selector: string): [string, string, string, string] {
  return [
    read(root, selector, 'outline-style'),
    read(root, selector, 'outline-width'),
    read(root, selector, 'outline-offset'),
    read(root, selector, 'outline-color'),
  ];
}

afterEach(async () => {
  document.documentElement.removeAttribute('data-color-scheme');
  document.documentElement.removeAttribute('dir');
  document.documentElement.style.removeProperty('--cngx-color-primary');
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe.each(SCHEMES)('listbox and menu cursor ring, %s', (scheme) => {
  it('draws a 2px inset ring on the cursor option and the cursor menu item', () => {
    const root = mount(scheme);
    for (const selector of ['.opt-cursor', '.opt-both', '.menu-cursor']) {
      expect(read(root, selector, 'outline-style')).toBe('solid');
      expect(read(root, selector, 'outline-width')).toBe('2px');
      expect(read(root, selector, 'outline-offset')).toBe('-2px');
    }
  });

  it('draws no ring on a selected-only or a plain row', () => {
    const root = mount(scheme);
    expect(read(root, '.opt-selected', 'outline-style')).toBe('none');
    expect(read(root, '.opt-plain', 'outline-style')).toBe('none');
    expect(read(root, '.menu-plain', 'outline-style')).toBe('none');
  });

  it('tells a selected cursor row apart from a selected-only row (K11)', () => {
    const root = mount(scheme);
    expect(read(root, '.opt-both', 'background-color')).toBe(
      read(root, '.opt-selected', 'background-color'),
    );
    expect(outline(root, '.opt-both')).not.toEqual(outline(root, '.opt-selected'));
  });

  it('clears 3:1 against the cursor tint, the selected tint and the surface', () => {
    const root = mount(scheme);
    const surface = read(root, '.scope', 'background-color');
    const ring = read(root, '.opt-cursor', 'outline-color');
    expect(
      contrastRatio(ring, composite(surface, read(root, '.opt-cursor', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(ring, composite(surface, read(root, '.opt-both', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(ring, surface)).toBeGreaterThanOrEqual(3);
  });

  it('clears 3:1 on the menu against its cursor tint and its surface', () => {
    const root = mount(scheme);
    const surface = read(root, '.menu', 'background-color');
    const ring = read(root, '.menu-cursor', 'outline-color');
    expect(
      contrastRatio(ring, composite(surface, read(root, '.menu-cursor', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(ring, surface)).toBeGreaterThanOrEqual(3);
  });

  it('paints the same ring under dir="rtl"', () => {
    const ltr = mount(scheme);
    const expected = [outline(ltr, '.opt-cursor'), outline(ltr, '.menu-cursor')];
    mountedRoot?.remove();
    document.documentElement.setAttribute('dir', 'rtl');
    const rtl = mount(scheme);
    expect([outline(rtl, '.opt-cursor'), outline(rtl, '.menu-cursor')]).toEqual(expected);
  });
});

describe('cursor ring colour', () => {
  it('paints the strong primary rung of the default theme', () => {
    const root = mount();
    expect(rasterise(read(root, '.opt-cursor', 'outline-color'))).toEqual(
      rasterise('oklch(0.58 0.19 50)'),
    );
    expect(rasterise(read(root, '.menu-cursor', 'outline-color'))).toEqual(
      rasterise('oklch(0.58 0.19 50)'),
    );
  });

  it('follows a re-themed root primary', () => {
    document.documentElement.style.setProperty('--cngx-color-primary', BLUE);
    const root = mount();
    const expected = rasterise('oklch(0.58 0.15 250)');
    expect(rasterise(read(root, '.opt-cursor', 'outline-color'))).toEqual(expected);
    expect(rasterise(read(root, '.menu-cursor', 'outline-color'))).toEqual(expected);
  });

  it('takes the consumer ring token over the rung', () => {
    const root = mount();
    one(root, '.scope').style.setProperty('--cngx-option-cursor-ring-color', 'rgb(1, 2, 3)');
    one(root, '.scope').style.setProperty('--cngx-menu-item-cursor-ring-color', 'rgb(4, 5, 6)');
    expect(read(root, '.opt-cursor', 'outline-color')).toBe('rgb(1, 2, 3)');
    expect(read(root, '.menu-cursor', 'outline-color')).toBe('rgb(4, 5, 6)');
  });
});

describe.each([false, true])('cursor ring width token, forced colors %s', (forced) => {
  it('takes a consumer width on the ring and insets it by the same amount', async () => {
    if (forced) {
      await cdp().send('Emulation.setEmulatedMedia', {
        features: [{ name: 'forced-colors', value: 'active' }],
      });
    }
    expect(matchMedia('(forced-colors: active)').matches).toBe(forced);
    const root = mount();
    one(root, '.scope').style.setProperty('--cngx-option-cursor-ring-width', '3px');
    one(root, '.scope').style.setProperty('--cngx-menu-item-cursor-ring-width', '3px');
    for (const selector of ['.opt-cursor', '.menu-cursor']) {
      expect(read(root, selector, 'outline-style')).toBe('solid');
      expect(read(root, selector, 'outline-width')).toBe('3px');
      expect(read(root, selector, 'outline-offset')).toBe('-3px');
    }
  });
});

describe('cursor ring width token, forced disabled menu item', () => {
  it('takes a consumer width on the disabled cursor ring and insets it by the same amount', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    expect(matchMedia('(forced-colors: active)').matches).toBe(true);
    const root = mount();
    one(root, '.scope').style.setProperty('--cngx-menu-item-cursor-ring-width', '3px');
    expect(read(root, '.menu-disabled-cursor', 'outline-style')).toBe('solid');
    expect(read(root, '.menu-disabled-cursor', 'outline-width')).toBe('3px');
    expect(read(root, '.menu-disabled-cursor', 'outline-offset')).toBe('-3px');
  });
});
