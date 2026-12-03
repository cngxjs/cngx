/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { CngxChip } from './chip.component';

// Runs in a real Chromium (the `test-geometry` target) against the working-tree
// Material chip bridge (chip-bridge.spec-host.scss), light and dark. Each chip
// sits in its own block wrapper: a flex row with `align-items: stretch` (the
// default of `<cngx-chip-group>`) would stretch a short selected chip to an
// unselected sibling and hide a box difference.

const THEMES = ['light', 'dark'] as const;

@Component({
  selector: 'cngx-chip-bridge-geometry-host',
  standalone: true,
  imports: [CngxChip],
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../../core/theming/system-tokens.css',
    './chip-bridge.spec-host.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (theme of themes; track theme) {
      <div [class]="'m3-' + theme" style="padding: 8px">
        <div><cngx-chip class="chip-rest" role="option">Small</cngx-chip></div>
        <div>
          <cngx-chip class="chip-selected" role="option" aria-selected="true">Large</cngx-chip>
        </div>
        <div>
          <cngx-chip class="chip-disabled" role="option" aria-disabled="true">Off</cngx-chip>
          <cngx-chip class="chip-disabled-selected" role="option" aria-disabled="true" aria-selected="true"
            >Off</cngx-chip
          >
        </div>
        <div>
          <button type="button" class="start-removable">start</button>
          <cngx-chip class="chip-removable" [removable]="true">Tag</cngx-chip>
          <button type="button" class="start-removable-selected">start</button>
          <cngx-chip class="chip-removable-selected" role="checkbox" aria-checked="true" [removable]="true">Tag</cngx-chip>
        </div>
        <div>
          <cngx-chip class="chip-invalid" aria-invalid="true">Bad</cngx-chip>
          <cngx-chip class="chip-invalid-selected" role="option" aria-invalid="true" aria-selected="true"
            >Bad</cngx-chip
          >
        </div>
        <span class="probe-ink-38" style="color: color-mix(in srgb, var(--mat-sys-on-surface) 38%, transparent)"></span>
        <span class="probe-ink-12" style="color: color-mix(in srgb, var(--mat-sys-on-surface) 12%, transparent)"></span>
        <span class="probe-primary" style="color: var(--mat-sys-primary)"></span>
        <span class="probe-error" style="color: var(--mat-sys-error)"></span>
      </div>
    }
  `,
})
class ChipBridgeHost {
  readonly themes = THEMES;
}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(ChipBridgeHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  mountedRoot.querySelectorAll<HTMLElement>('.cngx-chip').forEach((chip) => {
    chip.style.transition = 'none';
  });
  return mountedRoot;
}

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el;
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

describe.each(THEMES)('CngxChip Material bridge, %s', (theme) => {
  const at = (root: HTMLElement, selector: string): HTMLElement => one(root, `.m3-${theme} ${selector}`);

  it('keeps the selected chip at the 32px chip box', () => {
    const root = mount();
    const rest = at(root, '.chip-rest').getBoundingClientRect();
    const selected = at(root, '.chip-selected').getBoundingClientRect();
    expect(rest.height).toBeCloseTo(32, 0);
    expect(selected.height).toBe(rest.height);
    expect(computedValue(at(root, '.chip-selected'), 'border-top-width')).toBe('1px');
  });

  it('paints the M3 disabled roles, without an outline when selected', () => {
    const root = mount();
    const ink38 = computedValue(at(root, '.probe-ink-38'), 'color');
    const ink12 = computedValue(at(root, '.probe-ink-12'), 'color');
    const disabled = at(root, '.chip-disabled');
    expect(rasterise(computedValue(disabled, 'color'))).toEqual(rasterise(ink38));
    expect(rasterise(computedValue(disabled, 'border-top-color'))).toEqual(rasterise(ink12));
    expect(rasterise(computedValue(disabled, 'background-color'))[3]).toBe(0);
    const disabledSelected = at(root, '.chip-disabled-selected');
    expect(rasterise(computedValue(disabledSelected, 'background-color'))).toEqual(rasterise(ink12));
    expect(rasterise(computedValue(disabledSelected, 'border-top-color'))[3]).toBe(0);
    expect(disabledSelected.getBoundingClientRect().height).toBe(
      at(root, '.chip-rest').getBoundingClientRect().height,
    );
  });

  it('draws the selected check at 20px from 8px with the label at 36px, like mat-chip-option', () => {
    const root = mount();
    const chip = at(root, '.chip-selected');
    const edge = chip.getBoundingClientRect().left;
    const check = one(chip, '.cngx-chip__check').getBoundingClientRect();
    expect(check.width).toBeCloseTo(20, 0);
    expect(check.height).toBeCloseTo(20, 0);
    expect(check.left - edge).toBeCloseTo(8, 0);
    expect(one(chip, '.cngx-chip__label').getBoundingClientRect().left - edge).toBeCloseTo(36, 0);
  });

  it('rings the focused remove button in the primary at 3:1 on the rest and selected fill', async () => {
    const root = mount();
    const page = computedValue(one(root, `.m3-${theme}`), 'background-color');
    const primary = computedValue(at(root, '.probe-primary'), 'color');
    for (const kind of ['removable', 'removable-selected']) {
      at(root, `.start-${kind}`).focus();
      await userEvent.tab();
      const chip = at(root, `.chip-${kind}`);
      const remove = one(chip, '.cngx-chip__remove');
      expect(document.activeElement, kind).toBe(remove);
      const ring = computedValue(remove, 'outline-color');
      expect(rasterise(ring), kind).toEqual(rasterise(primary));
      const fill = composite(page, computedValue(chip, 'background-color'));
      expect(contrastRatio(composite(page, ring), fill), kind).toBeGreaterThanOrEqual(3);
    }
  });

  it('paints the invalid edge in the M3 error role at 3:1 on the rest and selected fill', () => {
    const root = mount();
    const page = computedValue(one(root, `.m3-${theme}`), 'background-color');
    const error = computedValue(at(root, '.probe-error'), 'color');
    for (const selector of ['.chip-invalid', '.chip-invalid-selected']) {
      const chip = at(root, selector);
      const shadow = computedValue(chip, 'box-shadow');
      expect(shadow, selector).toContain(error);
      const fill = composite(page, computedValue(chip, 'background-color'));
      expect(contrastRatio(composite(page, error), fill), selector).toBeGreaterThanOrEqual(3);
    }
  });
});
