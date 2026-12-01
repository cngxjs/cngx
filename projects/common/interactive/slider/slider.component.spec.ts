import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideCngxI18n, withDocumentLanguage, withPartialPack } from '@cngx/core/i18n';
import { provideLocale } from '@cngx/core/utils';
import { stripBidiIsolates } from '@cngx/testing';
import { describe, expect, it } from 'vitest';

import { CngxSlider } from './slider.component';
import { CngxRangeSlider } from './range-slider.component';

describe('CngxSlider component', () => {
  @Component({
    template: `<cngx-slider
      aria-label="Vol"
      [(value)]="v"
      [min]="0"
      [max]="100"
      [step]="5"
      [showValue]="show()"
      [valueText]="fmt()"
    />`,
    imports: [CngxSlider],
  })
  class Host {
    v = signal(40);
    show = signal(false);
    fmt = signal<((value: number) => string) | undefined>(undefined);
  }

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxSlider)).nativeElement as HTMLElement;
    return { fixture, host: fixture.componentInstance, el };
  }

  it('renders the skin and exposes role=slider on the host', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('slider');
    expect(el.querySelector('.cngx-slider__track')).toBeTruthy();
    expect(el.querySelector('.cngx-slider__thumb')).toBeTruthy();
    expect(el.getAttribute('aria-valuenow')).toBe('40');
  });

  it('moves on keyboard and two-way-syncs value', () => {
    const { fixture, host, el } = setup();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    fixture.detectChanges();
    expect(host.v()).toBe(45);
    expect(el.getAttribute('aria-valuenow')).toBe('45');
  });

  it('shows the formatted value only when showValue is set', () => {
    const { fixture, host, el } = setup();
    host.fmt.set((value) => `${value}%`);
    fixture.detectChanges();
    expect(el.querySelector('.cngx-slider__value')).toBeNull();
    host.show.set(true);
    fixture.detectChanges();
    expect(el.querySelector('.cngx-slider__value')?.textContent?.trim()).toBe('40%');
  });
});

describe('CngxSlider showTicks + thumbGlyph + vertical', () => {
  @Component({
    template: `
      <ng-template #glyph><span data-test="glyph">x</span></ng-template>
      <cngx-slider
        [(value)]="v"
        [min]="0"
        [max]="100"
        [step]="5"
        [showTicks]="ticks()"
        [showTickLabels]="labels()"
        [showValue]="plainValue()"
        [showValueBubble]="bubble()"
        [orientation]="orient()"
        [valueText]="fmt()"
        [thumbGlyph]="glyph"
      />
    `,
    imports: [CngxSlider],
  })
  class Host {
    v = signal(40);
    ticks = signal(false);
    labels = signal(false);
    plainValue = signal(false);
    bubble = signal(false);
    orient = signal<'horizontal' | 'vertical'>('horizontal');
    fmt = signal<((value: number) => string) | undefined>(undefined);
  }

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxSlider)).nativeElement as HTMLElement;
    return { fixture, host: fixture.componentInstance, el };
  }

  it('projects thumbGlyph into the thumb', () => {
    const { el } = setup();
    expect(el.querySelector('.cngx-slider__thumb [data-test="glyph"]')?.textContent).toBe('x');
  });

  it('sets the tick-interval var + class only when showTicks is on', () => {
    const { fixture, host, el } = setup();
    expect(el.classList.contains('cngx-slider--ticks')).toBe(false);
    host.ticks.set(true);
    fixture.detectChanges();
    expect(el.classList.contains('cngx-slider--ticks')).toBe(true);
    // step 5 over span 100 -> 5% interval.
    expect(el.style.getPropertyValue('--cngx-slider-tick-interval')).toBe('5%');
  });

  it('renders a numeric label per tick only when showTickLabels is on', () => {
    const { fixture, host, el } = setup();
    host.ticks.set(true);
    fixture.detectChanges();
    // Marks without labels: showTicks alone renders no numbers.
    expect(el.querySelectorAll('.cngx-slider__tick-label').length).toBe(0);
    host.labels.set(true);
    fixture.detectChanges();
    const labels = Array.from(el.querySelectorAll('.cngx-slider__tick-label')).map((l) =>
      l.textContent?.trim(),
    );
    // step 5 over 0..100 -> 21 stops, 0 / 5 / ... / 100.
    expect(labels.length).toBe(21);
    expect(labels[0]).toBe('0');
    expect(labels.at(-1)).toBe('100');
  });

  it('formats tick labels through valueText', () => {
    const { fixture, host, el } = setup();
    host.labels.set(true);
    host.fmt.set((value) => `${value}%`);
    fixture.detectChanges();
    const labels = Array.from(el.querySelectorAll('.cngx-slider__tick-label')).map((l) =>
      l.textContent?.trim(),
    );
    expect(labels[0]).toBe('0%');
    expect(labels.at(-1)).toBe('100%');
  });

  it('renders the value bubble only when showValueBubble is set', () => {
    const { fixture, host, el } = setup();
    expect(el.querySelector('.cngx-slider__bubble')).toBeNull();
    host.bubble.set(true);
    fixture.detectChanges();
    expect(el.querySelector('.cngx-slider__bubble')?.textContent?.trim()).toBe('40');
  });

  it('does not stack two pills when showValue + showValueBubble are both set (bubble wins)', () => {
    const { fixture, host, el } = setup();
    host.plainValue.set(true);
    host.bubble.set(true);
    fixture.detectChanges();
    expect(el.querySelector('.cngx-slider__value:not(.cngx-slider__bubble)')).toBeNull();
    expect(el.querySelectorAll('.cngx-slider__bubble').length).toBe(1);
  });

  it('reflects orientation on the host for the vertical skin', () => {
    const { fixture, host, el } = setup();
    expect(el.getAttribute('aria-orientation')).toBe('horizontal');
    host.orient.set('vertical');
    fixture.detectChanges();
    expect(el.getAttribute('aria-orientation')).toBe('vertical');
  });
});

describe('CngxRangeSlider component', () => {
  @Component({
    template: `<cngx-range-slider aria-label="Price" [(value)]="v" [min]="0" [max]="1000" [step]="10" />`,
    imports: [CngxRangeSlider],
  })
  class Host {
    v = signal<[number, number]>([200, 800]);
  }

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxRangeSlider))
      .nativeElement as HTMLElement;
    return { fixture, host: fixture.componentInstance, el };
  }

  it('renders two thumbs and the group role', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('group');
    const thumbs = el.querySelectorAll('[cngxSliderThumb]');
    expect(thumbs.length).toBe(2);
    expect(thumbs[0].getAttribute('aria-valuenow')).toBe('200');
    expect(thumbs[1].getAttribute('aria-valuenow')).toBe('800');
  });

  it('publishes start/end fractions on the host for the fill band', () => {
    const { el } = setup();
    expect(el.style.getPropertyValue('--cngx-slider-start-fraction')).toBe('0.2');
    expect(el.style.getPropertyValue('--cngx-slider-end-fraction')).toBe('0.8');
  });

  it('renders thumbGlyph once in each thumb and drops it from both when cleared', () => {
    @Component({
      template: `
        <ng-template #glyph><span data-test="glyph">x</span></ng-template>
        <cngx-range-slider
          aria-label="Price"
          [(value)]="v"
          [min]="0"
          [max]="1000"
          [thumbGlyph]="withGlyph() ? glyph : null"
        />
      `,
      imports: [CngxRangeSlider],
    })
    class GlyphHost {
      v = signal<[number, number]>([200, 800]);
      withGlyph = signal(true);
    }

    const fixture = TestBed.createComponent(GlyphHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxRangeSlider))
      .nativeElement as HTMLElement;
    const thumbs = Array.from(el.querySelectorAll('[cngxSliderThumb]'));
    expect(thumbs.length).toBe(2);
    for (const thumb of thumbs) {
      const glyphs = thumb.querySelectorAll('[data-test="glyph"]');
      expect(glyphs.length).toBe(1);
      expect(glyphs[0].textContent).toBe('x');
    }

    fixture.componentInstance.withGlyph.set(false);
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-test="glyph"]').length).toBe(0);
  });
});

describe('CngxRangeSlider thumb labels', () => {
  @Component({
    template: `<cngx-range-slider
      aria-label="Price"
      [(value)]="v"
      [startLabel]="startLabel()"
      [endLabel]="endLabel()"
    />`,
    imports: [CngxRangeSlider],
  })
  class LabelHost {
    v = signal<[number, number]>([20, 80]);
    startLabel = signal<string | undefined>('');
    endLabel = signal<string | undefined>('');
  }

  function thumbLabels(fixture: ComponentFixture<LabelHost>): (string | null)[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[cngxSliderThumb]'),
      (thumb) => thumb.getAttribute('aria-label'),
    );
  }

  it('falls back to the i18n copy for an empty label', () => {
    const fixture = TestBed.createComponent(LabelHost);
    fixture.detectChanges();
    expect(thumbLabels(fixture)).toEqual(['Minimum', 'Maximum']);
  });

  it('keeps a non-empty label', () => {
    const fixture = TestBed.createComponent(LabelHost);
    fixture.componentInstance.startLabel.set('From');
    fixture.componentInstance.endLabel.set('To');
    fixture.detectChanges();
    expect(thumbLabels(fixture)).toEqual(['From', 'To']);
  });
});

describe('CngxRangeSlider visible value label', () => {
  @Component({
    template: `<cngx-range-slider
      aria-label="Price"
      [(value)]="v"
      [min]="0"
      [max]="100"
      showValue
    />`,
    imports: [CngxRangeSlider],
  })
  class LabelHost {
    v = signal<[number, number]>([80, 20]);
  }

  function labelText(fixture: ComponentFixture<LabelHost>): string {
    const label = (fixture.nativeElement as HTMLElement).querySelector('.cngx-slider__value');
    return stripBidiIsolates(label?.textContent ?? '').trim();
  }

  it('orders a reversed tuple in the label', () => {
    const fixture = TestBed.createComponent(LabelHost);
    fixture.detectChanges();
    const text = labelText(fixture);
    expect(text.indexOf('20')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('20')).toBeLessThan(text.indexOf('80'));
  });

  it('clamps an out-of-range tuple in the label', () => {
    const fixture = TestBed.createComponent(LabelHost);
    fixture.componentInstance.v.set([-10, 150]);
    fixture.detectChanges();
    const text = labelText(fixture);
    expect(text).toMatch(/^0\D.*100$/);
    expect(text).not.toContain('-10');
    expect(text).not.toContain('150');
  });
});

describe('slider copy in the app locale', () => {
  @Component({
    template: `
      <cngx-slider
        aria-label="Amount"
        [(value)]="v"
        [min]="0"
        [max]="2000"
        [step]="1000"
        showTickLabels
      />
    `,
    imports: [CngxSlider],
  })
  class TickHost {
    v = signal(1000);
  }

  @Component({
    template: `
      <cngx-range-slider
        aria-label="Price"
        [(value)]="v"
        [min]="0"
        [max]="10000"
        [step]="100"
        showValue
      />
    `,
    imports: [CngxRangeSlider],
  })
  class RangeHost {
    v = signal<[number, number]>([1200, 8000]);
  }

  it('formats tick labels with the app locale', () => {
    TestBed.configureTestingModule({ providers: [provideLocale('de')] });
    const fixture = TestBed.createComponent(TickHost);
    fixture.detectChanges();
    const labels = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.cngx-slider__tick-label'),
      (label) => label.textContent?.trim(),
    );
    expect(labels).toEqual(['0', '1.000', '2.000']);
  });

  it('renders the range value as one message with locale numbers', () => {
    TestBed.configureTestingModule({
      providers: [
        provideCngxI18n(
          withPartialPack({ locale: 'de', interactive: { rangeValue: '{start} bis {end}' } }),
          withDocumentLanguage('off'),
        ),
      ],
    });
    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const value = root.querySelector('.cngx-slider__value--range');
    expect(stripBidiIsolates(value?.textContent?.trim())).toBe('1.200 bis 8.000');
  });
});
