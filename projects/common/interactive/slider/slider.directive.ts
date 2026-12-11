import {
  afterNextRender,
  computed,
  Directive,
  ElementRef,
  inject,
  input,
  model,
} from '@angular/core';
import { injectDirection } from '@cngx/core';
import { injectLocale } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { createSliderCore, formatSliderValue, warnInvertedSliderBounds } from './slider-core';
import { createSliderDisabledReason } from './slider-disabled-reason';
import { injectSliderFieldHost } from './slider-field-host';
import { createSliderInteraction, pointerFraction } from './slider-interaction';

/**
 * Headless single-thumb slider brain. Put `cngxSliderTrack` on your own track
 * element and the directive turns it into an APG-conformant `role="slider"`:
 * full keyboard (Arrow / Page / Home / End), pointer-drag with capture, and the
 * whole ARIA value surface (`aria-valuemin/max/now/valuetext/orientation`)
 * computed from `value`/`min`/`max`/`step`. The value is a `model<number>()`,
 * so Angular Signal Forms binds it two-way via `[formField]` with no forms import.
 *
 * Most consumers want the finished {@link CngxSlider} component (`<cngx-slider>`)
 * which renders the track / fill / thumb for you and uses this directive as its
 * brain. Reach for `cngxSliderTrack` only when you want to own the skin markup.
 *
 * Positioning is left to the skin: the directive publishes the thumb position
 * as the inherited custom property `--cngx-slider-fraction` (0..1), which the
 * track / fill / thumb read. The default look ships as Track-B CSS in
 * `@cngx/themes/cngx.css`.
 *
 * ```html
 * <label id="vol-label">Volume</label>
 * <div cngxSliderTrack aria-labelledby="vol-label" [(value)]="volume" [min]="0" [max]="11">
 *   <span class="cngx-slider__track"><span class="cngx-slider__fill"></span></span>
 *   <span class="cngx-slider__thumb"></span>
 * </div>
 * ```
 *
 * Reach for {@link CngxRangeSliderTrack} when you need two thumbs (a min/max range).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider.directive.ts
 * @since 0.3.0
 * @relatedTo CngxSlider, CngxRangeSliderTrack, CngxSliderThumb, createSliderCore
 * <example-url>/#/common/interactive/slider/headless-custom-skin</example-url>
 * @axis level atom
 */
@Directive({
  selector: '[cngxSliderTrack]',
  exportAs: 'cngxSliderTrack',
  standalone: true,
  providers: [{ provide: CNGX_CONTROL_VALUE, useExisting: CngxSliderTrack }],
  host: {
    role: 'slider',
    '[attr.aria-valuemin]': 'min()',
    '[attr.aria-valuemax]': 'max()',
    '[attr.aria-valuenow]': 'core.clampedValue()',
    '[attr.aria-valuetext]': 'core.ariaValueText()',
    '[attr.aria-orientation]': 'orientation()',
    '[attr.aria-disabled]': 'isDisabled() || null',
    '[attr.aria-readonly]': 'isReadonly() || null',
    '[attr.aria-describedby]': 'reason.resolvedDescribedBy()',
    '[attr.tabindex]': 'hostTabindex()',
    '[style.touch-action]': "'none'",
    '[style.--cngx-slider-fraction]': 'core.fraction()',
    '(keydown)': 'interaction.handleKeydown($event)',
    '(pointerdown)': 'interaction.handlePointerDown($event)',
    '(pointermove)': 'interaction.handlePointerMove($event)',
    '(pointerup)': 'interaction.handlePointerUp($event)',
    '(pointercancel)': 'interaction.handlePointerUp($event)',
  },
})
export class CngxSliderTrack implements CngxControlValue<number> {
  /** Two-way value. The only state the keyboard / pointer handlers write. */
  readonly value = model<number>(0);
  /** Track lower bound (`aria-valuemin`). */
  readonly min = input<number>(0);
  /** Track upper bound (`aria-valuemax`). */
  readonly max = input<number>(100);
  /** Step granularity. `<= 0` makes the slider continuous. */
  readonly step = input<number>(1);
  /**
   * Page-key jump size (absolute, not a step multiple). Defaults to the
   * larger of one step and a tenth of the range.
   */
  readonly largeStep = input<number | undefined>(undefined);
  /**
   * Whether the slider is disabled (blocks keyboard and pointer, `tabindex=-1`).
   * A field that bridges the track never writes it; {@link isDisabled} ORs
   * the field's disabled state in.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Consumer-supplied "why" for the disabled state (no library default per
   * the EN-defaults rule). Announced via an sr-only span the directive
   * appends to the host; both the span's visibility and the host's
   * `aria-describedby` reference are gated on `disabled() &&
   * disabledReason()` (Toggle/Radio convergence).
   */
  readonly disabledReason = input<string>('');
  /**
   * Optional consumer-supplied id of an external description element.
   * Consumers bind via `[cngxDescribedBy]="someId"` - same surface as
   * `CngxChipInteraction`. Listed after the field ids and the active
   * disabled reason.
   */
  readonly describedBy = input<string | null>(null, {
    alias: 'cngxDescribedBy',
  });
  /** Track axis. Drives `aria-orientation` and the pointer-to-fraction math. */
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  /** Optional `aria-valuetext` formatter (currency, dates, named stops). */
  readonly valueText = input<((value: number) => string) | undefined>(undefined);

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private readonly locale = injectLocale();
  private readonly field = injectSliderFieldHost();

  /**
   * Effective disabled state: the `disabled` input OR a disabled field that
   * bridges this track. Gates keyboard, pointer, `tabindex` and
   * `aria-disabled`; the input itself is never overwritten by the field.
   */
  readonly isDisabled = computed(() => this.disabled() || this.field.disabled());
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `isDisabled` walks its producer list.
  protected readonly hostTabindex = computed<number>(() => (this.isDisabled() ? -1 : 0));

  /**
   * Whether a readonly field bridges this track. Blocks keyboard and pointer
   * and sets `aria-readonly`; the track stays focusable (`tabindex=0`).
   */
  readonly isReadonly = computed(() => this.field.readonly());

  /** Disabled-"why" span + gated `aria-describedby` resolution. */
  protected readonly reason = createSliderDisabledReason({
    idPrefix: 'cngx-slider-desc',
    disabled: () => this.isDisabled(),
    reason: () => this.disabledReason(),
    describedBy: () => this.describedBy(),
    fieldDescribedBy: () => this.field.describedBy(),
  });

  /** Shared value/step/aria derivation. */
  protected readonly core = createSliderCore({
    value: this.value,
    min: this.min,
    max: this.max,
    step: this.step,
    valueText: (v) => {
      const format = this.valueText();
      return format ? format(v) : formatSliderValue(v, this.locale());
    },
  });

  /** Thumb position along the track in `[0, 1]`. For a skin to read. */
  readonly fraction = this.core.fraction;
  /** Snapped + clamped value (`aria-valuenow`). For a skin to read. */
  readonly currentValue = this.core.clampedValue;
  /** Formatted display string (`aria-valuetext`). For a visible value label. */
  readonly displayValue = this.core.ariaValueText;

  private readonly pageStep = computed(() => {
    const explicit = this.largeStep();
    if (explicit && explicit > 0) {
      return explicit;
    }
    const grid = this.step() > 0 ? this.step() : 1;
    return Math.max(grid, (this.max() - this.min()) / 10);
  });

  /** Shared keyboard + pointer-drag handlers (same factory the range thumb uses). */
  protected readonly interaction = createSliderInteraction({
    core: this.core,
    el: this.el,
    disabled: () => this.isDisabled(),
    readonly: () => this.isReadonly(),
    pageStep: () => this.pageStep(),
    fractionFromPointer: (x, y) => pointerFraction(this.el, this.orientation(), x, y),
    direction: injectDirection(),
  });

  constructor() {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      // Inputs are bound by the first render.
      afterNextRender(() =>
        warnInvertedSliderBounds('cngxSliderTrack', this.min(), this.max(), this.el),
      );
    }
  }
}
