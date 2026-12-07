import { Component, signal, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  CngxMenu,
  CngxMenuGroup,
  CngxMenuItemCheckbox,
  CngxMenuItemIcon,
  CngxMenuItemRadio,
} from '@cngx/common/interactive';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

// Runs in a real Chromium (the `test-geometry` target). The base skin draws
// the checked indicator the checkbox / radio item directive inserts: the
// shared check and dot icons, sized to the text tick and dot they replaced
// and centred in the leading gutter out of flow.

@Component({
  selector: 'cngx-menu-indicator-host',
  standalone: true,
  imports: [CngxMenu, CngxMenuGroup, CngxMenuItemCheckbox, CngxMenuItemIcon, CngxMenuItemRadio],
  // cngx-icon-glyph.css (as cngx.css loads it) lets the check pick its tier by
  // box; without it the band rule never swaps and the 24-grid path stays.
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../../core/theming/system-tokens.css',
    './cngx-icon-glyph.css',
    './cngx-menu.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <ul cngxMenu [label]="'Format'" tabindex="0">
      <li cngxMenuItemCheckbox value="bold" [checked]="true" class="item-check">Bold</li>
      <li cngxMenuItemCheckbox value="italic" [(checked)]="italic" class="item-toggle">Italic</li>
      <li cngxMenuItemCheckbox value="pin" [checked]="true" class="item-icon">
        <span cngxMenuItemIcon>P</span>Pinned
      </li>
      <div cngxMenuGroup [label]="'Alignment'" name="align" selectedValue="left">
        <li cngxMenuItemRadio value="left" class="item-radio">Left</li>
      </div>
    </ul>
    <div class="cngx-popover-panel">
      <ul cngxMenu [label]="'Compact'" tabindex="0">
        <li cngxMenuItemCheckbox value="b" [checked]="true" class="item-check-panel">Bold</li>
      </ul>
    </div>
  `,
})
class MenuIndicatorHost {
  readonly italic = signal(false);
}

let mountedRoot: HTMLElement | null = null;

function mount(): { root: HTMLElement; host: MenuIndicatorHost; flush: () => void } {
  const fixture = TestBed.createComponent(MenuIndicatorHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  const flush = (): void => {
    fixture.detectChanges();
    TestBed.flushEffects();
  };
  flush();
  return { root: mountedRoot, host: fixture.componentInstance, flush };
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el;
}

interface IndicatorParts {
  readonly item: HTMLElement;
  readonly gutter: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly path: SVGPathElement;
}

function parts(root: HTMLElement, selector: string): IndicatorParts {
  const item = one(root, selector);
  const gutter = one(item, '.cngx-menu-item__indicator');
  const svg = gutter.querySelector<SVGSVGElement>('svg.cngx-menu-item__indicator-svg');
  if (!svg) {
    throw new Error(`${selector} indicator renders no icon`);
  }
  // The tier rule hides all but one path (24-grid, micro or small); measure the
  // one that paints, not the first in DOM order.
  const painted = Array.from(svg.querySelectorAll('path')).filter(
    (p) => computedValue(p, 'display') !== 'none',
  );
  if (painted.length !== 1) {
    throw new Error(`${selector} indicator paints ${painted.length} paths`);
  }
  return { item, gutter, svg, path: painted[0] };
}

function px(el: Element, property: string): number {
  return parseFloat(computedValue(el, property));
}

// The icon svg box rounds to whole pixels: the ink a rule names in em lands
// on the rounded box, `extent` grid units of 24.
function inkOnRoundedBox(inkPx: number, extent: number): number {
  return (Math.round((inkPx * 24) / extent) * extent) / 24;
}

describe('base menu checked indicator', () => {
  // The check box lands on exactly 1rem (16px), decoupled from the item font (Q2).
  // CHECK carries no 16-grid drawing (1x smoke), so the 24-grid path paints there.
  it('draws the check on the 24-grid path at the 1rem box', () => {
    const { svg, path } = parts(mount().root, '.item-check');
    expect(svg.getBoundingClientRect().width).toBeCloseTo(16, 0);
    expect(path.classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  // The compact popover-panel menu runs a 0.75rem item font, but the check box is
  // 1rem (root-relative), so it stays 16px there too - the 24-grid path at 16px.
  it('keeps the popover-panel menu check on the 1rem box', () => {
    const { svg, path } = parts(mount().root, '.item-check-panel');
    expect(svg.getBoundingClientRect().width).toBeCloseTo(16, 0);
    expect(path.classList.contains('cngx-icon-svg__path')).toBe(true);
  });

  it('draws the radio dot 0.7em of the item font across, on the rounded box', () => {
    const { path, item } = parts(mount().root, '.item-radio');
    expect(path.getBoundingClientRect().width).toBeCloseTo(
      inkOnRoundedBox(0.7 * px(item, 'font-size'), 8),
      1,
    );
  });

  it.each(['.item-check', '.item-radio'])('centres the %s icon in its gutter', (selector) => {
    const { gutter, path } = parts(mount().root, selector);
    const ink = path.getBoundingClientRect();
    const box = gutter.getBoundingClientRect();
    expect(Math.abs(ink.left + ink.width / 2 - (box.left + box.width / 2))).toBeLessThanOrEqual(
      0.5,
    );
    expect(Math.abs(ink.top + ink.height / 2 - (box.top + box.height / 2))).toBeLessThanOrEqual(
      0.5,
    );
  });

  it('keeps the gutter at the icon min-width and the row height of an unchecked item', () => {
    const { root } = mount();
    const { gutter, item } = parts(root, '.item-radio');
    expect(gutter.getBoundingClientRect().width).toBeCloseTo(20, 1);
    expect(item.getBoundingClientRect().height).toBe(
      one(root, '.item-toggle').getBoundingClientRect().height,
    );
  });

  it('paints the check stroke and the dot fill in the checked colour', () => {
    const { root } = mount();
    const check = parts(root, '.item-check');
    const dot = parts(root, '.item-radio');
    expect(computedValue(check.svg, 'stroke')).toBe(computedValue(check.gutter, 'color'));
    expect(computedValue(check.svg, 'fill')).toBe('none');
    expect(computedValue(dot.svg, 'fill')).toBe(computedValue(dot.gutter, 'color'));
    expect(computedValue(check.gutter, 'color')).not.toBe(computedValue(check.item, 'color'));
  });

  it('hides the indicator while the item projects an icon', () => {
    const { root } = mount();
    const gutter = one(root, '.item-icon .cngx-menu-item__indicator');
    expect(computedValue(gutter, 'display')).toBe('none');
  });

  it('shows the indicator only while checked', () => {
    const { root, host, flush } = mount();
    expect(root.querySelector('.item-toggle .cngx-menu-item__indicator')).toBeNull();
    host.italic.set(true);
    flush();
    expect(parts(root, '.item-toggle').svg.getBoundingClientRect().width).toBeGreaterThan(0);
  });
});

describe('base menu checked indicator under dir=rtl', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('dir');
  });

  it('keeps the icon centred in its gutter at the inline start', () => {
    document.documentElement.dir = 'rtl';
    const { gutter, path, item } = parts(mount().root, '.item-check');
    const ink = path.getBoundingClientRect();
    const box = gutter.getBoundingClientRect();
    expect(Math.abs(ink.left + ink.width / 2 - (box.left + box.width / 2))).toBeLessThanOrEqual(0.5);
    // The gutter leads the label, so under RTL it sits at the right edge.
    expect(box.right).toBeGreaterThan(item.getBoundingClientRect().right - box.width - 16);
  });
});

describe('menu item slot sizes', () => {
  // The slot floors are logical, so a vertical writing mode moves them onto
  // the block-progression axis instead of keeping a physical width.
  it('reserves the icon and label floors on the inline axis', () => {
    const { root } = mount();
    const icon = one(root, '.item-icon .cngx-menu-item__icon');
    icon.style.writingMode = 'vertical-rl';
    expect(computedValue(icon, 'min-height')).toBe(computedValue(icon, 'min-inline-size'));
    expect(computedValue(icon, 'min-height')).not.toBe('0px');
    expect(computedValue(icon, 'min-width')).toBe('auto');

    const label = document.createElement('span');
    label.className = 'cngx-menu-item__label';
    label.style.writingMode = 'vertical-rl';
    one(root, '.item-icon').appendChild(label);
    expect(computedValue(label, 'min-height')).toBe('0px');
    expect(computedValue(label, 'min-width')).toBe('auto');
  });
});
