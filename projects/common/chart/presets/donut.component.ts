import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import type { CngxAsyncState } from '@cngx/core/utils';
import { clampedRatio } from '../chart/preset-math';
import { injectPresetState, warnIfUnnamedPreset } from './preset-state';

/** @internal */
const TWO_PI = Math.PI * 2;

/**
 * Circular donut gauge - a single-value bounded indicator. Renders a
 * background ring + a foreground arc whose length is proportional to
 * `value / max`. Host carries `role="meter"`; the optional `[label]`
 * input renders a visible label inside the ring's centre and doubles
 * as the host's accessible name when `[aria-label]` is unbound - the
 * same fallback `CngxMiniBar` uses. A bound `[aria-label]` always
 * wins.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/chart/presets/donut.component.ts
 * @since 0.3.0
 * @relatedTo CngxBullet, CngxMiniBar, CngxDeviationBar
 *
 * <example-url>/#/common/chart/donut/async-state-machine</example-url>
 * <example-url>/#/common/chart/donut/score-gauges</example-url>
 * @axis level atom
 */
@Component({
  selector: 'cngx-donut',
  exportAs: 'cngxDonut',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    role: 'meter',
    '[attr.aria-valuenow]': 'ariaValueNow()',
    '[attr.aria-valuemin]': 'ariaValueMin()',
    '[attr.aria-valuemax]': 'ariaValueMax()',
    '[attr.aria-label]': 'ariaLabel() ?? label()',
    '[attr.aria-busy]': 'busy() ? "true" : null',
    class: 'cngx-donut',
  },
  template: `
    @switch (activeView()) {
      @case ('skeleton') {
        <span
          class="cngx-preset-skeleton cngx-donut__skeleton"
          [style.width.px]="size()"
          [style.height.px]="size()"
          aria-hidden="true"
        ></span>
      }
      @case ('empty') {
        <span class="cngx-preset-fallback">{{ i18n().empty() }}</span>
      }
      @case ('error') {
        <span class="cngx-preset-fallback cngx-preset-fallback--error">{{ i18n().error() }}</span>
      }
      @case ('none') {}
      @default {
        <svg
          [attr.viewBox]="'0 0 ' + size() + ' ' + size()"
          [attr.width]="size()"
          [attr.height]="size()"
          aria-hidden="true"
        >
          <svg:circle
            class="cngx-donut__track"
            [attr.cx]="center()"
            [attr.cy]="center()"
            [attr.r]="radius()"
            [attr.stroke-width]="thickness()"
            fill="none"
          />
          <svg:circle
            class="cngx-donut__fill"
            [attr.cx]="center()"
            [attr.cy]="center()"
            [attr.r]="radius()"
            [attr.stroke-width]="thickness()"
            [attr.stroke-dasharray]="dasharray()"
            [attr.stroke-dashoffset]="dashoffset()"
            [attr.transform]="'rotate(-90 ' + center() + ' ' + center() + ')'"
            fill="none"
            stroke-linecap="round"
          />
        </svg>
        @if (label(); as l) {
          <span class="cngx-donut__label">{{ l }}</span>
        }
      }
    }
  `,
  styleUrls: ['../chart-tokens.css'],
  styles: [
    `
      cngx-donut {
        display: inline-block;
        position: relative;
        line-height: 0;
        /**
         * Stroke colour of the donut value arc.
         * @type <color>
         * @group Surface
         */
        --cngx-donut-color: var(--cngx-chart-primary, currentColor);
      }
      cngx-donut .cngx-donut__track {
        stroke: var(--cngx-donut-track, var(--cngx-chart-grid-color, rgb(0 0 0 / 0.08)));
      }
      cngx-donut .cngx-donut__fill {
        stroke: var(--cngx-donut-color);
        transition: stroke-dashoffset var(--cngx-donut-transition, 320ms) ease-out;
      }
      cngx-donut .cngx-donut__label {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: var(--cngx-donut-label-font-size, 0.875rem);
        line-height: 1;
        color: var(--cngx-chart-text-color, currentColor);
        unicode-bidi: var(--cngx-chart-numeric-bidi, isolate);
      }
      cngx-donut .cngx-preset-skeleton {
        display: inline-block;
        background: var(--cngx-skeleton-bg, var(--cngx-chart-grid-color, rgb(0 0 0 / 0.08)));
        border-radius: 50%;
      }
      cngx-donut .cngx-preset-fallback {
        display: inline-block;
        font-size: var(--cngx-preset-fallback-font-size, 0.75rem);
        opacity: var(--cngx-preset-fallback-opacity, 0.7);
      }
      cngx-donut .cngx-preset-fallback--error {
        color: var(--cngx-chart-danger, currentColor);
      }
    `,
  ],
})
export class CngxDonut {
  /**
   * Required current reading. The foreground arc covers `value / max` of the ring, clamped to
   * 0-100%, running clockwise from 12 o'clock, and the value is exposed as `aria-valuenow`.
   */
  readonly value = input.required<number>();
  /**
   * Value at which the ring is full, exposed as `aria-valuemax` (the minimum is fixed at 0). Default
   * `100`; 0 or less draws an empty ring.
   */
  readonly max = input<number>(100);
  /**
   * Outer diameter of the ring in px; sets the SVG width, height and viewBox and the size of the
   * loading skeleton. Default `48`.
   */
  readonly size = input<number>(48);
  /**
   * Stroke width of the ring and the arc in px; the radius is `(size - thickness) / 2`, so the
   * stroke stays inside `[size]`. Default `6`.
   */
  readonly thickness = input<number>(6);
  /**
   * Visible text centred inside the ring, which also names the host (`aria-label`) when
   * `[aria-label]` is unbound. Unset shows no text.
   */
  readonly label = input<string | null>(null);
  /**
   * Optional async state that picks the view: a skeleton with `aria-busy` on the host during the
   * first load, the built-in empty or error text after an empty or failed first load (copy from
   * `CNGX_CHART_I18N`), nothing while idle, the drawing otherwise. Only its status, first-load and
   * empty flags are read; the drawn values come from the preset's own inputs, and an unbound state
   * always draws. `aria-valuenow`, `aria-valuemin` and `aria-valuemax` are set only while the
   * drawing shows.
   */
  readonly state = input<CngxAsyncState<number> | undefined>(undefined);
  /**
   * Accessible name of the meter, bound as `[aria-label]` and set on the host. Unset falls back to
   * `[label]`; with neither the meter is unnamed and logs a dev-mode warning.
   */
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });

  private readonly preset = injectPresetState(() => this.state());
  protected readonly i18n = this.preset.i18n;
  protected readonly activeView = this.preset.activeView;

  /** True while the skeleton branch renders - the host announces busy, the span stays decorative. */
  protected readonly busy = computed(() => this.activeView() === 'skeleton');

  /**
   * Meter value attributes render only in the content view: keeping
   * `aria-valuenow` while the skeleton or error fallback shows would
   * announce a stale reading for a value that is not on screen.
   */
  protected readonly showsMeterValue = computed(() => this.activeView() === 'content');
  // One read of `showsMeterValue` per host block: repeated presets share one
  // consumer, and a non-adjacent re-read walks its producer list.
  protected readonly ariaValueNow = computed<number | null>(() =>
    this.showsMeterValue() ? this.value() : null,
  );
  protected readonly ariaValueMin = computed<number | null>(() =>
    this.showsMeterValue() ? 0 : null,
  );
  protected readonly ariaValueMax = computed<number | null>(() =>
    this.showsMeterValue() ? this.max() : null,
  );

  constructor() {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      warnIfUnnamedPreset(
        'cngx-donut',
        'Bind [label] or [aria-label].',
        () => !!(this.ariaLabel() ?? this.label()),
      );
    }
  }

  protected readonly center = computed(() => this.size() / 2);
  protected readonly radius = computed(() => (this.size() - this.thickness()) / 2);
  protected readonly circumference = computed(() => TWO_PI * this.radius());

  protected readonly dasharray = computed(() => {
    const c = this.circumference();
    return `${c} ${c}`;
  });

  protected readonly dashoffset = computed(() => {
    const c = this.circumference();
    return c * (1 - clampedRatio(this.value(), 0, this.max()));
  });
}
