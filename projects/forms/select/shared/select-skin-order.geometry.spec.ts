/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

// Runs in a real Chromium (the `test-geometry` target). The listbox skin is
// loaded after `select-base.css`, the adverse order a lazy global stylesheet or
// a micro-frontend shell produces. The skin sits in the nested
// `cngx.components.skin` layer, so the select row rules (directly in
// `cngx.components`) still win; the skin keeps painting where the select does
// not, here the listbox padding. A data-mode cursor row draws the same inset
// ring as the skin, through the shared `--cngx-option-cursor-ring-color` hook,
// so it shows one cursor indicator in either sheet order.

@Component({
  selector: 'cngx-select-skin-order-host',
  standalone: true,
  styleUrls: [
    '../../../core/theming/layers.css',
    '../../../core/theming/system-tokens.css',
    './select-base.css',
    '../../../common/theming/components/cngx-listbox.css',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div cngxListbox role="listbox" class="listbox">
      <div
        cngxOption
        role="option"
        class="cngx-select__option row"
        style="--cngx-select-option-min-height: 48px"
      >
        Red
      </div>
      <div
        cngxOption
        role="option"
        class="cngx-select__option cngx-select__option--pending pending"
      >
        Green
      </div>
      <div cngxOption role="option" class="cngx-select__option cngx-option--highlighted cursor">
        Blue
      </div>
    </div>
    <span class="probe-system" style="color: HighlightText; background-color: Highlight"></span>
    <span class="probe-strong" style="color: var(--cngx-color-primary-strong)"></span>
  `,
})
class SelectSkinOrderHost {}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(SelectSkinOrderHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

function query(root: ParentNode, selector: string): HTMLElement {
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

describe('select row vs the listbox skin loaded last', () => {
  it('keeps the select row radius', () => {
    const root = mount();
    expect(computedValue(query(root, '.row'), 'border-top-left-radius')).toBe('2px');
  });

  it('keeps the select row min-height token', () => {
    const root = mount();
    expect(computedValue(query(root, '.row'), 'min-height')).toBe('48px');
  });

  it('keeps the pending cursor', () => {
    const root = mount();
    expect(computedValue(query(root, '.pending'), 'cursor')).toBe('progress');
  });

  it('draws the inset ring as the only cursor indicator on a data-mode row', () => {
    const root = mount();
    const cursor = query(root, '.cursor');
    expect(computedValue(cursor, 'outline-style')).toBe('solid');
    expect(computedValue(cursor, 'outline-width')).toBe('2px');
    expect(computedValue(cursor, 'outline-offset')).toBe('-2px');
    expect(computedValue(cursor, 'outline-color')).toBe(
      computedValue(query(root, '.probe-strong'), 'color'),
    );
    expect(computedValue(cursor, 'outline-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(computedValue(cursor, 'box-shadow')).toBe('none');
  });

  it('lets a consumer ring hook on the listbox recolour the select row', () => {
    const root = mount();
    query(root, '.listbox').style.setProperty('--cngx-option-cursor-ring-color', 'rgb(0, 128, 0)');
    expect(computedValue(query(root, '.cursor'), 'outline-color')).toBe('rgb(0, 128, 0)');
  });

  it('lets a consumer ring width on the listbox reach the select row ring and its inset', () => {
    const root = mount();
    query(root, '.listbox').style.setProperty('--cngx-option-cursor-ring-width', '3px');
    expect(computedValue(query(root, '.cursor'), 'outline-width')).toBe('3px');
    expect(computedValue(query(root, '.cursor'), 'outline-offset')).toBe('-3px');
  });

  it('draws the same ring under dir="rtl"', () => {
    const root = mount();
    const cursor = query(root, '.cursor');
    const ltr = ['outline-style', 'outline-width', 'outline-offset', 'outline-color'].map((p) =>
      computedValue(cursor, p),
    );
    query(root, '.listbox').setAttribute('dir', 'rtl');
    const rtl = ['outline-style', 'outline-width', 'outline-offset', 'outline-color'].map((p) =>
      computedValue(cursor, p),
    );
    expect(rtl).toEqual(ltr);
    expect(computedValue(cursor, 'box-shadow')).toBe('none');
  });

  it('still paints the listbox padding the select does not own', () => {
    const root = mount();
    expect(computedValue(query(root, '.listbox'), 'padding-top')).toBe('4px');
  });
});

describe('select cursor row vs the listbox skin loaded last, forced colors', () => {
  afterEach(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] });
  });

  // Both forced cursor rules are unlayered; the select rule must win even
  // though the listbox sheet comes later.
  it('keeps the HighlightText ring on the Highlight plate', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    const root = mount();
    const probe = query(root, '.probe-system');
    const cursor = query(root, '.cursor');
    expect(computedValue(cursor, 'outline-color')).toBe(computedValue(probe, 'color'));
    expect(computedValue(cursor, 'background-color')).toBe(
      computedValue(probe, 'background-color'),
    );
  });
});
