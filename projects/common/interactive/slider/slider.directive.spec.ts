import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import { provideDirection } from '@cngx/core';

import { CngxSliderTrack } from './slider.directive';

@Component({
  template: `<div
    cngxSliderTrack
    [(value)]="v"
    [min]="min()"
    [max]="max()"
    [step]="step()"
    [disabled]="off()"
    [valueText]="fmt()"
  ></div>`,
  imports: [CngxSliderTrack],
})
class Host {
  v = signal(50);
  min = signal(0);
  max = signal(100);
  step = signal(1);
  off = signal(false);
  fmt = signal<((value: number) => string) | undefined>(undefined);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const de = fixture.debugElement.query(By.directive(CngxSliderTrack));
  return { fixture, host: fixture.componentInstance, el: de.nativeElement as HTMLElement };
}

function press(el: HTMLElement, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, cancelable: true });
  el.dispatchEvent(event);
  return event;
}

describe('CngxSliderTrack', () => {
  it('exposes role=slider and reflects min/max/now in the value ARIA surface', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('slider');
    expect(el.getAttribute('aria-valuemin')).toBe('0');
    expect(el.getAttribute('aria-valuemax')).toBe('100');
    expect(el.getAttribute('aria-valuenow')).toBe('50');
    expect(el.getAttribute('tabindex')).toBe('0');
  });

  it('Arrow keys move by one step and update aria-valuenow', () => {
    const { fixture, host, el } = setup();
    const right = press(el, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toBe(51);
    expect(el.getAttribute('aria-valuenow')).toBe('51');
    expect(right.defaultPrevented).toBe(true);

    press(el, 'ArrowDown');
    fixture.detectChanges();
    expect(host.v()).toBe(50);
  });

  it('Home/End jump to min/max', () => {
    const { fixture, host, el } = setup();
    press(el, 'Home');
    fixture.detectChanges();
    expect(host.v()).toBe(0);
    press(el, 'End');
    fixture.detectChanges();
    expect(host.v()).toBe(100);
  });

  it('PageUp/PageDown jump by the default large step (a tenth of the range)', () => {
    const { fixture, host, el } = setup();
    press(el, 'PageUp');
    fixture.detectChanges();
    expect(host.v()).toBe(60);
    press(el, 'PageDown');
    fixture.detectChanges();
    expect(host.v()).toBe(50);
  });

  it('clamps to min and max and never overshoots', () => {
    const { fixture, host, el } = setup();
    host.v.set(99);
    fixture.detectChanges();
    press(el, 'PageUp');
    fixture.detectChanges();
    expect(host.v()).toBe(100);
    press(el, 'ArrowUp');
    fixture.detectChanges();
    expect(host.v()).toBe(100);
  });

  it('stores and announces the last on-grid value below an off-grid max', () => {
    const { fixture, host, el } = setup();
    host.max.set(10);
    host.step.set(3);
    host.v.set(9);
    fixture.detectChanges();
    press(el, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toBe(9);
    expect(el.getAttribute('aria-valuenow')).toBe('9');
    press(el, 'End');
    fixture.detectChanges();
    expect(host.v()).toBe(9);
  });

  it('renders a NaN value as the lower bound and recovers on ArrowRight', () => {
    const { fixture, host, el } = setup();
    host.v.set(NaN);
    fixture.detectChanges();
    expect(el.getAttribute('aria-valuenow')).toBe('0');
    expect(el.style.getPropertyValue('--cngx-slider-fraction')).toBe('0');
    press(el, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toBe(1);
    expect(el.getAttribute('aria-valuenow')).toBe('1');
  });

  it('aria-valuetext reflects the formatter reactively', () => {
    const { fixture, host, el } = setup();
    expect(el.getAttribute('aria-valuetext')).toBe('50');
    host.fmt.set((value) => `${value}%`);
    fixture.detectChanges();
    expect(el.getAttribute('aria-valuetext')).toBe('50%');
  });

  it('blocks keyboard and reflects aria-disabled + tabindex=-1 when disabled', () => {
    const { fixture, host, el } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(el.getAttribute('aria-disabled')).toBe('true');
    expect(el.getAttribute('tabindex')).toBe('-1');
    const event = press(el, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toBe(50);
    expect(event.defaultPrevented).toBe(false);
  });

  it.each(['altKey', 'ctrlKey', 'metaKey'] as const)(
    'leaves %s + ArrowRight to the page',
    (modifier) => {
      const { fixture, host, el } = setup();
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        cancelable: true,
        [modifier]: true,
      });
      el.dispatchEvent(event);
      fixture.detectChanges();
      expect(host.v()).toBe(50);
      expect(event.defaultPrevented).toBe(false);
    },
  );

  it('ignores a keydown an upstream handler already prevented', () => {
    const { fixture, host, el } = setup();
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
    event.preventDefault();
    el.dispatchEvent(event);
    fixture.detectChanges();
    expect(host.v()).toBe(50);
  });

  it('snaps pointer drags to the step grid using the track geometry', () => {
    const { fixture, host, el } = setup();
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10 }) as DOMRect;
    el.setPointerCapture = () => undefined;
    el.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 150, clientY: 5, pointerId: 1, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()).toBe(75);
  });

  describe('disabled-reason describedby (Toggle/Radio convergence)', () => {
    @Component({
      template: `<div
        cngxSliderTrack
        [(value)]="v"
        [disabled]="off()"
        [disabledReason]="reason()"
        [cngxDescribedBy]="customId()"
      ></div>`,
      imports: [CngxSliderTrack],
    })
    class ReasonHost {
      v = signal(50);
      off = signal(false);
      reason = signal('');
      customId = signal<string | null>(null);
    }

    function setupReason() {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxSliderTrack))
        .nativeElement as HTMLElement;
      return { fixture, host: fixture.componentInstance, el };
    }

    it('gates the reason id and the sr-only span on disabled AND a reason', () => {
      const { fixture, host, el } = setupReason();
      const span = el.querySelector('[id^="cngx-slider-desc"]');
      expect(span).not.toBeNull();
      expect(el.getAttribute('aria-describedby')).toBeNull();

      host.reason.set('Locked while playback is active');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(span?.getAttribute('aria-hidden')).toBe('true');

      host.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBe(span?.id);
      expect(span?.getAttribute('aria-hidden')).toBeNull();
      expect(span?.textContent).toContain('Locked while playback is active');

      host.off.set(false);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(span?.getAttribute('aria-hidden')).toBe('true');
    });

    it('falls back to the consumer cngxDescribedBy id while the reason does not apply', () => {
      const { fixture, host, el } = setupReason();
      host.customId.set('vol-help');
      host.reason.set('Locked');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBe('vol-help');

      host.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toMatch(/^cngx-slider-desc/);
    });
  });
});

describe('CngxSliderTrack under dir=rtl', () => {
  function setupRtl() {
    TestBed.configureTestingModule({ providers: [provideDirection('rtl')] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(CngxSliderTrack));
    return { fixture, host: fixture.componentInstance, el: de.nativeElement as HTMLElement };
  }

  it('ArrowLeft increases and ArrowRight decreases the value (inline axis flips)', () => {
    const { fixture, host, el } = setupRtl();
    press(el, 'ArrowLeft');
    fixture.detectChanges();
    expect(host.v()).toBe(51);
    expect(el.getAttribute('aria-valuenow')).toBe('51');

    press(el, 'ArrowRight');
    fixture.detectChanges();
    expect(host.v()).toBe(50);
  });

  it('ArrowUp increases and ArrowDown decreases regardless of direction (block axis fixed)', () => {
    const { fixture, host, el } = setupRtl();
    press(el, 'ArrowUp');
    fixture.detectChanges();
    expect(host.v()).toBe(51);

    press(el, 'ArrowDown');
    fixture.detectChanges();
    expect(host.v()).toBe(50);
  });
});

describe('CngxSliderTrack pointer under rtl', () => {
  function pointerDownAt(el: HTMLElement, clientX: number): void {
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10 }) as DOMRect;
    el.setPointerCapture = () => undefined;
    el.dispatchEvent(
      new PointerEvent('pointerdown', { clientX, clientY: 5, pointerId: 1, cancelable: true }),
    );
  }

  it('measures the fraction from the right edge on a dir="rtl" element', () => {
    const { fixture, host, el } = setup();
    el.setAttribute('dir', 'rtl');
    pointerDownAt(el, 150);
    fixture.detectChanges();
    expect(host.v()).toBe(25);
    expect(el.getAttribute('aria-valuenow')).toBe('25');
  });

  it('follows the painted direction, not provideDirection, when no dir attribute is set', () => {
    TestBed.configureTestingModule({ providers: [provideDirection('rtl')] });
    const { fixture, host, el } = setup();
    pointerDownAt(el, 150);
    fixture.detectChanges();
    expect(host.v()).toBe(75);
  });
});

describe('CngxSliderTrack inverted bounds (CNGX1086)', () => {
  async function warningsFor(min: number, max: number): Promise<unknown[][]> {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.min.set(min);
    fixture.componentInstance.max.set(max);
    fixture.detectChanges();
    await fixture.whenStable();
    const warnings = warnSpy.mock.calls.filter((call) => /^CNGX1086:/.test(String(call[0])));
    warnSpy.mockRestore();
    return warnings;
  }

  it('warns once when min exceeds max', async () => {
    const warnings = await warningsFor(10, 0);
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toMatch(/^CNGX1086: \[cngxSliderTrack\]/);
  });

  it('stays silent for an ordered range', async () => {
    expect((await warningsFor(0, 10)).length).toBe(0);
  });
});
