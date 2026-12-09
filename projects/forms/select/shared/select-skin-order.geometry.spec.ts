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
// not, here the listbox padding. A data-mode cursor row keeps its inline-start
// bar and sets the skin's ring hook to transparent, so it shows one cursor
// indicator.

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

  it('keeps the bar as the only cursor indicator on a data-mode row', () => {
    const cursor = query(mount(), '.cursor');
    expect(computedValue(cursor, 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    expect(computedValue(cursor, 'box-shadow')).toContain('inset');
    expect(computedValue(cursor, 'box-shadow')).toContain('3px 0px 0px 0px');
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
