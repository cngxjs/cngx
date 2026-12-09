/// <reference types="@vitest/browser-playwright" />

import { CUSTOM_ELEMENTS_SCHEMA, Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

// Runs in a real Chromium (the `test-geometry` target) against the M3 system
// tokens, the system bridge and the working-tree select bridge
// (`./select-bridge-cursor-ring.spec-host.scss`). The select cursor row takes
// the inset ring under the bridge as the common option does: no select bridge
// token sets it, the ring reaches `--mat-sys-primary` through the system
// bridge (`--cngx-color-primary-strong`). `--cngx-select-option-active-indicator`
// is a registered colour set on `:root`, so it resolves once at `html`; the
// scheme is switched with media emulation, which flips the root.

const SCHEMES = ['light', 'dark'] as const;

@Component({
  selector: 'cngx-select-bridge-cursor-ring-host',
  standalone: true,
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../../core/theming/system-tokens.css',
    '../../../common/theming/components/cngx-listbox.css',
    './select-base.css',
    './select-bridge-cursor-ring.spec-host.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <span class="probe-primary" style="color: var(--mat-sys-primary)"></span>
    <cngx-select style="display: block">
      <div class="cngx-select__panel" style="position: static">
        <div cngxListbox role="listbox">
          <div class="cngx-select__option row-rest">Red</div>
          <div class="cngx-select__option cngx-option--highlighted row-active">Blue</div>
          <div
            class="cngx-select__option cngx-option--selected cngx-option--highlighted row-selected-active"
          >
            Violet
          </div>
        </div>
      </div>
    </cngx-select>
  `,
})
class BridgeCursorRingHost {}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(BridgeCursorRingHost);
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

describe.each(SCHEMES)('select cursor ring under the Material bridge, %s', (scheme) => {
  async function emulate(): Promise<void> {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: scheme }],
    });
  }

  it('draws the inset ring in --mat-sys-primary', async () => {
    await emulate();
    const root = mount();
    const primary = rasterise(read(root, '.probe-primary', 'color'));
    for (const row of ['.row-active', '.row-selected-active']) {
      expect(read(root, row, 'outline-style'), row).toBe('solid');
      expect(read(root, row, 'outline-width'), row).toBe('2px');
      expect(read(root, row, 'outline-offset'), row).toBe('-2px');
      expect(rasterise(read(root, row, 'outline-color')), row).toEqual(primary);
    }
  });

  it('clears 3:1 against the focus layer, the selected active row and the panel', async () => {
    await emulate();
    const root = mount();
    const panel = read(root, '.cngx-select__panel', 'background-color');
    const ring = read(root, '.row-active', 'outline-color');
    const active = composite(panel, read(root, '.row-active', 'background-color'));
    const selectedActive = composite(panel, read(root, '.row-selected-active', 'background-color'));
    expect(contrastRatio(ring, active)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(ring, selectedActive)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(ring, panel)).toBeGreaterThanOrEqual(3);
  });
});
