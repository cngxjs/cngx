import { Component, ViewEncapsulation, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxButtonMultiToggleGroup } from './button-multi-toggle-group.component';
import { CngxButtonToggleGroup } from './button-toggle-group.component';
import { CngxButtonToggle } from './button-toggle.directive';

// Runs in a real Chromium (the `test-geometry` target). The `@scope
// (.cngx-button-toggle-group, .cngx-button-multi-toggle-group)` block
// (button-toggle-group.component.css:54) lays the toggles out as a zero-gap
// inline-flex row so they read as one segmented control; the absence of the
// `--horizontal` class flips the axis to a column via `:scope:not(...)`. Both
// group tags share that block, so every case runs for each. jsdom reports `''`
// for every read.

type Orientation = 'horizontal' | 'vertical';

let mountedRoot: HTMLElement | null = null;

@Component({
  selector: 'btg-geometry-group',
  standalone: true,
  imports: [CngxButtonToggleGroup],
  template: `<cngx-button-toggle-group [orientation]="orientation" />`,
})
class GroupHost {
  orientation: Orientation = 'horizontal';
}

@Component({
  selector: 'btg-geometry-multi-group',
  standalone: true,
  imports: [CngxButtonMultiToggleGroup],
  template: `<cngx-button-multi-toggle-group [orientation]="orientation" />`,
})
class MultiGroupHost {
  orientation: Orientation = 'horizontal';
}

@Component({
  selector: 'btg-geometry-segments',
  standalone: true,
  imports: [CngxButtonToggleGroup, CngxButtonToggle],
  styleUrls: ['../../theming/components/cngx-button-toggle.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-button-toggle-group [orientation]="orientation">
      <button cngxButtonToggle value="a">A</button>
      <button cngxButtonToggle value="b">B</button>
      <button cngxButtonToggle value="c">C</button>
    </cngx-button-toggle-group>
  `,
})
class SegmentHost {
  orientation: Orientation = 'horizontal';
}

@Component({
  selector: 'btg-geometry-multi-segments',
  standalone: true,
  imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
  styleUrls: ['../../theming/components/cngx-button-toggle.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-button-multi-toggle-group [orientation]="orientation">
      <button cngxButtonToggle value="a">A</button>
      <button cngxButtonToggle value="b">B</button>
      <button cngxButtonToggle value="c">C</button>
    </cngx-button-multi-toggle-group>
  `,
})
class MultiSegmentHost {
  orientation: Orientation = 'horizontal';
}

@Component({
  selector: 'btg-geometry-checked',
  standalone: true,
  imports: [CngxButtonToggleGroup, CngxButtonToggle],
  styleUrls: ['../../theming/components/cngx-button-toggle.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-button-toggle-group [(value)]="value">
      <button cngxButtonToggle value="a">Alpha</button>
      <button cngxButtonToggle value="b">Beta</button>
    </cngx-button-toggle-group>
  `,
})
class CheckedHost {
  readonly value = signal<string | undefined>(undefined);
}

function render(host: Type<{ orientation: Orientation }>, orientation: Orientation): HTMLElement {
  const fixture = TestBed.createComponent(host);
  fixture.componentInstance.orientation = orientation;
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

describe.each([
  ['cngx-button-toggle-group', GroupHost, SegmentHost],
  ['cngx-button-multi-toggle-group', MultiGroupHost, MultiSegmentHost],
] as const)('%s geometry', (tag, groupHost, segmentHost) => {
  function mount(orientation: Orientation = 'horizontal'): HTMLElement {
    const host = render(groupHost, orientation).querySelector<HTMLElement>(`.${tag}`);
    if (!host) {
      throw new Error(`${tag} did not render`);
    }
    return host;
  }

  function segments(orientation: Orientation): HTMLElement[] {
    return Array.from(
      render(segmentHost, orientation).querySelectorAll<HTMLElement>('button.cngx-button-toggle'),
    );
  }

  it('lays the toggles out as a zero-gap segmented row', () => {
    const host = mount('horizontal');
    expect(computedValue(host, 'display')).toBe('inline-flex');
    expect(computedValue(host, 'flex-direction')).toBe('row');
    // Zero gap so adjacent toggles share an edge (segmented-control look).
    expect(computedValue(host, 'gap')).toBe('0px');
  });

  it('flips to a column when the horizontal class is absent', () => {
    const host = mount('vertical');
    expect(computedValue(host, 'flex-direction')).toBe('column');
  });

  // The group radius is registered with a fixed initial, so a use-site
  // fallback never paints: the theme reaches it only through the SET.
  it('derives the group radius from the md radius', () => {
    const host = mount();
    mountedRoot!.style.setProperty('--cngx-radius-md', '5px');
    expect(computedValue(host, 'border-top-left-radius')).toBe('5px');
  });

  // Each segment draws a 1px border; adjacent segments share one seam.
  it('collapses each shared seam in a row to one border', () => {
    const [first, second, third] = segments('horizontal');
    expect(computedValue(first, 'border-left-width')).toBe('1px');
    expect(computedValue(second, 'border-left-width')).toBe('0px');
    expect(computedValue(third, 'border-left-width')).toBe('0px');
    expect(computedValue(third, 'border-right-width')).toBe('1px');
  });

  it('keeps both inline edges on a column segment', () => {
    const [, second] = segments('vertical');
    expect(computedValue(second, 'border-left-width')).toBe('1px');
  });
});

// mat-button-toggle reserves no space for its checkmark and grows the checked
// segment by it; the cngx segment does the same, by the glyph box (1rem) plus
// the segment gap (4px from --cngx-space-xs, the registered initial here).
describe('cngxButtonToggle check indicator geometry', () => {
  it('grows the checked segment by the 16px glyph and the gap', () => {
    const fixture = TestBed.createComponent(CheckedHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    TestBed.flushEffects();
    const [alpha] = Array.from(
      mountedRoot.querySelectorAll<HTMLElement>('button.cngx-button-toggle'),
    );
    const restWidth = alpha.getBoundingClientRect().width;
    expect(alpha.querySelector('.cngx-button-toggle__indicator')).toBeNull();

    fixture.componentInstance.value.set('a');
    fixture.detectChanges();
    TestBed.flushEffects();
    const svg = alpha.querySelector<SVGElement>(
      ':scope > .cngx-button-toggle__indicator > .cngx-button-toggle__indicator-svg',
    );
    expect(svg).not.toBeNull();
    const box = svg!.getBoundingClientRect();
    expect(box.width).toBe(16);
    expect(box.height).toBe(16);
    expect(computedValue(alpha, 'column-gap')).toBe('4px');
    expect(alpha.getBoundingClientRect().width - restWidth).toBeCloseTo(20, 1);
  });
});
