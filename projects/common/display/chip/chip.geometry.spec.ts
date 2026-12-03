/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { composite, computedValue, contrastRatio, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import { CngxChip } from './chip.component';

// Runs in a real Chromium (the `test-geometry` target). The `@scope
// (.cngx-chip)` block (chip.component.css:415) lays the prefix / label /
// remove button on one inline-flex line, derives the inner gap from the
// `--cngx-space-*` scale, and - only for an interactive (removable /
// selectable) chip - floors the hit box on both axes off `--cngx-target-min`.
// jsdom reports `''` for every read.

let mountedRoot: HTMLElement | null = null;

@Component({
  standalone: true,
  imports: [CngxChip],
  // Load the global icon sheet (as cngx.css does) so the remove X picks its tier
  // by box; without it the band rule never swaps and the 24-grid path stays.
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../theming/components/cngx-icon-glyph.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `<cngx-chip [removable]="true">Label</cngx-chip>`,
})
class ChipHost {}

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css', '../../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-chip class="chip-default">Default</cngx-chip>
    <cngx-chip class="chip-selected" role="checkbox" aria-checked="true">Selected</cngx-chip>
    <div class="island" data-color-scheme="dark">
      <cngx-chip class="chip-island">Island</cngx-chip>
    </div>
  `,
})
class ChipTintHost {}

@Component({
  standalone: true,
  imports: [CngxChip],
  template: `
    <cngx-chip class="chip-default" tabindex="0" [removable]="true">Default</cngx-chip>
    <div style="--cngx-color-primary: oklch(0.55 0.15 250)">
      <cngx-chip class="chip-branded" tabindex="0" [removable]="true">Branded</cngx-chip>
    </div>
  `,
})
class RemovableChipsHost {}

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-chip class="chip-selected" tabindex="0" role="checkbox" aria-checked="true">Selected</cngx-chip>
    <cngx-chip
      class="chip-hover-token"
      tabindex="0"
      role="checkbox"
      aria-checked="true"
      style="--cngx-chip-selected-hover-bg: rgb(10, 20, 30)"
      >Token</cngx-chip
    >
  `,
})
class SelectedHoverHost {}

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css', '../../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-chip class="chip-selected" aria-selected="true">Selected</cngx-chip>
    <cngx-chip class="chip-danger" data-color="danger">Danger</cngx-chip>
    <cngx-chip class="chip-danger-selected" data-color="danger" aria-selected="true"
      >Danger selected</cngx-chip
    >
  `,
})
class VariantSelectedHost {}

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css', '../../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-chip class="chip-plain">Plain</cngx-chip>
    <cngx-chip class="chip-option" role="option" aria-selected="true">Option</cngx-chip>
    <cngx-chip class="chip-pressed" role="checkbox" aria-checked="true">Pressed</cngx-chip>
    <span class="probe-highlight-text" style="color: HighlightText"></span>
  `,
})
class CheckHost {}

const SCHEMES = ['light', 'dark'] as const;

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css', '../../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (scheme of schemes; track scheme) {
      <div
        [attr.data-color-scheme]="scheme"
        [class]="'scheme-' + scheme"
        style="background: var(--cngx-color-surface); color: var(--cngx-color-text)"
      >
        @for (kind of kinds; track kind) {
          <button type="button" [class]="'start-' + kind">start</button>
          <cngx-chip
            [class]="'chip-' + kind"
            [removable]="true"
            [attr.role]="kind === 'selected' ? 'checkbox' : null"
            [attr.aria-checked]="kind === 'selected' ? 'true' : null"
            [attr.data-color]="kind === 'danger' ? 'danger' : null"
            >{{ kind }}</cngx-chip
          >
        }
      </div>
    }
    <button type="button" class="start-token">start</button>
    <cngx-chip
      class="chip-token"
      [removable]="true"
      style="--cngx-chip-remove-focus-color: rgb(10, 20, 30)"
      >Token</cngx-chip
    >
  `,
})
class RemoveRingHost {
  readonly schemes = SCHEMES;
  readonly kinds = ['rest', 'selected', 'danger'] as const;
}

@Component({
  standalone: true,
  imports: [CngxChip],
  styleUrls: ['../../../core/theming/layers.css', '../../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (scheme of schemes; track scheme) {
      <div
        [attr.data-color-scheme]="scheme"
        [class]="'scheme-' + scheme"
        style="background: var(--cngx-color-surface); color: var(--cngx-color-text)"
      >
        <span class="probe-edge" style="color: var(--cngx-color-danger-strong)"></span>
        <div>
          <cngx-chip class="chip-valid">Item</cngx-chip>
          <cngx-chip class="chip-invalid" aria-invalid="true">Item</cngx-chip>
          <cngx-chip class="chip-invalid-selected" role="option" aria-invalid="true" aria-selected="true"
            >Item</cngx-chip
          >
        </div>
        <div role="listbox" aria-invalid="true" aria-label="Invalid">
          <cngx-chip class="chip-in-invalid" role="option">Item</cngx-chip>
          <cngx-chip class="chip-in-invalid-selected" role="option" aria-selected="true">Item</cngx-chip>
          <cngx-chip class="chip-in-invalid-disabled" role="option" aria-disabled="true">Item</cngx-chip>
        </div>
        <div role="listbox" aria-busy="true" aria-label="Busy">
          <cngx-chip class="chip-busy" role="option">Item</cngx-chip>
          <cngx-chip class="chip-busy-disabled" role="option" aria-disabled="true">Item</cngx-chip>
        </div>
      </div>
    }
    <span class="probe-highlight" style="color: Highlight"></span>
    <span class="probe-highlight-text" style="color: HighlightText"></span>
  `,
})
class InvalidBusyHost {
  readonly schemes = SCHEMES;
}

function mountInvalidBusy(): HTMLElement {
  const fixture = TestBed.createComponent(InvalidBusyHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  mountedRoot.querySelectorAll<HTMLElement>('.cngx-chip').forEach((chip) => {
    chip.style.transition = 'none';
  });
  return mountedRoot;
}

async function tabOntoRemove(root: HTMLElement, scope: string, kind: string): Promise<HTMLElement> {
  query(root, `${scope} .start-${kind}`).focus();
  await userEvent.tab();
  const remove = query(root, `${scope} .chip-${kind} .cngx-chip__remove`);
  expect(document.activeElement).toBe(remove);
  expect(remove.matches(':focus-visible')).toBe(true);
  return remove;
}

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(ChipHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  const host = mountedRoot.querySelector('.cngx-chip');
  if (!host) {
    throw new Error('cngx-chip did not render');
  }
  return host as HTMLElement;
}

function query(root: HTMLElement, selector: string): HTMLElement {
  const el = root.querySelector(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el as HTMLElement;
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

describe('CngxChip geometry', () => {
  it('lays the pill contents on one inline-flex line with a scale-derived gap', () => {
    const host = mount();
    expect(computedValue(host, 'display')).toBe('inline-flex');
    expect(computedValue(host, 'align-items')).toBe('center');
    // :scope SETs --cngx-chip-inner-gap from var(--cngx-space-xs); driving the
    // scale token compacts the internal slots.
    host.style.setProperty('--cngx-space-xs', '5px');
    expect(computedValue(host, 'gap')).toBe('5px');
  });

  it('floors the interactive (removable) hit box on both axes', () => {
    const host = mount();
    // The `:has(.cngx-chip__remove)` branch turns the chip into a tap target,
    // so the pointer floor lifts both min sizes off --cngx-target-min. Inert
    // at 0px otherwise.
    host.style.setProperty('--cngx-target-min', '48px');
    expect(computedValue(host, 'min-block-size')).toBe('48px');
    expect(computedValue(host, 'min-inline-size')).toBe('48px');
    expect(computedValue(host, 'justify-content')).toBe('center');
  });

  it('gives the remove button a 24x24 hit box on a fine pointer without growing the chip', () => {
    const host = mount();
    const remove = query(host, '.cngx-chip__remove');
    host.style.setProperty('--cngx-target-min', '0px');
    const target = remove.getBoundingClientRect();
    expect(target.width).toBeGreaterThanOrEqual(24);
    expect(target.height).toBeGreaterThanOrEqual(24);
    // The AA floor is hit area only: the chip stays as tall as its label line
    // plus padding, the same height a static label chip has.
    const label = query(host, '.cngx-chip__label');
    const padding =
      parseFloat(computedValue(host, 'padding-block-start')) +
      parseFloat(computedValue(host, 'padding-block-end'));
    expect(host.getBoundingClientRect().height).toBeCloseTo(
      label.getBoundingClientRect().height + padding,
      0,
    );
  });

  it('lays the remove floor out once the pointer floor exceeds the AA floor', () => {
    const host = mount();
    const remove = query(host, '.cngx-chip__remove');
    host.style.setProperty('--cngx-target-min', '44px');
    expect(computedValue(remove, 'margin-top')).toBe('0px');
    expect(computedValue(remove, 'margin-inline-start')).toBe('0px');
    expect(remove.getBoundingClientRect().height).toBeCloseTo(44, 0);
  });

  it('floors the nested remove button as a centred tap target', () => {
    const host = mount();
    const remove = query(host, '.cngx-chip__remove');
    // Authored inline-flex; as a flex item of the chip it blockifies to flex.
    expect(computedValue(remove, 'display')).toMatch(/flex/);
    expect(computedValue(remove, 'justify-content')).toBe('center');
    host.style.setProperty('--cngx-target-min', '40px');
    expect(computedValue(remove, 'min-inline-size')).toBe('40px');
    expect(computedValue(remove, 'min-block-size')).toBe('40px');
  });

  // Dropping the @property initial-value lets the documented var() chain apply:
  // font-size falls through --cngx-chip-font-size (unset) to --cngx-font-size-sm
  // and, absent that too, to 0.8125rem (13px at a 16px root).
  it('falls the chip label font-size back to the small text token with no override', () => {
    const host = mount();
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(parseFloat(computedValue(host, 'font-size'))).toBeCloseTo(0.8125 * root, 1);
  });

  it('honours --cngx-font-size-sm when the chip token is unset', () => {
    const host = mount();
    host.style.setProperty('--cngx-font-size-sm', '18px');
    expect(computedValue(host, 'font-size')).toBe('18px');
  });

  // The @property is inherits:false, so an override lands on the chip itself, the
  // way the themes set it (example-brand.css, chip-theme.scss); it wins the chain.
  it('lets --cngx-chip-font-size on the chip win over the small token', () => {
    const host = mount();
    host.style.setProperty('--cngx-font-size-sm', '18px');
    host.style.setProperty('--cngx-chip-font-size', '20px');
    expect(computedValue(host, 'font-size')).toBe('20px');
  });

  // The remove X lands on the exact 1rem (16px) box, in the small band, where the
  // 16-grid small X paints instead of the sub-pixel-scaled 24 path.
  it('draws the remove X on the 16-grid small path at the 1rem box', () => {
    const host = mount();
    const svg = query(host, 'svg.cngx-chip__remove-icon') as unknown as SVGSVGElement;
    expect(svg.getBoundingClientRect().width).toBeCloseTo(16, 0);
    const painted = Array.from(svg.querySelectorAll('path')).filter(
      (path) => getComputedStyle(path).display !== 'none',
    );
    expect(painted).toHaveLength(1);
    expect(painted[0].classList.contains('cngx-icon-svg__small')).toBe(true);
  });

  // The tints are mixes of the primary assigned on :root and the islands, so a
  // re-themed root primary moves them and a dark island mixes its own primary.
  it('derives the default, selected and island tints from the active primary', () => {
    const blue = 'oklch(0.55 0.15 250)';
    const mix = (primary: string, percent: number): string =>
      `color-mix(in oklch, ${primary} ${percent}%, transparent)`;
    document.documentElement.style.setProperty('--cngx-color-primary', blue);
    try {
      const fixture = TestBed.createComponent(ChipTintHost);
      mountedRoot = fixture.nativeElement as HTMLElement;
      document.body.appendChild(mountedRoot);
      fixture.detectChanges();
      const bg = (selector: string): string =>
        computedValue(query(mountedRoot as HTMLElement, selector), 'background-color');
      expect(rasterise(bg('.chip-default'))).toEqual(rasterise(mix(blue, 12)));
      expect(rasterise(bg('.chip-selected'))).toEqual(rasterise(mix(blue, 32)));
      const islandPrimary = computedValue(query(mountedRoot, '.island'), '--cngx-color-primary');
      const islandChip = query(mountedRoot, '.chip-island');
      expect(rasterise(computedValue(islandChip, '--cngx-chip-bg'))).toEqual(
        rasterise(mix(islandPrimary, 12)),
      );
      expect(rasterise(computedValue(islandChip, '--cngx-chip-selected-bg'))).toEqual(
        rasterise(mix(islandPrimary, 32)),
      );
      expect(rasterise(mix(islandPrimary, 12))).not.toEqual(rasterise(mix(blue, 12)));
    } finally {
      document.documentElement.style.removeProperty('--cngx-color-primary');
    }
  });

  // The hover rule (`:scope[tabindex]:hover`, 0,3,0) outranks the selected
  // rule (0,2,0); the selected+hover rule keeps the selection on screen.
  it('keeps the selected fill under the pointer and lets the hover token win', async () => {
    const fixture = TestBed.createComponent(SelectedHoverHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const selected = query(mountedRoot, '.chip-selected');
    selected.style.transition = 'none';
    const rest = computedValue(selected, 'background-color');
    await userEvent.hover(selected);
    expect(computedValue(selected, 'background-color')).toBe(rest);
    const token = query(mountedRoot, '.chip-hover-token');
    token.style.transition = 'none';
    await userEvent.hover(token);
    expect(computedValue(token, 'background-color')).toBe('rgb(10, 20, 30)');
    await userEvent.unhover(token);
  });

  // The variant rules share the selected rule's specificity (0,2,0) and sit
  // before it, so a selected variant chip paints the selected fill.
  it('paints the selected fill over a colour variant', () => {
    const fixture = TestBed.createComponent(VariantSelectedHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const danger = query(mountedRoot, '.chip-danger');
    const dangerSelected = query(mountedRoot, '.chip-danger-selected');
    const selected = query(mountedRoot, '.chip-selected');
    for (const chip of [danger, dangerSelected, selected]) {
      chip.style.transition = 'none';
    }
    expect(rasterise(computedValue(danger, 'background-color'))).toEqual(
      rasterise(computedValue(danger, '--cngx-chip-danger-bg')),
    );
    expect(computedValue(dangerSelected, 'background-color')).toBe(
      computedValue(selected, 'background-color'),
    );
    expect(computedValue(dangerSelected, 'background-color')).not.toBe(
      computedValue(danger, 'background-color'),
    );
  });

  // The check glyph is shown by CSS on the host ARIA state alone: hidden and
  // out of the flex row on an unselected chip, a 1rem box before the label
  // (one inner gap apart) on a selected one.
  it('shows the leading check only on a selected chip', () => {
    const fixture = TestBed.createComponent(CheckHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const plain = query(mountedRoot, '.chip-plain');
    const plainCheck = query(plain, '.cngx-chip__check');
    expect(computedValue(plainCheck, 'display')).toBe('none');
    const plainLabel = query(plain, '.cngx-chip__label');
    expect(
      plainLabel.getBoundingClientRect().left - plain.getBoundingClientRect().left,
    ).toBeCloseTo(parseFloat(computedValue(plain, 'padding-left')), 1);
    for (const selector of ['.chip-option', '.chip-pressed']) {
      const chip = query(mountedRoot, selector);
      const check = query(chip, '.cngx-chip__check');
      const label = query(chip, '.cngx-chip__label');
      expect(computedValue(check, 'display')).toBe('block');
      const box = check.getBoundingClientRect();
      expect(box.width).toBeCloseTo(16, 0);
      expect(box.height).toBeCloseTo(16, 0);
      const padding = parseFloat(computedValue(chip, 'padding-left'));
      const gap = parseFloat(computedValue(chip, 'column-gap'));
      const chipLeft = chip.getBoundingClientRect().left;
      expect(box.left - chipLeft).toBeCloseTo(padding, 1);
      expect(label.getBoundingClientRect().left - chipLeft).toBeCloseTo(padding + 16 + gap, 1);
    }
  });

  it('paints the selected check in HighlightText under forced colors', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    try {
      const fixture = TestBed.createComponent(CheckHost);
      mountedRoot = fixture.nativeElement as HTMLElement;
      document.body.appendChild(mountedRoot);
      fixture.detectChanges();
      const ink = computedValue(query(mountedRoot, '.probe-highlight-text'), 'color');
      for (const selector of ['.chip-option', '.chip-pressed']) {
        const check = query(query(mountedRoot, selector), '.cngx-chip__check');
        expect(computedValue(check, 'stroke')).toBe(ink);
      }
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    }
  });

  // The invalid edge is an inset box-shadow, so it adds no layout; it reaches
  // a chip through its own aria-invalid or its listbox parent's, never a
  // disabled chip.
  it.each(SCHEMES)('paints the invalid edge in danger-strong at 3:1 without a layout shift, %s', (scheme) => {
    const root = mountInvalidBusy();
    const at = (selector: string): HTMLElement => query(root, `.scheme-${scheme} ${selector}`);
    const edge = computedValue(at('.probe-edge'), 'color');
    const page = computedValue(at('.chip-valid').parentElement!.parentElement!, 'background-color');
    expect(computedValue(at('.chip-valid'), 'box-shadow')).toBe('none');
    for (const selector of [
      '.chip-invalid',
      '.chip-invalid-selected',
      '.chip-in-invalid',
      '.chip-in-invalid-selected',
    ]) {
      const chip = at(selector);
      const shadow = computedValue(chip, 'box-shadow');
      expect(shadow, selector).toContain(edge);
      expect(shadow, selector).toMatch(/0px 0px 0px 2px inset/);
      const fill = composite(page, computedValue(chip, 'background-color'));
      expect(contrastRatio(edge, fill), selector).toBeGreaterThanOrEqual(3);
    }
    expect(contrastRatio(edge, composite(page, page))).toBeGreaterThanOrEqual(3);
    const valid = at('.chip-valid').getBoundingClientRect();
    const invalid = at('.chip-invalid').getBoundingClientRect();
    expect(invalid.width).toBe(valid.width);
    expect(invalid.height).toBe(valid.height);
    expect(computedValue(at('.chip-in-invalid-disabled'), 'box-shadow')).toBe('none');
  });

  it('shows a progress cursor on the chips of a busy listbox, not on a disabled one', () => {
    const root = mountInvalidBusy();
    expect(computedValue(query(root, '.scheme-light .chip-busy'), 'cursor')).toBe('progress');
    expect(computedValue(query(root, '.scheme-light .chip-busy-disabled'), 'cursor')).toBe('not-allowed');
    expect(computedValue(query(root, '.scheme-light .chip-valid'), 'cursor')).not.toBe('progress');
  });

  it('dashes the invalid edge under forced colors, HighlightText over a selected fill', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    try {
      const root = mountInvalidBusy();
      const at = (selector: string): HTMLElement => query(root, `.scheme-light ${selector}`);
      const highlightText = computedValue(query(root, '.probe-highlight-text'), 'color');
      const highlight = computedValue(query(root, '.probe-highlight'), 'color');
      expect(computedValue(at('.chip-valid'), 'border-top-style')).toBe('solid');
      for (const selector of [
        '.chip-invalid',
        '.chip-in-invalid',
        '.chip-invalid-selected',
        '.chip-in-invalid-selected',
      ]) {
        expect(computedValue(at(selector), 'border-top-style'), selector).toBe('dashed');
        expect(computedValue(at(selector), 'box-shadow'), selector).toBe('none');
      }
      expect(computedValue(at('.chip-in-invalid-disabled'), 'border-top-style')).toBe('solid');
      for (const selector of ['.chip-invalid-selected', '.chip-in-invalid-selected']) {
        expect(computedValue(at(selector), 'border-top-color'), selector).toBe(highlightText);
      }
      expect(highlightText).not.toBe(highlight);
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    }
  });

  // The chip focus ring falls back to the primary at the use site; a
  // registered initial-value would shadow that fallback and paint Ember under
  // any brand.
  it('paints the chip focus ring with the primary in scope', () => {
    const fixture = TestBed.createComponent(RemovableChipsHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const ring = (selector: string): string => {
      const chip = query(
        mountedRoot as HTMLElement,
        `${selector}.cngx-chip, ${selector} .cngx-chip`,
      );
      chip.focus();
      return computedValue(chip, 'outline-color');
    };
    expect(rasterise(ring('.chip-branded'))).toEqual(rasterise('oklch(0.55 0.15 250)'));
    expect(rasterise(ring('.chip-default'))).toEqual(rasterise('oklch(0.66 0.19 50)'));
  });

  // The remove ring paints in the chip ink (full strength while focused), which
  // carries the text contrast on the chip fill; the primary ring fell to 2.26:1
  // on the selected fill.
  it.each(SCHEMES)('rings the focused remove button at 3:1 on the chip fill, %s', async (scheme) => {
    const fixture = TestBed.createComponent(RemoveRingHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const scope = `.scheme-${scheme}`;
    const page = computedValue(query(mountedRoot, scope), 'background-color');
    for (const kind of ['rest', 'selected', 'danger']) {
      const chip = query(mountedRoot, `${scope} .chip-${kind}`);
      chip.style.transition = 'none';
      const remove = await tabOntoRemove(mountedRoot, scope, kind);
      remove.style.transition = 'none';
      expect(computedValue(remove, 'outline-style'), kind).toBe('solid');
      const ring = computedValue(remove, 'outline-color');
      expect(ring, kind).toBe(computedValue(chip, 'color'));
      const fill = composite(page, computedValue(chip, 'background-color'));
      expect(contrastRatio(composite(page, ring), fill), kind).toBeGreaterThanOrEqual(3);
    }
  });

  it('lets --cngx-chip-remove-focus-color win over the chip ink', async () => {
    const fixture = TestBed.createComponent(RemoveRingHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const remove = await tabOntoRemove(mountedRoot, '', 'token');
    expect(computedValue(remove, 'outline-color')).toBe('rgb(10, 20, 30)');
  });
});

// The chip and remove radii are registered with a fixed initial, so a use-site
// fallback never paints: the theme reaches them only through the SET.
describe('CngxChip theme-derived radius', () => {
  it('derives the chip and remove radii from the pill radius', () => {
    const host = mount();
    mountedRoot!.style.setProperty('--cngx-radius-pill', '5px');
    expect(computedValue(host, 'border-top-left-radius')).toBe('5px');
    expect(computedValue(query(host, '.cngx-chip__remove'), 'border-top-left-radius')).toBe('5px');
  });
});
