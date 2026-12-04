import { Component, input, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxCheckboxIndicator } from './checkbox-indicator.component';

// Runs in a real Chromium (the `test-geometry` target). The glyph box derives
// from the resolved box size, not the size class: 0.75 of it for the boxed
// variant, the full box for the bare checkmark, never below the 12px micro
// floor. The global sheet (loaded here as `cngx.css` does) picks the tier by
// box: the 12-grid micro drawing in a 10 to 14px box, the 16-grid small drawing
// in a 15 to 19px box, the 24-grid path at 20px and up. CHECK carries no small
// drawing (1x smoke kept it on the 24-grid path), so in the 15 to 19px band it
// paints the 24 path, not a small glyph; its micro drawing still shows below 15.
// sm and md boxed land on the 12px micro box; lg boxed takes its own 0.8 term to
// the exact 16px box; the bare md checkmark is 16px and the bare lg checkmark
// 20px.

@Component({
  selector: 'cngx-checkbox-indicator-glyph-host',
  standalone: true,
  imports: [CngxCheckboxIndicator],
  styleUrls: ['../../../core/theming/layers.css', '../../theming/components/cngx-icon-glyph.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div style="font-size: 16px">
      <cngx-checkbox-indicator
        [variant]="variant()"
        [size]="size()"
        [checked]="!indeterminate()"
        [indeterminate]="indeterminate()"
        [disabled]="disabled()"
      />
    </div>
  `,
})
class CheckboxGlyphHost {
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly indeterminate = input(false);
  readonly variant = input<'checkbox' | 'checkmark'>('checkbox');
  readonly disabled = input(false);
}

let mountedRoot: HTMLElement | null = null;

function mountGlyph(
  size: 'sm' | 'md' | 'lg',
  indeterminate: boolean,
  variant: 'checkbox' | 'checkmark' = 'checkbox',
  smSize?: string,
  microFloor?: string,
): SVGSVGElement {
  const fixture = TestBed.createComponent(CheckboxGlyphHost);
  if (smSize) {
    (fixture.nativeElement as HTMLElement).style.setProperty('--cngx-checkbox-indicator-size-sm', smSize);
  }
  if (microFloor) {
    (fixture.nativeElement as HTMLElement).style.setProperty('--cngx-icon-svg-micro-floor', microFloor);
  }
  fixture.componentRef.setInput('variant', variant);
  fixture.componentRef.setInput('size', size);
  fixture.componentRef.setInput('indeterminate', indeterminate);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  const svg = mountedRoot.querySelector<SVGSVGElement>(
    '.cngx-checkbox-indicator__check svg, .cngx-checkbox-indicator__dash svg',
  );
  if (!svg) {
    throw new Error(`cngx-checkbox-indicator ${size} renders no glyph`);
  }
  return svg;
}

function paintedPath(svg: SVGSVGElement): SVGPathElement {
  const painted = Array.from(svg.querySelectorAll('path')).filter(
    (path) => computedValue(path, 'display') !== 'none',
  );
  expect(painted).toHaveLength(1);
  return painted[0];
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

describe('CngxCheckboxIndicator glyph geometry', () => {
  for (const size of ['sm', 'md'] as const) {
    for (const [state, indeterminate] of [
      ['check', false],
      ['dash', true],
    ] as const) {
      it(`draws the ${size} ${state} as the micro drawing on a 12px box`, () => {
        const svg = mountGlyph(size, indeterminate);
        const box = svg.getBoundingClientRect();
        expect(box.width).toBe(12);
        expect(box.height).toBe(12);
        expect(paintedPath(svg).classList.contains('cngx-icon-svg__micro')).toBe(true);
      });
    }
  }

  it('centres the sm micro check in the box', () => {
    const svg = mountGlyph('sm', false);
    const glyph = svg.getBoundingClientRect();
    const box = mountedRoot!.querySelector('.cngx-checkbox-indicator__box')!.getBoundingClientRect();
    expect(glyph.left + glyph.width / 2).toBeCloseTo(box.left + box.width / 2, 0);
    expect(glyph.top + glyph.height / 2).toBeCloseTo(box.top + box.height / 2, 0);
  });

  for (const [state, indeterminate] of [
    ['check', false],
    ['dash', true],
  ] as const) {
    it(`draws the sm checkmark ${state} as the micro drawing on a 12px box`, () => {
      const svg = mountGlyph('sm', indeterminate, 'checkmark');
      const box = svg.getBoundingClientRect();
      expect(box.width).toBe(12);
      expect(box.height).toBe(12);
      expect(paintedPath(svg).classList.contains('cngx-icon-svg__micro')).toBe(true);
    });
  }

  // CHECK carries no 16-grid drawing (1x smoke): at a 16px box the band rule
  // finds no small path to swap to, so the 24-grid path paints.
  it('draws the md checkmark on the 24-grid path at the 16px box', () => {
    const svg = mountGlyph('md', false, 'checkmark');
    expect(svg.getBoundingClientRect().width).toBe(16);
    expect(paintedPath(svg).classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  it('draws the lg boxed check on the 24-grid path at the exact 16px box', () => {
    const svg = mountGlyph('lg', false);
    expect(svg.getBoundingClientRect().width).toBe(16);
    expect(paintedPath(svg).classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  it('keeps the lg checkmark at 1em on the 24-grid path', () => {
    const svg = mountGlyph('lg', false, 'checkmark');
    expect(svg.getBoundingClientRect().width).toBe(20);
    expect(paintedPath(svg).classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  // The micro ink stays inside the box border (1.5px), the 11px inner area of
  // the sm box included.
  for (const size of ['sm', 'md'] as const) {
    for (const [state, indeterminate] of [
      ['check', false],
      ['dash', true],
    ] as const) {
      it(`fits the ${size} ${state} ink inside the box border`, () => {
        const ink = paintedPath(mountGlyph(size, indeterminate)).getBoundingClientRect();
        const box = mountedRoot!.querySelector('.cngx-checkbox-indicator__box')!.getBoundingClientRect();
        expect(ink.width).toBeGreaterThan(0);
        expect(ink.left).toBeGreaterThanOrEqual(box.left + 1.5);
        expect(ink.right).toBeLessThanOrEqual(box.right - 1.5);
        expect(ink.top).toBeGreaterThanOrEqual(box.top + 1.5);
        expect(ink.bottom).toBeLessThanOrEqual(box.bottom - 1.5);
      });
    }
  }

  // The glyph follows the resolved box size, not the size class: sm retuned to
  // the 16px md size renders the md glyph in both variants.
  for (const variant of ['checkbox', 'checkmark'] as const) {
    for (const [state, indeterminate] of [
      ['check', false],
      ['dash', true],
    ] as const) {
      it(`renders a ${variant} ${state} with sm retuned to 16px like md`, () => {
        const md = mountGlyph('md', indeterminate, variant);
        const mdBox = md.getBoundingClientRect();
        const mdPath = paintedPath(md).getAttribute('class');
        mountedRoot?.remove();
        const sm = mountGlyph('sm', indeterminate, variant, '1em');
        expect(mountedRoot!.querySelector('.cngx-checkbox-indicator')!.getBoundingClientRect().width).toBe(16);
        const smBox = sm.getBoundingClientRect();
        expect(smBox.width).toBe(mdBox.width);
        expect(smBox.height).toBe(mdBox.height);
        expect(paintedPath(sm).getAttribute('class')).toBe(mdPath);
      });
    }
  }

  // The checkmark step sits at 14.5px, the micro/small boundary: a 15px box
  // shows the 24-grid path (CHECK has no small drawing), a 14px box the micro one.
  it('draws a checkmark box that rounds into the 15px band on the 24-grid path', () => {
    const svg = mountGlyph('sm', false, 'checkmark', '15px');
    expect(svg.getBoundingClientRect().width).toBe(15);
    expect(paintedPath(svg).classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  // Without the floor the glyph follows the box again, below 12px too: 0.75
  // of a 12px sm box is 9px, below the band, so the 24-grid path paints.
  for (const variant of ['checkbox', 'checkmark'] as const) {
    it(`shrinks the ${variant} glyph with a 12px sm box once the micro floor is lifted`, () => {
      const floored = mountGlyph('sm', false, variant, '12px');
      expect(floored.getBoundingClientRect().width).toBe(12);
      mountedRoot?.remove();
      const svg = mountGlyph('sm', false, variant, '12px', '0px');
      expect(svg.getBoundingClientRect().width).toBe(9);
      expect(paintedPath(svg).classList.contains('cngx-icon-svg__path')).toBe(true);
    });
  }
});

// A disabled checked box paints its 38% fill once across the whole box: the
// border goes transparent instead of stacking a second translucent layer into
// a darker rim, and the border-box keeps the box size.
describe('CngxCheckboxIndicator disabled checked box', () => {
  for (const [state, indeterminate] of [
    ['checked', false],
    ['indeterminate', true],
  ] as const) {
    it(`clears the border of a disabled ${state} box and keeps its size`, () => {
      mountGlyph('md', indeterminate);
      const box = mountedRoot!.querySelector('.cngx-checkbox-indicator__box') as HTMLElement;
      const enabled = box.getBoundingClientRect();
      const enabledBorder = computedValue(box, 'border-top-color');
      const enabledBorderWidth = computedValue(box, 'border-top-width');

      const fixture = TestBed.createComponent(CheckboxGlyphHost);
      fixture.componentRef.setInput('indeterminate', indeterminate);
      fixture.componentRef.setInput('disabled', true);
      const root = fixture.nativeElement as HTMLElement;
      document.body.appendChild(root);
      fixture.detectChanges();
      try {
        const disabledBox = root.querySelector('.cngx-checkbox-indicator__box') as HTMLElement;
        expect(computedValue(disabledBox, 'border-top-color')).toBe('rgba(0, 0, 0, 0)');
        expect(computedValue(disabledBox, 'border-top-width')).toBe(enabledBorderWidth);
        expect(enabledBorder).not.toBe('rgba(0, 0, 0, 0)');
        const size = disabledBox.getBoundingClientRect();
        expect(size.width).toBe(enabled.width);
        expect(size.height).toBe(enabled.height);
      } finally {
        root.remove();
      }
    });
  }
});

// The box radius is registered with a fixed initial, so a use-site fallback
// never paints: the theme reaches it only through the SET.
describe('CngxCheckboxIndicator theme-derived radius', () => {
  it('derives the box radius from the radius scale', () => {
    mountGlyph('md', false);
    mountedRoot!.style.setProperty('--cngx-radius-sm', '5px');
    const box = mountedRoot!.querySelector('.cngx-checkbox-indicator__box') as HTMLElement;
    expect(computedValue(box, 'border-top-left-radius')).toBe('5px');
  });
});
