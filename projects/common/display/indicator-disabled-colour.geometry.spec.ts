/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

import { CngxCheckbox, CngxRadio, CngxRadioGroup } from '@cngx/common/interactive';

import { CngxCheckboxIndicator } from './checkbox-indicator/checkbox-indicator.component';
import { CngxRadioIndicator } from './radio-indicator/radio-indicator.component';

// Runs in a real Chromium (the `test-geometry` target). A disabled checkbox or
// radio indicator fades by colour, never opacity: stroke, glyph and checked
// fill take the 38% text recipe of a disabled field, and under forced colors
// the indicator reads GrayText instead of collapsing to CanvasText.

const SCHEMES = ['light', 'dark'] as const;

@Component({
  selector: 'cngx-indicator-disabled-host',
  standalone: true,
  styleUrls: [
    '../../core/theming/system-tokens.css',
    './checkbox-indicator/checkbox-indicator.component.css',
    './radio-indicator/radio-indicator.component.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (scheme of schemes; track scheme) {
      <div [attr.data-color-scheme]="scheme" [class]="'scheme-' + scheme">
        <span
          class="cngx-checkbox-indicator cngx-checkbox-indicator--md cngx-checkbox-indicator--checked cngx-checkbox-indicator--disabled cbi-checked"
        >
          <span class="cngx-checkbox-indicator__box">
            <span class="cngx-checkbox-indicator__check">✓</span>
          </span>
        </span>
        <span
          class="cngx-checkbox-indicator cngx-checkbox-indicator--md cngx-checkbox-indicator--disabled cbi-unchecked"
        >
          <span class="cngx-checkbox-indicator__box"></span>
        </span>
        <span
          class="cngx-checkbox-indicator cngx-checkbox-indicator--md cngx-checkbox-indicator--checked cbi-enabled"
        >
          <span class="cngx-checkbox-indicator__box">
            <span class="cngx-checkbox-indicator__check">✓</span>
          </span>
        </span>
        <span
          class="cngx-radio-indicator cngx-radio-indicator--md cngx-radio-indicator--checked cngx-radio-indicator--disabled rbi-checked"
        >
          <svg class="cngx-radio-indicator__svg" viewBox="0 0 24 24">
            <circle class="cngx-radio-indicator__circle" cx="12" cy="12" r="11.25" />
            <circle class="cngx-radio-indicator__dot" cx="12" cy="12" r="12" />
          </svg>
        </span>
        <span class="cngx-radio-indicator cngx-radio-indicator--md cngx-radio-indicator--disabled rbi-unchecked">
          <svg class="cngx-radio-indicator__svg" viewBox="0 0 24 24">
            <circle class="cngx-radio-indicator__circle" cx="12" cy="12" r="11.25" />
          </svg>
        </span>
        <span
          class="probe-disabled"
          style="color: color-mix(in oklab, var(--cngx-color-text) 38%, transparent)"
        ></span>
        <span class="probe-surface" style="color: var(--cngx-color-surface)"></span>
      </div>
    }
    <span class="probe-gray" style="color: GrayText"></span>
    <span class="probe-canvastext" style="color: CanvasText"></span>
    <span class="probe-highlighttext" style="color: HighlightText"></span>
    <!-- A non-system author colour on the plain row: the forced ink must not inherit it. -->
    <span class="cngx-radio-indicator cngx-radio-indicator--md cngx-radio-indicator--checked plain-radio" style="color: rgb(200, 0, 0)">
      <svg class="cngx-radio-indicator__svg" viewBox="0 0 24 24">
        <circle class="cngx-radio-indicator__circle" cx="12" cy="12" r="11.25" />
        <circle class="cngx-radio-indicator__dot" cx="12" cy="12" r="12" />
      </svg>
    </span>
    <div
      class="opted-out"
      style="forced-color-adjust: none; background: Highlight; color: HighlightText; --_cngx-forced-ink: HighlightText"
    >
      <span class="cngx-checkbox-indicator cngx-checkbox-indicator--md cngx-checkbox-indicator--checked">
        <span class="cngx-checkbox-indicator__box"><span class="cngx-checkbox-indicator__check">✓</span></span>
      </span>
      <span class="cngx-radio-indicator cngx-radio-indicator--md cngx-radio-indicator--checked">
        <svg class="cngx-radio-indicator__svg" viewBox="0 0 24 24">
          <circle class="cngx-radio-indicator__circle" cx="12" cy="12" r="11.25" />
          <circle class="cngx-radio-indicator__dot" cx="12" cy="12" r="12" />
        </svg>
      </span>
    </div>
  `,
})
class IndicatorHost {
  readonly schemes = SCHEMES;
}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(IndicatorHost);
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

function effectiveOpacity(el: Element): number {
  let value = 1;
  for (let node: Element | null = el; node; node = node.parentElement) {
    value *= parseFloat(computedValue(node, 'opacity'));
  }
  return value;
}

async function forceColors(scheme: string): Promise<void> {
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'forced-colors', value: 'active' },
      { name: 'prefers-color-scheme', value: scheme },
    ],
  });
}

afterEach(async () => {
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe.each(SCHEMES)('disabled indicators, %s', (scheme) => {
  const at = (root: HTMLElement, selector: string): HTMLElement =>
    one(root, `.scheme-${scheme} ${selector}`);
  const disabledColour = (root: HTMLElement): string =>
    computedValue(at(root, '.probe-disabled'), 'color');

  it('keeps every disabled indicator at full opacity', () => {
    const root = mount();
    for (const sel of ['.cbi-checked', '.cbi-unchecked', '.rbi-checked', '.rbi-unchecked']) {
      expect(effectiveOpacity(at(root, `${sel} [class*='__']:last-child`)), sel).toBe(1);
    }
  });

  it('paints the checkbox stroke and checked fill with the disabled colour', () => {
    const root = mount();
    const colour = disabledColour(root);
    expect(computedValue(at(root, '.cbi-unchecked .cngx-checkbox-indicator__box'), 'border-top-color')).toBe(colour);
    expect(computedValue(at(root, '.cbi-checked .cngx-checkbox-indicator__box'), 'background-color')).toBe(colour);
    // The border clears: the translucent fill already paints under it.
    expect(computedValue(at(root, '.cbi-checked .cngx-checkbox-indicator__box'), 'border-top-color')).toBe(
      'rgba(0, 0, 0, 0)',
    );
  });

  it('switches the checked glyph to the surface so it reads on the grey fill', () => {
    const root = mount();
    expect(computedValue(at(root, '.cbi-checked .cngx-checkbox-indicator__check'), 'color')).toBe(
      computedValue(at(root, '.probe-surface'), 'color'),
    );
  });

  it('paints the radio ring and dot with the disabled colour', () => {
    const root = mount();
    const colour = disabledColour(root);
    expect(computedValue(at(root, '.rbi-checked .cngx-radio-indicator__circle'), 'stroke')).toBe(colour);
    expect(computedValue(at(root, '.rbi-checked .cngx-radio-indicator__dot'), 'fill')).toBe(colour);
    expect(computedValue(at(root, '.rbi-unchecked .cngx-radio-indicator__circle'), 'stroke')).toBe(colour);
  });

  it('reads GrayText under forced colors, the enabled indicator does not', async () => {
    await forceColors(scheme);
    const root = mount();
    const gray = computedValue(one(root, '.probe-gray'), 'color');
    expect(computedValue(at(root, '.cbi-unchecked .cngx-checkbox-indicator__box'), 'border-top-color')).toBe(gray);
    expect(computedValue(at(root, '.cbi-checked .cngx-checkbox-indicator__box'), 'background-color')).toBe(gray);
    expect(computedValue(at(root, '.cbi-checked .cngx-checkbox-indicator__box'), 'forced-color-adjust')).toBe('none');
    expect(computedValue(at(root, '.rbi-checked .cngx-radio-indicator__circle'), 'stroke')).toBe(gray);
    expect(computedValue(at(root, '.rbi-checked .cngx-radio-indicator__dot'), 'fill')).toBe(gray);
    expect(computedValue(at(root, '.cbi-enabled .cngx-checkbox-indicator__box'), 'border-top-color')).not.toBe(gray);
  });

  it('paints checked indicators in the row ink inside a row that opts out of forcing', async () => {
    await forceColors(scheme);
    const root = mount();
    const ink = computedValue(one(root, '.probe-highlighttext'), 'color');
    const box = one(root, '.opted-out .cngx-checkbox-indicator__box');
    expect(computedValue(box, 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(computedValue(box, 'border-top-color')).toBe(ink);
    expect(computedValue(one(root, '.opted-out .cngx-checkbox-indicator__check'), 'color')).toBe(ink);
    expect(computedValue(one(root, '.opted-out .cngx-radio-indicator__dot'), 'fill')).toBe(ink);
    expect(computedValue(one(root, '.opted-out .cngx-radio-indicator__circle'), 'stroke')).toBe(ink);
    expect(computedValue(at(root, '.cbi-enabled .cngx-checkbox-indicator__box'), 'border-top-color')).toBe(
      computedValue(one(root, '.probe-canvastext'), 'color'),
    );
    expect(computedValue(one(root, '.plain-radio .cngx-radio-indicator__dot'), 'fill')).toBe(
      computedValue(one(root, '.probe-canvastext'), 'color'),
    );
  });
});

// The Material bridge assigns the selection-control tokens on the hosts. The
// indicator's disabled recipe re-points them on the indicator element, and the
// box, ring and dot must inherit that - a bridge assignment on the inner
// elements would shadow it. The enabled twins prove the bridge is live.
@Component({
  selector: 'cngx-indicator-disabled-bridge-host',
  standalone: true,
  imports: [CngxCheckbox, CngxRadioGroup, CngxRadio, CngxCheckboxIndicator, CngxRadioIndicator],
  styleUrls: [
    '../../core/theming/layers.css',
    '../../core/theming/system-tokens.css',
    './indicator-disabled-colour.spec-host.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="cngx-material-bridge">
      <cngx-checkbox class="cb-disabled" [value]="true" [disabled]="true">Disabled</cngx-checkbox>
      <cngx-checkbox class="cb-enabled" [value]="true">Enabled</cngx-checkbox>
      <cngx-checkbox class="cb-unchecked-disabled" [disabled]="true">Disabled</cngx-checkbox>
      <cngx-checkbox class="cb-unchecked-enabled">Enabled</cngx-checkbox>
      <cngx-radio-group class="rg-disabled" [value]="'a'" [disabled]="true">
        <cngx-radio value="a">Disabled</cngx-radio>
      </cngx-radio-group>
      <cngx-radio-group class="rg-enabled" [value]="'a'">
        <cngx-radio value="a">Enabled</cngx-radio>
      </cngx-radio-group>
      <cngx-checkbox-indicator class="cbi-standalone" [checked]="true" [disabled]="true" />
      <cngx-radio-indicator class="rbi-standalone" [checked]="true" [disabled]="true" />
      <cngx-checkbox-indicator class="cbi-unchecked-standalone" [disabled]="true" />
      <span
        class="probe-disabled"
        style="color: color-mix(in oklab, var(--cngx-color-text) 38%, transparent)"
      ></span>
      <span class="probe-surface" style="color: var(--cngx-color-surface)"></span>
      <span class="probe-primary" style="color: var(--mat-sys-primary)"></span>
      <span class="probe-on-surface-variant" style="color: var(--mat-sys-on-surface-variant)"></span>
    </div>
  `,
})
class BridgedIndicatorHost {}

function mountBridged(): HTMLElement {
  const fixture = TestBed.createComponent(BridgedIndicatorHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

describe('disabled indicators under the Material bridge', () => {
  const probe = (root: HTMLElement, name: string): string =>
    computedValue(one(root, `.probe-${name}`), 'color');

  it('paints the disabled checked box with the disabled colour, wrapper and standalone', () => {
    const root = mountBridged();
    const disabled = probe(root, 'disabled');
    const primary = probe(root, 'primary');
    for (const host of ['.cb-disabled', '.cbi-standalone']) {
      const box = one(root, `${host} .cngx-checkbox-indicator__box`);
      expect(computedValue(box, 'background-color'), host).toBe(disabled);
      expect(computedValue(box, 'border-top-color'), host).toBe('rgba(0, 0, 0, 0)');
      expect(computedValue(box, 'background-color'), host).not.toBe(primary);
      expect(computedValue(one(root, `${host} .cngx-checkbox-indicator__check`), 'color'), host).toBe(
        probe(root, 'surface'),
      );
    }
  });

  it('paints the disabled checked radio ring and dot with the disabled colour', () => {
    const root = mountBridged();
    const disabled = probe(root, 'disabled');
    for (const host of ['.rg-disabled', '.rbi-standalone']) {
      expect(computedValue(one(root, `${host} .cngx-radio-indicator__circle`), 'stroke'), host).toBe(disabled);
      expect(computedValue(one(root, `${host} .cngx-radio-indicator__dot`), 'fill'), host).toBe(disabled);
    }
  });

  // The bridged border token is a full shorthand with a fixed colour, which
  // the disabled `color` cannot reach through currentColor.
  it('fades the disabled unchecked box border, wrapper and standalone', () => {
    const root = mountBridged();
    const disabled = probe(root, 'disabled');
    for (const host of ['.cb-unchecked-disabled', '.cbi-unchecked-standalone']) {
      expect(
        computedValue(one(root, `${host} .cngx-checkbox-indicator__box`), 'border-top-color'),
        host,
      ).toBe(disabled);
    }
    expect(
      computedValue(one(root, '.cb-unchecked-enabled .cngx-checkbox-indicator__box'), 'border-top-color'),
    ).toBe(probe(root, 'on-surface-variant'));
  });

  it('keeps the primary role on the enabled twins', () => {
    const root = mountBridged();
    const primary = probe(root, 'primary');
    expect(computedValue(one(root, '.cb-enabled .cngx-checkbox-indicator__box'), 'background-color')).toBe(primary);
    expect(computedValue(one(root, '.rg-enabled .cngx-radio-indicator__circle'), 'stroke')).toBe(primary);
    expect(computedValue(one(root, '.rg-enabled .cngx-radio-indicator__dot'), 'fill')).toBe(primary);
  });
});
