import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxRangeSlider } from './range-slider.component';

// Runs in a real Chromium (the `test-geometry` target). Mounted under an RTL
// root so the direction read discriminates: the readout is the translated
// `rangeValue` message and follows the page direction, while
// --cngx-slider-range-direction still pins a fixed ltr `a - b`. An ltr mount
// would make the direction read vacuous.

@Component({
  standalone: true,
  imports: [CngxRangeSlider],
  template: `<cngx-range-slider [value]="[20, 80]" [min]="0" [max]="100" [showValue]="true" />`,
})
class RangeSliderHost {}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(RangeSliderHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  const readout = mountedRoot.querySelector('.cngx-slider__value--range');
  if (!readout) {
    throw new Error('cngx-range-slider range readout did not render');
  }
  return readout as HTMLElement;
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
  document.documentElement.removeAttribute('dir');
  document.documentElement.style.removeProperty('--cngx-slider-range-direction');
});

describe('CngxRangeSlider geometry (rtl)', () => {
  it('isolates the range readout and lets it follow dir=rtl', () => {
    document.documentElement.dir = 'rtl';
    const readout = mount();
    expect(computedValue(readout, 'unicode-bidi')).toBe('isolate');
    expect(computedValue(readout, 'direction')).toBe('rtl');
  });

  it('pins the readout to ltr through the direction token', () => {
    document.documentElement.dir = 'rtl';
    document.documentElement.style.setProperty('--cngx-slider-range-direction', 'ltr');
    const readout = mount();
    expect(computedValue(readout, 'direction')).toBe('ltr');
  });
});

describe('CngxRangeSlider fill band (ltr)', () => {
  it('paints the track gradient stops at the start and end fractions', () => {
    mount();
    const track = mountedRoot?.querySelector('.cngx-slider__track');
    if (!track) {
      throw new Error('cngx-range-slider track did not render');
    }
    const stops = computedValue(track, 'background-image').match(/\d+(?:\.\d+)?%/g);
    expect(stops).toEqual(['20%', '20%', '80%', '80%']);
  });
});

@Component({
  standalone: true,
  imports: [CngxRangeSlider],
  template: `<div style="inline-size: 400px">
    <cngx-range-slider [(value)]="value" [min]="0" [max]="1000" [step]="10" />
  </div>`,
})
class StackedHost {
  value: [number, number] = [1000, 1000];
}

describe('CngxRangeSlider stacked thumbs at max', () => {
  it('hands the pointer to the start thumb and lets a drag separate the thumbs', () => {
    const fixture = TestBed.createComponent(StackedHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const [start, end] = Array.from(mountedRoot.querySelectorAll<HTMLElement>('[cngxSliderThumb]'));
    const r = start.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    expect(document.elementFromPoint(x, y)).toBe(start);

    const host = mountedRoot.querySelector('cngx-range-slider') as HTMLElement;
    const track = host.getBoundingClientRect();
    start.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: x,
        clientY: y,
        pointerId: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    start.dispatchEvent(
      new PointerEvent('pointermove', {
        clientX: track.left + track.width / 2,
        clientY: y,
        pointerId: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    start.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true }));
    fixture.detectChanges();
    const [startValue, endValue] = fixture.componentInstance.value;
    expect(startValue).toBeLessThan(1000);
    expect(endValue).toBe(1000);
    expect(end.getAttribute('aria-valuenow')).toBe('1000');
  });
});
