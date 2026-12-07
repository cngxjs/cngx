/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

// Runs in a real Chromium (the `test-geometry` target). The listbox and menu
// scheme blocks match any element, like the foundation, and the kbd hint,
// separator and checked colour read their foundation token at the use site,
// so a dark or light island paints its own values instead of the root's.
// Before, a `.dark` island under a light root kept the light tints and a kbd
// hint at 2.43:1 on the dark surface.

const EMBER = 'oklch(0.66 0.19 50)';
const EMBER_DARK = 'oklch(0.72 0.18 50)';

const mix = (primary: string, percent: number): string =>
  `color-mix(in oklch, ${primary} ${percent}%, transparent)`;

@Component({
  selector: 'cngx-list-scheme-island-host',
  standalone: true,
  styleUrls: ['../../../core/theming/system-tokens.css', './cngx-listbox.css', './cngx-menu.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="root-surface" style="background: var(--cngx-color-surface)">
      <div cngxMenu class="root-menu">
        <div cngxMenuItem class="cngx-menu-item--highlighted root-item">
          <span class="cngx-menu-item__label">Copy</span>
          <kbd class="cngx-menu-item__kbd root-kbd">Ctrl+C</kbd>
        </div>
      </div>
      @for (island of islands; track island.id) {
        <section
          [attr.class]="island.cls"
          [attr.data-color-scheme]="island.scheme"
          [attr.data-island]="island.id"
          style="background: var(--cngx-color-surface)"
        >
          <span class="probe-muted" style="color: var(--cngx-color-text-muted)"></span>
          <span class="probe-border" style="color: var(--cngx-color-border)"></span>
          <span class="probe-primary" style="color: var(--cngx-color-primary)"></span>
          <div cngxListbox>
            <div cngxOption class="cngx-option--highlighted opt-cursor">Apple</div>
            <div cngxOption class="cngx-option--selected opt-selected">Banana</div>
          </div>
          <div cngxMenu>
            <div cngxMenuItem class="cngx-menu-item--highlighted menu-cursor">
              <span class="cngx-menu-item__label">Copy</span>
              <kbd class="cngx-menu-item__kbd menu-kbd">Ctrl+C</kbd>
            </div>
            <div cngxMenuSeparator class="menu-separator"></div>
            <div cngxMenuItemCheckbox class="cngx-menu-item--checked">
              <span class="cngx-menu-item__indicator menu-indicator"></span>
              <span class="cngx-menu-item__label">Wrap</span>
            </div>
          </div>
        </section>
      }
    </div>
  `,
})
class ListSchemeIslandHost {
  protected readonly islands = [
    { id: 'class-dark', cls: 'dark', scheme: null },
    { id: 'attr-dark', cls: null, scheme: 'dark' },
    { id: 'class-light', cls: 'light', scheme: null },
    { id: 'attr-light', cls: null, scheme: 'light' },
  ];
}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(ListSchemeIslandHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el;
}

const island = (root: ParentNode, id: string): HTMLElement => one(root, `[data-island="${id}"]`);

const bg = (scope: ParentNode, selector: string): string =>
  computedValue(one(scope, selector), 'background-color');

const ink = (scope: ParentNode, selector: string): string =>
  computedValue(one(scope, selector), 'color');

function expectIslandFollowsFoundation(scope: HTMLElement): void {
  expect(ink(scope, '.menu-kbd')).toBe(ink(scope, '.probe-muted'));
  expect(bg(scope, '.menu-separator')).toBe(ink(scope, '.probe-border'));
  expect(ink(scope, '.menu-indicator')).toBe(ink(scope, '.probe-primary'));
}

describe('listbox and menu tokens follow dark and light islands', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-color-scheme');
    mountedRoot?.remove();
    mountedRoot = null;
  });

  it.each(['class-dark', 'attr-dark'])(
    'a %s island under a light root paints the dark values',
    (id) => {
      const root = mount();
      const scope = island(root, id);
      expect(rasterise(bg(scope, '.opt-cursor'))).toEqual(rasterise(mix(EMBER_DARK, 18)));
      expect(rasterise(bg(scope, '.opt-selected'))).toEqual(rasterise(mix(EMBER_DARK, 28)));
      expect(rasterise(bg(scope, '.menu-cursor'))).toEqual(rasterise(mix(EMBER_DARK, 18)));
      expectIslandFollowsFoundation(scope);
    },
  );

  it.each(['class-dark', 'attr-dark'])('the kbd hint in a %s island clears 4.5:1', (id) => {
    const root = mount();
    const scope = island(root, id);
    const surface = computedValue(scope, 'background-color');
    const kbd = ink(scope, '.menu-kbd');
    expect(contrastRatio(kbd, surface)).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(kbd, composite(surface, bg(scope, '.menu-cursor'))),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['class-light', 'attr-light'])(
    'a %s island under a dark root paints the light values',
    (id) => {
      document.documentElement.setAttribute('data-color-scheme', 'dark');
      const root = mount();
      const scope = island(root, id);
      expect(rasterise(bg(scope, '.opt-cursor'))).toEqual(rasterise(mix(EMBER, 10)));
      expect(rasterise(bg(scope, '.opt-selected'))).toEqual(rasterise(mix(EMBER, 18)));
      expect(rasterise(bg(scope, '.menu-cursor'))).toEqual(rasterise(mix(EMBER, 10)));
      expectIslandFollowsFoundation(scope);
    },
  );

  it('a dark island does not inherit the light root separator or checked colour', () => {
    const root = mount();
    const dark = island(root, 'class-dark');
    const light = island(root, 'class-light');
    expect(bg(dark, '.menu-separator')).not.toBe(bg(light, '.menu-separator'));
    expect(ink(dark, '.menu-indicator')).not.toBe(ink(light, '.menu-indicator'));
    expect(ink(dark, '.menu-kbd')).not.toBe(ink(light, '.menu-kbd'));
  });

  it('the kbd hint on the light root cursor tint clears 4.5:1', () => {
    const root = mount();
    const surface = bg(root, '.root-surface');
    const kbd = ink(root, '.root-kbd');
    expect(contrastRatio(kbd, composite(surface, bg(root, '.root-item')))).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});
