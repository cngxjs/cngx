/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

// Runs in a real Chromium (the `test-geometry` target) against the M3 system
// tokens and the working-tree system, option and menu bridges
// (`./list-bridge-paint.spec-host.scss`). The M3 state layer alone stays at
// 1.05-1.42:1 against the selected fill and the plain row, so the cursor ring
// stays under the bridge: it paints `--mat-sys-primary` through the system
// bridge (`--cngx-color-primary-strong`), with no component bridge token. The
// host loads `layers.css` first, so the spec also proves the system bridge
// (`cngx.components`) wins over the core tokens (`cngx.tokens`, OS-dark block
// included). The bridged `[cngxMenu]` drops its border for mat-menu fidelity;
// under forced colors the shadow goes too, so the bridge restores a CanvasText
// edge there, and an unlayered host strip (`--cngx-menu-border: 0`) still wins.

const SCHEMES = ['light', 'dark'] as const;

@Component({
  selector: 'cngx-list-bridge-paint-host',
  standalone: true,
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../../core/theming/system-tokens.css',
    './cngx-listbox.css',
    './cngx-menu.css',
    './list-bridge-paint.spec-host.scss',
  ],
  // Unlayered, as the breadcrumb overflow host strip is.
  styles: ['.menu-strip { --cngx-menu-border: 0; }'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <span class="probe-primary" style="color: var(--mat-sys-primary)"></span>
    <span class="probe-secondary" style="background: var(--mat-sys-secondary-container)"></span>
    <div
      class="panel"
      style="background: var(--mat-sys-surface-container); color: var(--mat-sys-on-surface)"
    >
      <div cngxListbox>
        <div cngxOption class="cngx-option--highlighted opt-cursor">Apple</div>
        <div cngxOption class="cngx-option--selected cngx-option--highlighted opt-both">Banana</div>
      </div>
    </div>
    <div cngxMenu class="menu">
      <div cngxMenuItem class="cngx-menu-item--highlighted menu-cursor">
        <span class="cngx-menu-item__label">Copy</span>
      </div>
    </div>
    <div cngxMenu class="menu-strip">
      <div cngxMenuItem><span class="cngx-menu-item__label">Paste</span></div>
    </div>
  `,
})
class ListBridgePaintHost {}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(ListBridgePaintHost);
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

const read = (root: ParentNode, selector: string, property: string): string =>
  computedValue(one(root, selector), property);

afterEach(async () => {
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe.each(SCHEMES)('cursor ring under the Material bridge, %s', (scheme) => {
  async function emulate(): Promise<void> {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: scheme }],
    });
  }

  it('paints --mat-sys-primary on the option and the menu item', async () => {
    await emulate();
    const root = mount();
    const primary = rasterise(read(root, '.probe-primary', 'color'));
    expect(rasterise(read(root, '.opt-cursor', 'outline-color'))).toEqual(primary);
    expect(rasterise(read(root, '.opt-both', 'outline-color'))).toEqual(primary);
    expect(rasterise(read(root, '.menu-cursor', 'outline-color'))).toEqual(primary);
  });

  it('clears 3:1 against the bridged highlight layer and the selected fill', async () => {
    await emulate();
    const root = mount();
    const container = read(root, '.panel', 'background-color');
    const ring = read(root, '.opt-cursor', 'outline-color');
    expect(
      contrastRatio(ring, composite(container, read(root, '.opt-cursor', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(ring, read(root, '.probe-secondary', 'background-color')),
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(ring, composite(container, read(root, '.opt-both', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
  });

  it('clears 3:1 against the bridged menu highlight layer', async () => {
    await emulate();
    const root = mount();
    const surface = read(root, '.menu', 'background-color');
    const ring = read(root, '.menu-cursor', 'outline-color');
    expect(
      contrastRatio(ring, composite(surface, read(root, '.menu-cursor', 'background-color'))),
    ).toBeGreaterThanOrEqual(3);
  });
});

describe('Material bridge scheme switch', () => {
  it('paints a different primary in light and dark', async () => {
    const rings: string[] = [];
    for (const scheme of SCHEMES) {
      await cdp().send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: scheme }],
      });
      const root = mount();
      rings.push(read(root, '.opt-cursor', 'outline-color'));
      mountedRoot?.remove();
    }
    expect(rasterise(rings[0])).not.toEqual(rasterise(rings[1]));
  });
});

describe('bridged menu edge', () => {
  it('draws a solid opaque border under forced colors', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    const root = mount();
    expect(read(root, '.menu', 'border-top-style')).toBe('solid');
    expect(parseFloat(read(root, '.menu', 'border-top-width'))).toBeGreaterThan(0);
    expect(rasterise(read(root, '.menu', 'border-top-color'))[3]).toBe(255);
  });

  it('keeps the bridge without a border when colors are not forced', () => {
    const root = mount();
    expect(read(root, '.menu', 'border-top-style')).toBe('none');
  });

  it('lets an unlayered host strip keep the menu edgeless under forced colors', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    const root = mount();
    expect(read(root, '.menu-strip', 'border-top-width')).toBe('0px');
  });
});
