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

/**
 * Mini horizontal bar - a single-value bounded indicator. Renders
 * pure DOM (no SVG), positioned with CSS only. Host carries
 * `role="meter"` per the WAI-ARIA pattern for single-value bounded
 * indicators; `aria-valuenow` / `aria-valuemin` / `aria-valuemax`
 * tell AT the exact reading without a separate Summary.
 *
 * `label` renders a visible caption above the track and doubles as the
 * host's accessible name: with `label` bound and `[aria-label]` unbound
 * the meter names itself from the caption, so it is no longer an unnamed
 * `role="meter"`. A bound `[aria-label]` always wins and overrides the
 * visible caption.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/chart/presets/mini-bar.component.ts
 * @since 0.3.0
 * @relatedTo CngxMiniArea, CngxSparkline, CngxDonut, CngxBullet
 *
 * <example-url>/#/common/chart/mini-bar/async-state-machine</example-url>
 * <example-url>/#/common/chart/mini-bar/basic-readings</example-url>
 * @axis level atom
 */
@Component({
  selector: 'cngx-mini-bar',
  exportAs: 'cngxMiniBar',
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
    class: 'cngx-mini-bar',
  },
  template: `
    @switch (activeView()) {
      @case ('skeleton') {
        <span class="cngx-preset-skeleton" aria-hidden="true"></span>
      }
      @case ('empty') {
        <span class="cngx-preset-fallback">{{ i18n().empty() }}</span>
      }
      @case ('error') {
        <span class="cngx-preset-fallback cngx-preset-fallback--error">{{ i18n().error() }}</span>
      }
      @case ('none') {}
      @default {
        @if (label(); as l) {
          <span class="cngx-mini-bar__label">{{ l }}</span>
        }
        <div class="cngx-mini-bar__track">
          <div class="cngx-mini-bar__fill" [style.width.%]="percent()"></div>
        </div>
      }
    }
  `,
  styleUrls: ['../chart-tokens.css'],
  styles: [
    `
      cngx-mini-bar {
        display: inline-block;
        width: var(--cngx-mini-bar-width, 80px);
        /**
         * Colour of the mini bar fill. Derived from --cngx-bar-color.
         * @type <color>
         * @group Surface
         */
        --cngx-mini-bar-color: var(--cngx-bar-color, var(--cngx-chart-primary, currentColor));
      }
      cngx-mini-bar .cngx-mini-bar__label {
        display: block;
        font-size: var(--cngx-mini-bar-label-font-size, 0.75rem);
        color: var(--cngx-mini-bar-label-color, inherit);
        unicode-bidi: var(--cngx-chart-numeric-bidi, isolate);
      }
      cngx-mini-bar .cngx-mini-bar__track {
        position: relative;
        height: var(--cngx-mini-bar-height, 6px);
        background: var(--cngx-mini-bar-track, var(--cngx-chart-grid-color, rgb(0 0 0 / 0.08)));
        border-radius: var(--cngx-mini-bar-radius, 3px);
        overflow: hidden;
      }
      cngx-mini-bar .cngx-mini-bar__fill {
        height: 100%;
        background: var(--cngx-mini-bar-color);
        border-radius: inherit;
        transition: width var(--cngx-mini-bar-transition, 240ms) ease-out;
      }
      cngx-mini-bar .cngx-preset-skeleton {
        display: block;
        height: var(--cngx-mini-bar-height, 6px);
        background: var(--cngx-skeleton-bg, var(--cngx-chart-grid-color, rgb(0 0 0 / 0.08)));
        border-radius: var(--cngx-mini-bar-radius, 3px);
      }
      cngx-mini-bar .cngx-preset-fallback {
        display: inline-block;
        font-size: var(--cngx-preset-fallback-font-size, 0.75rem);
        opacity: var(--cngx-preset-fallback-opacity, 0.7);
      }
      cngx-mini-bar .cngx-preset-fallback--error {
        color: var(--cngx-chart-danger, currentColor);
      }
    `,
  ],
})
export class CngxMiniBar {
  /**
   * Required current reading. The fill width is its position between `[min]` and `[max]`, clamped to
   * 0-100%, and the value is exposed as `aria-valuenow`.
   */
  readonly value = input.required<number>();
  /**
   * Upper end of the track, exposed as `aria-valuemax`. Default `100`; a value not above `[min]`
   * draws an empty fill.
   */
  readonly max = input<number>(100);
  /**
   * Lower end of the track, exposed as `aria-valuemin`. Default `0`.
   */
  readonly min = input<number>(0);
  /**
   * Visible caption above the track, which also names the host (`aria-label`) when `[aria-label]` is
   * unbound. Unset shows no caption.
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
    this.showsMeterValue() ? this.min() : null,
  );
  protected readonly ariaValueMax = computed<number | null>(() =>
    this.showsMeterValue() ? this.max() : null,
  );

  constructor() {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      warnIfUnnamedPreset(
        'cngx-mini-bar',
        'Bind [label] or [aria-label].',
        () => !!(this.ariaLabel() ?? this.label()),
      );
    }
  }

  protected readonly percent = computed(
    () => clampedRatio(this.value(), this.min(), this.max()) * 100,
  );
}
