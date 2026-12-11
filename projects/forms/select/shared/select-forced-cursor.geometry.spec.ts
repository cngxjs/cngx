/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CngxCheckboxIndicator, CngxRadioIndicator } from '@cngx/common/display';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

// Runs in a real Chromium (the `test-geometry` target). Under forced colors the
// keyboard-cursor option and the active tree node paint the Highlight pair.
// Chromium draws a Canvas backplate behind text, so without opting out the
// HighlightText label sat on that plate and vanished. Both rows now opt out and
// declare HighlightText as the ink for nested indicators, and both recolour
// their 2px inset cursor ring HighlightText.

const SCHEMES = ['light', 'dark'] as const;

@Component({
  selector: 'cngx-select-forced-cursor-host',
  standalone: true,
  styleUrls: [
    '../../../core/theming/system-tokens.css',
    './select-base.css',
    '../tree-select/tree-select-panel.component.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div role="listbox">
      <div class="cngx-select__option cngx-option--highlighted option-cursor">Blue</div>
    </div>
    <div role="tree">
      <div class="cngx-tree-select__node cngx-tree-select__node--active node-active">Frontend</div>
      <div
        class="cngx-tree-select__node cngx-tree-select__node--active node-disabled"
        aria-disabled="true"
      >
        Backend
      </div>
    </div>
    <span class="probe-highlighttext" style="color: HighlightText; border-color: GrayText"></span>
  `,
})
class CursorHost {}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(CursorHost);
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

afterEach(async () => {
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe.each(SCHEMES)('select cursor rows under forced colors, %s', (scheme) => {
  it('opt out of forcing and declare HighlightText as the row ink', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
    const root = mount();
    const ink = computedValue(one(root, '.probe-highlighttext'), 'color');
    for (const sel of ['.option-cursor', '.node-active']) {
      const row = one(root, sel);
      expect(computedValue(row, 'forced-color-adjust'), sel).toBe('none');
      expect(computedValue(row, 'color'), sel).toBe(ink);
      expect(getComputedStyle(row).getPropertyValue('--_cngx-forced-ink').trim(), sel).toBe('HighlightText');
      expect(computedValue(row, 'outline-style'), sel).toBe('solid');
      expect(computedValue(row, 'outline-width'), sel).toBe('2px');
      expect(computedValue(row, 'outline-offset'), sel).toBe('-2px');
      expect(computedValue(row, 'outline-color'), sel).toBe(ink);
    }
  });

  it('take a consumer ring width on the forced ring and its inset', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
    const root = mount();
    root.style.setProperty('--cngx-option-cursor-ring-width', '3px');
    const ink = computedValue(one(root, '.probe-highlighttext'), 'color');
    for (const sel of ['.option-cursor', '.node-active']) {
      const row = one(root, sel);
      expect(computedValue(row, 'outline-color'), sel).toBe(ink);
      expect(computedValue(row, 'outline-width'), sel).toBe('3px');
      expect(computedValue(row, 'outline-offset'), sel).toBe('-3px');
    }
  });

  it('keeps GrayText on a disabled active tree node', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
    const root = mount();
    const grayText = computedValue(one(root, '.probe-highlighttext'), 'border-top-color');
    expect(computedValue(one(root, '.node-disabled'), 'color')).toBe(grayText);
  });
});

// The select sheet is global (ViewEncapsulation.None), so its forced selected
// bar must stay on select rows: a selected `[cngxOption]` row of a paginator or
// command panel on the same page keeps only the listbox forced paint.
@Component({
  selector: 'cngx-select-forced-selected-host',
  standalone: true,
  styleUrls: [
    '../../../core/theming/system-tokens.css',
    '../../../common/theming/components/cngx-listbox.css',
    './select-base.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div role="listbox" class="select-rows">
      <div
        class="cngx-select__option cngx-select__option--selected cngx-option cngx-option--selected data-selected"
      >
        Blue
      </div>
    </div>
    <div role="listbox" class="cngx-listbox">
      <div class="cngx-option cngx-option--selected foreign-selected">25 per page</div>
    </div>
    <span class="probe-canvastext" style="color: CanvasText"></span>
  `,
})
class SelectedHost {}

describe.each(SCHEMES)('select selected bar under forced colors, %s', (scheme) => {
  async function mountSelected(): Promise<HTMLElement> {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
    const fixture = TestBed.createComponent(SelectedHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    // A projected declarative row is the `<cngx-option>` element itself.
    const declarative = document.createElement('cngx-option');
    declarative.className = 'cngx-option cngx-option--selected declarative-selected';
    declarative.textContent = 'Green';
    one(mountedRoot, '.select-rows').appendChild(declarative);
    return mountedRoot;
  }

  it('keeps the CanvasText bar on selected select rows', async () => {
    const root = await mountSelected();
    const canvasText = computedValue(one(root, '.probe-canvastext'), 'color');
    for (const sel of ['.data-selected', '.declarative-selected']) {
      const row = one(root, sel);
      expect(computedValue(row, 'border-inline-start-style'), sel).toBe('solid');
      expect(computedValue(row, 'border-inline-start-width'), sel).toBe('2px');
      expect(computedValue(row, 'border-inline-start-color'), sel).toBe(canvasText);
    }
  });

  it('does not restyle a selected common [cngxOption] row outside a select', async () => {
    const root = await mountSelected();
    const row = one(root, '.foreign-selected');
    expect(computedValue(row, 'border-inline-start-style')).toBe('none');
    expect(computedValue(row, 'border-inline-start-width')).toBe('0px');
  });
});

// The bare checkmark paints `--cngx-select-check-color` through the indicator
// token, and a selected row opts out of forcing for its bar, so under forced
// colors the primary leaked onto the glyph. A selected row's checkmark takes
// the row ink instead: HighlightText on the listbox skin's Highlight plate,
// CanvasText without the skin. The boxed and radio indicators keep their own
// forced rules, so the new rule must not reach them.
const FORCED_CHECKMARK =
  '.cngx-select__option--selected .cngx-select__check.cngx-checkbox-indicator--checkmark';

const GLYPH_ROWS = `
  <div role="listbox">
    <div
      class="cngx-select__option cngx-select__option--selected cngx-option cngx-option--selected mark-row"
    >
      <cngx-checkbox-indicator class="cngx-select__check" variant="checkmark" [checked]="true" />
      Red
    </div>
    <div
      class="cngx-select__option cngx-select__option--selected cngx-option cngx-option--selected box-row"
    >
      <cngx-checkbox-indicator class="cngx-select__check" variant="checkbox" [checked]="true" />
      Green
    </div>
    <div
      class="cngx-select__option cngx-select__option--selected cngx-option cngx-option--selected radio-row"
    >
      <cngx-radio-indicator class="cngx-select__check" [checked]="true" />
      Blue
    </div>
  </div>
  <span class="probe-ink" style="color: CanvasText; border-color: HighlightText"></span>
`;

@Component({
  selector: 'cngx-select-forced-glyph-skinned-host',
  standalone: true,
  imports: [CngxCheckboxIndicator, CngxRadioIndicator],
  styleUrls: [
    '../../../core/theming/system-tokens.css',
    '../../../common/theming/components/cngx-listbox.css',
    './select-base.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: GLYPH_ROWS,
})
class SkinnedGlyphHost {}

@Component({
  selector: 'cngx-select-forced-glyph-bare-host',
  standalone: true,
  imports: [CngxCheckboxIndicator, CngxRadioIndicator],
  styleUrls: ['../../../core/theming/system-tokens.css', './select-base.css'],
  encapsulation: ViewEncapsulation.None,
  template: GLYPH_ROWS,
})
class BareGlyphHost {}

describe.each(SCHEMES)('select selected check glyph under forced colors, %s', (scheme) => {
  async function mountGlyphs(
    host: typeof SkinnedGlyphHost | typeof BareGlyphHost,
  ): Promise<HTMLElement> {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
    const fixture = TestBed.createComponent(host);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    return mountedRoot;
  }

  it('paints the checkmark HighlightText on a skinned selected row', async () => {
    const root = await mountGlyphs(SkinnedGlyphHost);
    const highlightText = computedValue(one(root, '.probe-ink'), 'border-top-color');
    const glyph = one(root, '.mark-row .cngx-checkbox-indicator__check');
    expect(computedValue(glyph, 'color')).toBe(highlightText);
  });

  it('paints the checkmark CanvasText on a selected row without the listbox skin', async () => {
    const root = await mountGlyphs(BareGlyphHost);
    const canvasText = computedValue(one(root, '.probe-ink'), 'color');
    const row = one(root, '.mark-row');
    // Proves the skin sheet of an earlier host is gone: no row ink declared.
    expect(getComputedStyle(row).getPropertyValue('--_cngx-forced-ink').trim()).toBe('');
    const glyph = one(root, '.mark-row .cngx-checkbox-indicator__check');
    expect(computedValue(glyph, 'color')).toBe(canvasText);
  });

  it('leaves the boxed checkbox and the radio indicator to their own forced rules', async () => {
    const root = await mountGlyphs(SkinnedGlyphHost);
    expect(one(root, '.mark-row .cngx-select__check').matches(FORCED_CHECKMARK)).toBe(true);
    expect(one(root, '.box-row .cngx-select__check').matches(FORCED_CHECKMARK)).toBe(false);
    expect(one(root, '.radio-row .cngx-select__check').matches(FORCED_CHECKMARK)).toBe(false);
  });
});
