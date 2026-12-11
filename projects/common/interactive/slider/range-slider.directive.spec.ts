import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideDirection } from '@cngx/core';
import { describe, expect, it, vi } from 'vitest';

import { CngxRangeSliderTrack } from './range-slider.directive';
import { CngxSliderThumb } from './slider-thumb.directive';

@Component({
  template: `<div cngxRangeSliderTrack [(value)]="v" [min]="0" [max]="100" [step]="1">
    <span cngxSliderThumb="start"></span>
    <span cngxSliderThumb="end"></span>
  </div>`,
  imports: [CngxRangeSliderTrack, CngxSliderThumb],
})
class Host {
  v = signal<[number, number]>([20, 80]);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const thumbs = fixture.debugElement
    .queryAll(By.directive(CngxSliderThumb))
    .map((de) => de.nativeElement as HTMLElement);
  return { fixture, host: fixture.componentInstance, start: thumbs[0], end: thumbs[1] };
}

function press(el: HTMLElement, key: string): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
}

describe('CngxRangeSliderTrack + CngxSliderThumb', () => {
  it('renders two role=slider thumbs reflecting each tuple end', () => {
    const { start, end } = setup();
    expect(start.getAttribute('role')).toBe('slider');
    expect(end.getAttribute('role')).toBe('slider');
    expect(start.getAttribute('aria-valuenow')).toBe('20');
    expect(end.getAttribute('aria-valuenow')).toBe('80');
  });

  it('bounds each thumb by its sibling (start max = end value, end min = start value)', () => {
    const { start, end } = setup();
    expect(start.getAttribute('aria-valuemin')).toBe('0');
    expect(start.getAttribute('aria-valuemax')).toBe('80');
    expect(end.getAttribute('aria-valuemin')).toBe('20');
    expect(end.getAttribute('aria-valuemax')).toBe('100');
  });

  it('moves a thumb with the keyboard and writes back into the tuple', () => {
    const { fixture, host, start } = setup();
    press(start, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([21, 80]);
  });

  it('prevents the start thumb from crossing the end thumb', () => {
    const { fixture, host, start } = setup();
    press(start, 'End');
    fixture.detectChanges();
    expect(host.v()).toEqual([80, 80]);
    press(start, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([80, 80]);
  });

  it('prevents the end thumb from crossing the start thumb', () => {
    const { fixture, host, end } = setup();
    press(end, 'Home');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 20]);
    press(end, 'ArrowLeft');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 20]);
  });

  it('drags a thumb using the shared track geometry, not the thumb element', () => {
    const { fixture, host, start } = setup();
    const rangeEl = fixture.debugElement.query(By.directive(CngxRangeSliderTrack))
      .nativeElement as HTMLElement;
    rangeEl.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10 }) as DOMRect;
    start.setPointerCapture = () => undefined;
    start.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 60, clientY: 5, pointerId: 1, cancelable: true }),
    );
    fixture.detectChanges();
    // 60 / 200 = 0.3 -> 30 on a 0..100 track, snapped to step 1.
    expect(host.v()[0]).toBe(30);
  });

  it('honours largeStep for PageUp/PageDown on a thumb', () => {
    @Component({
      template: `<div cngxRangeSliderTrack [(value)]="v" [min]="0" [max]="1000" [step]="10" [largeStep]="100">
        <span cngxSliderThumb="start"></span>
        <span cngxSliderThumb="end"></span>
      </div>`,
      imports: [CngxRangeSliderTrack, CngxSliderThumb],
    })
    class LargeStepHost {
      v = signal<[number, number]>([200, 800]);
    }
    const fixture = TestBed.createComponent(LargeStepHost);
    fixture.detectChanges();
    const start = fixture.debugElement
      .queryAll(By.directive(CngxSliderThumb))[0]
      .nativeElement as HTMLElement;
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', cancelable: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.v()[0]).toBe(300);
  });

  it('keeps the sibling bound reactive after a move', () => {
    const { fixture, host, start, end } = setup();
    press(start, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([21, 80]);
    expect(end.getAttribute('aria-valuemin')).toBe('21');
  });

  it('orders a reversed tuple for thumbs, bounds and fill, and commits it on the first write', () => {
    const { fixture, host, start, end } = setup();
    const rangeEl = fixture.debugElement.query(By.directive(CngxRangeSliderTrack))
      .nativeElement as HTMLElement;
    host.v.set([80, 20]);
    fixture.detectChanges();
    expect(start.getAttribute('aria-valuenow')).toBe('20');
    expect(end.getAttribute('aria-valuenow')).toBe('80');
    expect(start.getAttribute('aria-valuemax')).toBe('80');
    expect(rangeEl.style.getPropertyValue('--cngx-slider-start-fraction')).toBe('0.2');
    expect(rangeEl.style.getPropertyValue('--cngx-slider-end-fraction')).toBe('0.8');

    const writes: [number, number][] = [];
    const sub = fixture.debugElement
      .query(By.directive(CngxRangeSliderTrack))
      .injector.get(CngxRangeSliderTrack)
      .value.subscribe((v) => writes.push(v));
    press(start, 'ArrowRight');
    fixture.detectChanges();
    sub.unsubscribe();
    expect(host.v()).toEqual([21, 80]);
    expect(writes).toEqual([[21, 80]]);
  });

  it('clamps an out-of-range tuple to the track for both thumbs', () => {
    const { fixture, host, start, end } = setup();
    host.v.set([-10, 150]);
    fixture.detectChanges();
    expect(start.getAttribute('aria-valuenow')).toBe('0');
    expect(end.getAttribute('aria-valuenow')).toBe('100');
    expect(start.getAttribute('aria-valuemax')).toBe('100');
    expect(end.getAttribute('aria-valuemin')).toBe('0');
  });

  it('reads a null value as [min, max] without throwing', () => {
    const { fixture, host, start, end } = setup();
    host.v.set(null as unknown as [number, number]);
    fixture.detectChanges();
    expect(start.getAttribute('aria-valuenow')).toBe('0');
    expect(end.getAttribute('aria-valuenow')).toBe('100');
    press(start, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([1, 100]);
  });

  it('keeps currentValue reference-stable while the resolved tuple is unchanged', () => {
    const { fixture, host } = setup();
    const track = fixture.debugElement
      .query(By.directive(CngxRangeSliderTrack))
      .injector.get(CngxRangeSliderTrack);
    const before = track.currentValue();
    host.v.set([20, 80]);
    fixture.detectChanges();
    expect(track.currentValue()).toBe(before);
  });

  it('raises the start thumb when both thumbs meet in the upper half', () => {
    const { fixture, host, start, end } = setup();
    host.v.set([100, 100]);
    fixture.detectChanges();
    expect(start.style.getPropertyValue('z-index')).toBe('var(--cngx-slider-raised-z, 1)');
    expect(end.style.zIndex).toBe('');

    host.v.set([0, 0]);
    fixture.detectChanges();
    expect(start.style.zIndex).toBe('');
    expect(end.style.zIndex).toBe('');

    host.v.set([60, 70]);
    fixture.detectChanges();
    expect(start.style.zIndex).toBe('');
  });

  it.each(['altKey', 'ctrlKey', 'metaKey'] as const)(
    'leaves %s + ArrowRight on a thumb to the page',
    (modifier) => {
      const { fixture, host, start } = setup();
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        cancelable: true,
        [modifier]: true,
      });
      start.dispatchEvent(event);
      fixture.detectChanges();
      expect(host.v()).toEqual([20, 80]);
      expect(event.defaultPrevented).toBe(false);
    },
  );

  it('ignores a thumb keydown an upstream handler already prevented', () => {
    const { fixture, host, end } = setup();
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
    event.preventDefault();
    end.dispatchEvent(event);
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 80]);
  });

  describe('disabled-reason describedby (Toggle/Radio convergence)', () => {
    @Component({
      template: `<div
        cngxRangeSliderTrack
        [(value)]="v"
        [disabled]="off()"
        [disabledReason]="reason()"
      >
        <span cngxSliderThumb="start"></span>
        <span cngxSliderThumb="end"></span>
      </div>`,
      imports: [CngxRangeSliderTrack, CngxSliderThumb],
    })
    class ReasonHost {
      v = signal<[number, number]>([20, 80]);
      off = signal(false);
      reason = signal('');
    }

    it('takes both thumbs out of the tab order while disabled', () => {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.detectChanges();
      const thumbs = fixture.debugElement
        .queryAll(By.directive(CngxSliderThumb))
        .map((de) => de.nativeElement as HTMLElement);
      thumbs.forEach((thumb) => expect(thumb.getAttribute('tabindex')).toBe('0'));

      fixture.componentInstance.off.set(true);
      fixture.detectChanges();
      thumbs.forEach((thumb) => expect(thumb.getAttribute('tabindex')).toBe('-1'));
    });

    it('gates the group reason id and the sr-only span on disabled AND a reason', () => {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxRangeSliderTrack))
        .nativeElement as HTMLElement;
      const span = el.querySelector('[id^="cngx-range-slider-desc"]');
      expect(span).not.toBeNull();
      expect(el.getAttribute('aria-describedby')).toBeNull();

      fixture.componentInstance.reason.set('Locked by the active preset');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(span?.getAttribute('aria-hidden')).toBe('true');

      fixture.componentInstance.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBe(span?.id);
      expect(span?.getAttribute('aria-hidden')).toBeNull();
      expect(span?.textContent).toContain('Locked by the active preset');
    });
  });
});

@Component({
  template: `<span cngxSliderThumb="start"></span>`,
  imports: [CngxSliderThumb],
})
class OrphanThumbHost {}

describe('CngxSliderThumb placement (CNGX1062)', () => {
  it('throws CNGX1062 outside a range track', () => {
    expect(() => TestBed.createComponent(OrphanThumbHost).detectChanges()).toThrow(
      expect.objectContaining({
        name: 'CngxRuntimeError',
        code: 'CNGX1062',
        message: expect.stringMatching(
          /^CNGX1062: \[cngxSliderThumb\] must be placed inside an element with \[cngxRangeSliderTrack\], such as <cngx-range-slider>\./,
        ),
      }),
    );
  });
});

describe('CngxRangeSliderTrack keyboard under dir=rtl', () => {
  function setupRtl() {
    TestBed.configureTestingModule({ providers: [provideDirection('rtl')] });
    return setup();
  }

  it('ArrowLeft increases and ArrowRight decreases each thumb (inline axis flips)', () => {
    const { fixture, host, start, end } = setupRtl();
    press(start, 'ArrowLeft');
    fixture.detectChanges();
    expect(host.v()).toEqual([21, 80]);
    expect(start.getAttribute('aria-valuenow')).toBe('21');

    press(start, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 80]);

    press(end, 'ArrowLeft');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 81]);

    press(end, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 80]);
  });

  it('ArrowUp increases and ArrowDown decreases regardless of direction (block axis fixed)', () => {
    const { fixture, host, start } = setupRtl();
    press(start, 'ArrowUp');
    fixture.detectChanges();
    expect(host.v()).toEqual([21, 80]);

    press(start, 'ArrowDown');
    fixture.detectChanges();
    expect(host.v()).toEqual([20, 80]);
  });
});

describe('CngxRangeSliderTrack pointer under rtl', () => {
  it('measures a thumb drag from the right edge of a dir="rtl" track', () => {
    const { fixture, host, start } = setup();
    const rangeEl = fixture.debugElement.query(By.directive(CngxRangeSliderTrack))
      .nativeElement as HTMLElement;
    rangeEl.setAttribute('dir', 'rtl');
    rangeEl.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10 }) as DOMRect;
    start.setPointerCapture = () => undefined;
    start.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 140, clientY: 5, pointerId: 1, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()[0]).toBe(30);
  });
});

describe('CngxRangeSliderTrack inverted bounds (CNGX1086)', () => {
  @Component({
    template: `<div cngxRangeSliderTrack [(value)]="v" [min]="min()" [max]="max()">
      <span cngxSliderThumb="start"></span>
      <span cngxSliderThumb="end"></span>
    </div>`,
    imports: [CngxRangeSliderTrack, CngxSliderThumb],
  })
  class BoundsHost {
    v = signal<[number, number]>([2, 8]);
    min = signal(0);
    max = signal(10);
  }

  async function warningsFor(min: number, max: number): Promise<unknown[][]> {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(BoundsHost);
    fixture.componentInstance.min.set(min);
    fixture.componentInstance.max.set(max);
    fixture.detectChanges();
    await fixture.whenStable();
    const warnings = warnSpy.mock.calls.filter((call) => /^CNGX1086:/.test(String(call[0])));
    warnSpy.mockRestore();
    return warnings;
  }

  it('warns once per range when min exceeds max', async () => {
    const warnings = await warningsFor(10, 0);
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toMatch(/^CNGX1086: \[cngxRangeSliderTrack\]/);
  });

  it('stays silent for an ordered range', async () => {
    expect((await warningsFor(0, 10)).length).toBe(0);
  });
});
