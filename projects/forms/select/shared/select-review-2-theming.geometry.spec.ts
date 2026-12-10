/// <reference types="@vitest/browser-playwright" />

import { Component, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

import { CngxSelectOption } from '../declarative/option.component';
import { CngxSelectShell } from '../select-shell/select-shell.component';
import { CngxSelect } from '../single-select/select.component';
import { CngxTreeSelect } from '../tree-select/tree-select.component';
import type { CngxSelectOptionDef } from './option.model';

// Runs in a real Chromium (the `test-geometry` target). Pins the strand-B
// theming contract: a host-set token reaches the panel (E2), a colour-scheme
// island paints the panel in its own scheme with legible text (E1), the error
// text tier clears 4.5:1 on white (E3), the skeleton shimmer follows the actual
// panel scheme not the OS alone (E4), and the keyboard-active row (its inset
// cursor ring) and the tree container carry a visible affordance (E5). Every
// case is green after Phase 2.

const HARNESS_STYLES = [
  '../../../core/theming/layers.css',
  '../../../core/theming/system-tokens.css',
  '../../../core/theming/reset.css',
  '../../../core/theming/base.css',
  '../../theming/components/cngx-field-affix.css',
  '../../theming/components/cngx-field-skin.css',
  './select-base.css',
  '../tree-select/tree-select-panel.component.css',
];

const OPTIONS: CngxSelectOptionDef<string>[] = [
  { value: 'red', label: 'Red' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue', disabled: true },
];

interface Openable {
  open(): void;
}

@Component({
  selector: 'cngx-select-theming-host',
  standalone: true,
  imports: [CngxSelect, CngxTreeSelect, CngxSelectShell, CngxSelectOption],
  styleUrls: HARNESS_STYLES,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      [attr.data-color-scheme]="scheme()"
      style="display: block; inline-size: 20rem; padding: 1rem; background: var(--cngx-color-surface)"
    >
      @switch (variant()) {
        @case ('select') {
          <cngx-select
            #v
            [label]="'C'"
            [options]="options"
            [value]="value()"
            [loading]="loading()"
            [loadingVariant]="loading() ? 'skeleton' : 'spinner'"
            [skeletonRowCount]="3"
            [style.--cngx-select-panel-max-height]="maxHeight()"
          />
        }
        @case ('tree') {
          <cngx-tree-select #v [label]="'C'" [nodes]="options" [nodeIdFn]="nodeId" />
        }
      }
      <span class="probe-white" style="color: #000; background: #fff"></span>
      <span class="probe-error" style="background: #fff; color: var(--cngx-select-error-color)"></span>
      <span
        class="probe-option-error"
        style="background: #fff; color: var(--cngx-select-option-error-color)"
      ></span>
    </div>
  `,
})
class ThemingHost {
  readonly options = OPTIONS;
  readonly variant = signal<'select' | 'tree'>('select');
  readonly scheme = signal<string | null>(null);
  readonly loading = signal(false);
  readonly value = signal<string | undefined>(undefined);
  readonly maxHeight = signal<string | null>(null);
  readonly nodeId = (value: unknown): string => String(value);
  readonly select = viewChild.required<Openable>('v');
}

// -- colour helpers (resolve any CSS colour via a canvas, then WCAG contrast) --

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

function resolveColour(value: string): Rgba {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: a / 255 };
}

function over(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a + bg.a * (1 - fg.a);
  const mix = (f: number, b: number) => (f * fg.a + b * bg.a * (1 - fg.a)) / (a || 1);
  return { r: mix(fg.r, bg.r), g: mix(fg.g, bg.g), b: mix(fg.b, bg.b), a };
}

function luminance({ r, g, b }: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function colourOf(el: Element, property: string): Rgba {
  return resolveColour(computedValue(el, property));
}

let mountedRoot: HTMLElement | null = null;

function mount(configure?: (host: ThemingHost) => void) {
  const fixture = TestBed.createComponent(ThemingHost);
  configure?.(fixture.componentInstance);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
  return fixture;
}

async function nextFrame(): Promise<void> {
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
}

async function open(fixture: { componentInstance: ThemingHost; detectChanges(): void }) {
  fixture.componentInstance.select().open();
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
  await nextFrame();
}

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`${selector} did not render`);
  return el;
}

async function emulateScheme(value: 'light' | 'dark') {
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value }],
  });
}

afterEach(async () => {
  mountedRoot?.remove();
  mountedRoot = null;
  document.documentElement.style.removeProperty('--cngx-color-surface');
  document.documentElement.style.removeProperty('--cngx-color-text');
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe('select review 2 theming', () => {
  // E1 - a dark island on a light page paints the panel in the island's dark
  // scheme (the delegating tokens re-resolve there) and keeps the row text
  // legible: the enabled row clears 4.5:1, the disabled row clears its
  // practical floor (up from the ~1.0:1 light-on-light the frozen :root value
  // produced inside the island).
  it('E1: a dark island paints the panel dark with legible text', async () => {
    const fixture = mount((h) => h.scheme.set('dark'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    const option = one(panel, '.cngx-select__option:not([aria-disabled="true"])');
    const panelBg = colourOf(panel, 'background-color');
    expect(luminance(panelBg)).toBeLessThan(0.35);
    const text = over(colourOf(option, 'color'), panelBg);
    expect(contrast(text, panelBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('E1: island disabled-option text stays legible on the dark panel', async () => {
    const fixture = mount((h) => h.scheme.set('dark'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    const disabled = one(panel, '.cngx-select__option[aria-disabled="true"]');
    const panelBg = colourOf(panel, 'background-color');
    const text = over(colourOf(disabled, 'color'), panelBg);
    expect(contrast(text, panelBg)).toBeGreaterThanOrEqual(2.5);
  });

  // E2 - a host-set max-height reaches the panel.
  it('E2: a host-set panel max-height reaches the panel', async () => {
    const fixture = mount((h) => h.maxHeight.set('30rem'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    expect(computedValue(one(root, '.cngx-select__panel'), 'max-height')).toBe('480px');
  });

  // E3 - error text reads the danger-text tier (>= 4.5:1 on white).
  it('E3: the select error colour clears 4.5:1 on white', () => {
    const root = mount().nativeElement as HTMLElement;
    const white = colourOf(one(root, '.probe-white'), 'background-color');
    expect(contrast(colourOf(one(root, '.probe-error'), 'color'), white)).toBeGreaterThanOrEqual(4.5);
  });

  it('E3: the option error colour clears 4.5:1 on white', () => {
    const root = mount().nativeElement as HTMLElement;
    const white = colourOf(one(root, '.probe-white'), 'background-color');
    expect(
      contrast(colourOf(one(root, '.probe-option-error'), 'color'), white),
    ).toBeGreaterThanOrEqual(4.5);
  });

  // E4 - the skeleton shimmer follows the actual panel scheme, not the OS
  // alone. A consumer light theme (a light surface + dark text pinned on :root,
  // no `data-color-scheme` attribute) under OS dark must keep a DARKENING
  // shimmer on its light panel; the old OS-keyed swap flipped it to
  // alpha-on-white and it dissolved.
  it('E4: a light panel keeps a darkening skeleton shimmer under OS dark', async () => {
    await emulateScheme('dark');
    document.documentElement.style.setProperty('--cngx-color-surface', 'oklch(0.99 0 0)');
    document.documentElement.style.setProperty('--cngx-color-text', 'oklch(0.2 0.01 250)');
    const fixture = mount((h) => h.loading.set(true));
    await open(fixture);
    const panel = one(fixture.nativeElement as HTMLElement, '.cngx-select__panel');
    const row = one(panel, '.cngx-select__skeleton-row');
    const panelBg = colourOf(panel, 'background-color');
    const stop = computedValue(row, 'background-image').match(
      /(?:oklch|oklab|rgba?|color)\([^)]*\)/,
    )?.[0];
    expect(stop, 'skeleton gradient has a resolvable colour stop').toBeTruthy();
    const shimmer = over(resolveColour(stop!), panelBg);
    // A light panel: the shimmer must darken it (sit below the panel luminance),
    // not lighten it toward invisibility.
    expect(luminance(shimmer)).toBeLessThan(luminance(panelBg));
  });

  // E5 - the keyboard-active row carries a >= 3:1 affordance: the inset
  // cursor ring sits on the row tint and next to the panel.
  it('E5: the active row ring clears 3:1 against the row tint and the panel', async () => {
    const fixture = mount();
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    const panelBg = colourOf(panel, 'background-color');
    const option = one(panel, '.cngx-select__option:not([aria-disabled="true"])');
    option.classList.add('cngx-option--highlighted');
    const rowBg = over(colourOf(option, 'background-color'), panelBg);
    expect(computedValue(option, 'outline-style')).toBe('solid');
    expect(computedValue(option, 'outline-width')).toBe('2px');
    const ring = colourOf(option, 'outline-color');
    expect(ring.a).toBe(1);
    expect(contrast(ring, rowBg)).toBeGreaterThanOrEqual(3);
    expect(contrast(ring, panelBg)).toBeGreaterThanOrEqual(3);
  });

  it('E5: the ring clears 3:1 on a selected and active single-value row', async () => {
    const fixture = mount((h) => h.value.set('red'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    const panelBg = colourOf(panel, 'background-color');
    const option = one(panel, '.cngx-select__option[aria-selected="true"]');
    option.classList.add('cngx-option--highlighted');
    const rowBg = over(colourOf(option, 'background-color'), panelBg);
    const ring = colourOf(option, 'outline-color');
    expect(contrast(ring, rowBg)).toBeGreaterThanOrEqual(3);
  });

  it('E5: the active tree node ring clears 3:1 against the node tint and the panel', async () => {
    const fixture = mount((h) => h.variant.set('tree'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    const panelBg = colourOf(panel, 'background-color');
    const node = one(panel, '.cngx-tree-select__node:not([aria-disabled="true"])');
    node.classList.add('cngx-tree-select__node--active');
    const nodeBg = over(colourOf(node, 'background-color'), panelBg);
    expect(computedValue(node, 'outline-style')).toBe('solid');
    expect(computedValue(node, 'outline-width')).toBe('2px');
    expect(computedValue(node, 'outline-offset')).toBe('-2px');
    const ring = colourOf(node, 'outline-color');
    expect(contrast(ring, nodeBg)).toBeGreaterThanOrEqual(3);
    expect(contrast(ring, panelBg)).toBeGreaterThanOrEqual(3);
  });

  it('the active tree node takes a consumer ring width on the panel', async () => {
    const fixture = mount((h) => h.variant.set('tree'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const panel = one(root, '.cngx-select__panel');
    panel.style.setProperty('--cngx-option-cursor-ring-width', '3px');
    const node = one(panel, '.cngx-tree-select__node:not([aria-disabled="true"])');
    node.classList.add('cngx-tree-select__node--active');
    expect(computedValue(node, 'outline-width')).toBe('3px');
    expect(computedValue(node, 'outline-offset')).toBe('-3px');
  });

  // E5 - the tree container keeps a focus-visible outline.
  it('E5: the tree container shows a focus-visible outline', async () => {
    const fixture = mount((h) => h.variant.set('tree'));
    const root = fixture.nativeElement as HTMLElement;
    await open(fixture);
    const tree = one(root, '.cngx-tree-select__tree');
    tree.focus({ focusVisible: true } as FocusOptions);
    expect(computedValue(tree, 'outline-style')).not.toBe('none');
    expect(parseFloat(computedValue(tree, 'outline-width'))).toBeGreaterThan(0);
  });
});
