/// <reference types="@vitest/browser-playwright" />

import { CUSTOM_ELEMENTS_SCHEMA, Component, ViewEncapsulation, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxRangeSlider } from './range-slider.component';
import { CngxSlider } from './slider.component';

// Runs in a real Chromium (the `test-geometry` target). Under rtl the pointer
// maps from the right edge and every thumb, label, bubble and band is drawn at
// its value: the centring translate and the gradient angle read the private
// --_cngx-slider-inline-sign that flips on :dir(rtl). The root dir is reset in
// afterEach because the builder runs with `isolate: false`.

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `
    <cngx-slider
      class="sl-value"
      aria-label="Volume"
      [value]="25"
      [min]="0"
      [max]="100"
      [step]="25"
      showValue
      showTickLabels
    />
    <cngx-slider
      class="sl-bubble"
      aria-label="Volume"
      [value]="25"
      [min]="0"
      [max]="100"
      showValueBubble
    />
  `,
})
class SingleHost {}

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `<cngx-slider aria-label="Volume" [value]="50" [min]="0" [max]="100" />`,
})
class PointerHost {}

@Component({
  standalone: true,
  imports: [CngxRangeSlider],
  template: `<cngx-range-slider [value]="[20, 60]" [min]="0" [max]="100" />`,
})
class RangeHost {}

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `<cngx-slider
    aria-label="Volume"
    orientation="vertical"
    [value]="40"
    [min]="0"
    [max]="100"
  />`,
})
class VerticalHost {}

@Component({
  selector: 'cngx-slider-rtl-bare-host',
  standalone: true,
  styleUrls: ['../../theming/components/cngx-slider.css'],
  encapsulation: ViewEncapsulation.None,
  // Bare headless markup carrying only the shipped attributes and classes; the
  // directives themselves are not under test here.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div dir="rtl" style="inline-size: 400px">
      <span cngxSliderTrack class="bare-single" style="--cngx-slider-fraction: 0.25">
        <span class="cngx-slider__track"><span class="cngx-slider__fill"></span></span>
        <span class="cngx-slider__thumb"></span>
      </span>
      <span cngxRangeSliderTrack class="bare-range">
        <span class="cngx-slider__track"></span>
        <span cngxSliderThumb class="bare-start" style="--cngx-slider-fraction: 0.2"></span>
        <span cngxSliderThumb class="bare-end" style="--cngx-slider-fraction: 0.6"></span>
      </span>
    </div>
  `,
})
class BareHost {}

let mountedRoot: HTMLElement | null = null;

function mount(host: Type<unknown>): HTMLElement {
  const fixture = TestBed.createComponent(host);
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

function centreX(el: Element): number {
  const r = el.getBoundingClientRect();
  return r.left + r.width / 2;
}

/** X of `fraction` along `box`, measured from its inline start. */
function inlineX(box: Element, fraction: number, rtl: boolean): number {
  const r = box.getBoundingClientRect();
  return rtl ? r.right - fraction * r.width : r.left + fraction * r.width;
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
  document.documentElement.removeAttribute('dir');
});

describe.each([
  ['rtl', true],
  ['ltr', false],
] as const)('slider geometry under dir=%s', (dir, rtl) => {
  it('centres the thumb, value label and tick labels on their value', () => {
    document.documentElement.dir = dir;
    const root = mount(SingleHost);
    const host = one(root, '.sl-value');
    const thumb = one(host, '.cngx-slider__thumb');
    expect(Math.abs(centreX(thumb) - inlineX(host, 0.25, rtl))).toBeLessThanOrEqual(1);
    expect(
      Math.abs(centreX(one(host, '.cngx-slider__value')) - centreX(thumb)),
    ).toBeLessThanOrEqual(1);

    const labels = Array.from(host.querySelectorAll('.cngx-slider__tick-label'));
    expect(labels.length).toBe(5);
    labels.forEach((label, i) => {
      expect(Math.abs(centreX(label) - inlineX(host, i * 0.25, rtl))).toBeLessThanOrEqual(1);
    });
  });

  it('centres the value bubble on the thumb', () => {
    document.documentElement.dir = dir;
    const root = mount(SingleHost);
    const host = one(root, '.sl-bubble');
    const thumb = one(host, '.cngx-slider__thumb');
    expect(Math.abs(centreX(thumb) - inlineX(host, 0.25, rtl))).toBeLessThanOrEqual(1);
    expect(
      Math.abs(centreX(one(host, '.cngx-slider__bubble')) - centreX(thumb)),
    ).toBeLessThanOrEqual(1);
  });

  it('sets the value under the pointer and draws the thumb there', () => {
    document.documentElement.dir = dir;
    const root = mount(PointerHost);
    const host = one(root, 'cngx-slider');
    const r = host.getBoundingClientRect();
    const x = r.left + 0.9 * r.width;
    host.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: x,
        clientY: r.top + r.height / 2,
        pointerId: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    TestBed.tick();
    expect(host.getAttribute('aria-valuenow')).toBe(rtl ? '10' : '90');
    expect(Math.abs(centreX(one(host, '.cngx-slider__thumb')) - x)).toBeLessThanOrEqual(1);
  });

  it('centres both range thumbs on their value and mirrors the band', () => {
    document.documentElement.dir = dir;
    const root = mount(RangeHost);
    const host = one(root, 'cngx-range-slider');
    const [start, end] = Array.from(host.querySelectorAll('[cngxSliderThumb]'));
    expect(Math.abs(centreX(start) - inlineX(host, 0.2, rtl))).toBeLessThanOrEqual(1);
    expect(Math.abs(centreX(end) - inlineX(host, 0.6, rtl))).toBeLessThanOrEqual(1);
    const image = computedValue(one(host, '.cngx-slider__track'), 'background-image');
    expect(image).toMatch(rtl ? /^linear-gradient\(-90deg,/ : /^linear-gradient\(90deg,/);
  });

  it('centres the vertical thumb on the track across the block axis', () => {
    document.documentElement.dir = dir;
    const root = mount(VerticalHost);
    const host = one(root, 'cngx-slider');
    const thumb = one(host, '.cngx-slider__thumb');
    const track = one(host, '.cngx-slider__track');
    expect(Math.abs(centreX(thumb) - centreX(track))).toBeLessThanOrEqual(1);
  });
});

describe('headless slider skin inside a dir="rtl" island', () => {
  it('centres the single and the range thumbs on their value', () => {
    const root = mount(BareHost);
    const single = one(root, '.bare-single');
    const range = one(root, '.bare-range');
    expect(
      Math.abs(centreX(one(single, '.cngx-slider__thumb')) - inlineX(single, 0.25, true)),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(centreX(one(range, '.bare-start')) - inlineX(range, 0.2, true)),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(centreX(one(range, '.bare-end')) - inlineX(range, 0.6, true)),
    ).toBeLessThanOrEqual(1);
  });
});
