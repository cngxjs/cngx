/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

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
});
