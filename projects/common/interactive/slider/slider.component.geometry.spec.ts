import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxSlider } from './slider.component';

// Runs in a real Chromium (the `test-geometry` target). Mounted under an RTL
// root: the single-thumb value readout, the value bubble, and the tick labels
// are self-contained numbers that must compute `unicode-bidi: isolate`
// (isolate-only, bucket A). jsdom reports `''` for every read.

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `
    <cngx-slider
      aria-label="Volume"
      [value]="50"
      [min]="0"
      [max]="100"
      [step]="25"
      showValue
      showTicks
      showTickLabels
    />
  `,
})
class SliderValueHost {}

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `<cngx-slider aria-label="Volume" [value]="50" [min]="0" [max]="100" showValueBubble />`,
})
class SliderBubbleHost {}

@Component({
  standalone: true,
  imports: [CngxSlider],
  template: `<cngx-slider
    aria-label="Volume"
    orientation="vertical"
    [value]="30"
    [min]="0"
    [max]="100"
    showValueBubble
  />`,
})
class VerticalBubbleHost {}

let mountedRoot: HTMLElement | null = null;

function mount(
  host: typeof SliderValueHost | typeof SliderBubbleHost | typeof VerticalBubbleHost,
): HTMLElement {
  const fixture = TestBed.createComponent(host);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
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
  document.documentElement.removeAttribute('dir');
});

describe('CngxSlider single-value surfaces isolate under dir=rtl', () => {
  it('isolates the floating value and the tick labels (isolate-only)', () => {
    document.documentElement.dir = 'rtl';
    const root = mount(SliderValueHost);
    expect(computedValue(query(root, '.cngx-slider__value'), 'unicode-bidi')).toBe('isolate');
    expect(computedValue(query(root, '.cngx-slider__tick-label'), 'unicode-bidi')).toBe('isolate');
  });

  it('isolates the value bubble (isolate-only)', () => {
    document.documentElement.dir = 'rtl';
    const root = mount(SliderBubbleHost);
    expect(computedValue(query(root, '.cngx-slider__bubble'), 'unicode-bidi')).toBe('isolate');
  });
});

describe('CngxSlider vertical value bubble', () => {
  it('sits beside the track, block-centred on the thumb', () => {
    const root = mount(VerticalBubbleHost);
    const bubble = query(root, '.cngx-slider__bubble').getBoundingClientRect();
    const thumb = query(root, '.cngx-slider__thumb').getBoundingClientRect();
    const track = query(root, '.cngx-slider__track').getBoundingClientRect();
    expect(bubble.right).toBeLessThan(track.left);
    const bubbleMid = bubble.top + bubble.height / 2;
    const thumbMid = thumb.top + thumb.height / 2;
    expect(Math.abs(bubbleMid - thumbMid)).toBeLessThanOrEqual(1);
  });
});

describe('CngxSlider vertical layout (ltr)', () => {
  it('centres the thumb on its value along the block axis, measured from the bottom', () => {
    const root = mount(VerticalBubbleHost);
    const thumb = query(root, '.cngx-slider__thumb').getBoundingClientRect();
    const track = query(root, '.cngx-slider__track').getBoundingClientRect();
    const thumbMid = thumb.top + thumb.height / 2;
    expect(Math.abs(thumbMid - (track.bottom - 0.3 * track.height))).toBeLessThanOrEqual(1);
  });
});
