import {
  afterNextRender,
  computed,
  Directive,
  ElementRef,
  inject,
  input,
  model,
} from '@angular/core';

import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { resolveSliderValue, warnInvertedSliderBounds } from './slider-core';
import { createSliderDisabledReason } from './slider-disabled-reason';
import { injectSliderFieldHost } from './slider-field-host';
import { pointerFraction } from './slider-interaction';
import {
  CNGX_SLIDER_RANGE,
  type CngxSliderRangeHost,
  type CngxSliderThumbBounds,
  type CngxSliderThumbPosition,
} from './range-slider.token';

const tupleEqual = (a: readonly [number, number], b: readonly [number, number]): boolean =>
  a[0] === b[0] && a[1] === b[1];

/**
 * Headless dual-thumb (range) slider brain. Put `cngxRangeSliderTrack` on your
 * own track container and host two {@link CngxSliderThumb} children
 * (`start` / `end`); the value is a `model<[number, number]>()` tuple this
 * directive owns. It provides {@link CNGX_SLIDER_RANGE} so each thumb reads the
 * shared config, learns its sibling-clamped bounds, and commits its end. The
 * thumbs cannot cross because {@link boundsFor} narrows each thumb's range to
 * the other thumb's current value - clamp math, not an effect (Pillar 1).
 *
 * Most consumers want the finished {@link CngxRangeSlider} component
 * (`<cngx-range-slider>`) which renders the track, fill band, and both thumbs
 * and uses this directive as its brain. Reach for `cngxRangeSliderTrack` only
 * when you want to own the skin markup.
 *
 * ```html
 * <div cngxRangeSliderTrack role="group" aria-label="Price range" [(value)]="price" [min]="0" [max]="1000">
 *   <span class="cngx-slider__track"></span>
 *   <span cngxSliderThumb="start" aria-label="Minimum"></span>
 *   <span cngxSliderThumb="end" aria-label="Maximum"></span>
 * </div>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/range-slider.directive.ts
 * @since 0.3.0
 * @relatedTo CngxRangeSlider, CngxSliderThumb, createSliderCore
 * <example-url>/#/common/interactive/slider/headless-range-custom-skin</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxRangeSliderTrack]',
  exportAs: 'cngxRangeSliderTrack',
  standalone: true,
  providers: [
    { provide: CNGX_SLIDER_RANGE, useExisting: CngxRangeSliderTrack },
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxRangeSliderTrack },
  ],
  host: {
    role: 'group',
    '[attr.aria-disabled]': 'isDisabled() || null',
    '[attr.aria-describedby]': 'reason.resolvedDescribedBy()',
    '[attr.aria-orientation]': 'orientation()',
    '[style.--cngx-slider-start-fraction]': 'startFraction()',
    '[style.--cngx-slider-end-fraction]': 'endFraction()',
  },
})
export class CngxRangeSliderTrack
  implements CngxSliderRangeHost, CngxControlValue<[number, number]>
{
  /** Two-way `[start, end]` tuple - the single source of truth for both thumbs. */
  readonly value = model<[number, number]>([0, 100]);
  /** Track lower bound. */
  readonly min = input<number>(0);
  /** Track upper bound. */
  readonly max = input<number>(100);
  /** Step granularity shared by both thumbs. */
  readonly step = input<number>(1);
  /**
   * Page-key jump size for both thumbs (absolute, not a step multiple).
   * Defaults to the larger of one step and a tenth of the range.
   */
  readonly largeStep = input<number | undefined>(undefined);
  /**
   * Whether the range slider is disabled. A field that bridges the track
   * never writes it; {@link isDisabled} ORs the field's disabled state in.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Consumer-supplied "why" for the disabled state (no library default per
   * the EN-defaults rule). Announced via an sr-only span the directive
   * appends to the group host; both the span's visibility and the host's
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
  /** Track axis shared by both thumbs. */
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  /** Optional `aria-valuetext` formatter shared across both thumbs. */
  readonly valueText = input<((value: number) => string) | undefined>(undefined);

  private readonly field = injectSliderFieldHost();

  /**
   * Effective disabled state: the `disabled` input OR a disabled field that
   * bridges this track. Both thumbs read it.
   */
  readonly isDisabled = computed(() => this.disabled() || this.field.disabled());

  /**
   * Whether a readonly field bridges this track. Both thumbs read it to block
   * keyboard and pointer and to set `aria-readonly` (the `group` host role
   * takes no `aria-readonly`); the thumbs stay focusable.
   */
  readonly isReadonly = computed(() => this.field.readonly());

  /** Disabled-"why" span + gated `aria-describedby` resolution. */
  protected readonly reason = createSliderDisabledReason({
    idPrefix: 'cngx-range-slider-desc',
    disabled: () => this.isDisabled(),
    reason: () => this.disabledReason(),
    describedBy: () => this.describedBy(),
    fieldDescribedBy: () => this.field.describedBy(),
  });

  /**
   * The `[start, end]` tuple as the thumbs show it: each end snapped and
   * clamped to the track (a non-number reads as `min`), swapped when reversed.
   * A value that is not a two-element array reads as `[min, max]`. Bounds,
   * fill fractions, the thumbs and the visible label all read this, never the
   * raw `value`, which keeps its shape until the first write.
   */
  readonly currentValue = computed<readonly [number, number]>(
    () => {
      const raw: unknown = this.value();
      const lo = this.min();
      const hi = this.max();
      const step = this.step();
      const pair: readonly unknown[] =
        Array.isArray(raw) && raw.length === 2 ? (raw as readonly unknown[]) : [lo, hi];
      const start = resolveSliderValue(pair[0], lo, hi, step);
      const end = resolveSliderValue(pair[1], lo, hi, step);
      return start <= end ? [start, end] : [end, start];
    },
    { equal: tupleEqual },
  );

  // Sibling-clamp bounds. The start thumb's ceiling tracks the end value;
  // the end thumb's floor tracks the start value. Held as stable signals
  // (not recreated per boundsFor call) so each thumb's core reads one node.
  private readonly startBounds: CngxSliderThumbBounds = {
    min: this.min,
    max: computed(() => this.currentValue()[1]),
  };
  private readonly endBounds: CngxSliderThumbBounds = {
    min: computed(() => this.currentValue()[0]),
    max: this.max,
  };

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

  // Track fractions of each thumb, published as CSS vars so the skin can paint
  // a fill between them. Derived from the tuple - never synced (Pillar 1).
  readonly startFraction = computed(() => this.fractionOf(this.currentValue()[0]));
  readonly endFraction = computed(() => this.fractionOf(this.currentValue()[1]));

  /**
   * True when both thumbs sit on the same value in the upper half of the
   * track. The start thumb then paints above the end thumb, so a pointer can
   * still grab the start thumb and drag it down; at `max` the end thumb could
   * not move, and the thumbs would stay stacked. `CngxSliderThumb` applies it
   * itself as an inline `z-index` of `var(--cngx-slider-raised-z, 1)` on the
   * start thumb; a skin tunes the layer through that custom property.
   */
  readonly startRaised = computed(() => {
    const [start, end] = this.currentValue();
    return start === end && this.fractionOf(end) > 0.5;
  });

  private fractionOf(value: number): number {
    const span = this.max() - this.min();
    if (span <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, (value - this.min()) / span));
  }

  /**
   * Returns the clamp bounds for one thumb: the start thumb ranges from `min` up to the
   * current end value, the end thumb from the current start value up to `max`. Implements
   * `boundsFor` of `CngxSliderRangeHost`, read by `CngxSliderThumb` so thumbs cannot cross.
   */
  boundsFor(position: CngxSliderThumbPosition): CngxSliderThumbBounds {
    return position === 'start' ? this.startBounds : this.endBounds;
  }

  /**
   * Writes one end of the `[start, end]` value tuple on top of {@link currentValue}, so the
   * first write persists the ordered, clamped tuple; a value equal to the current one is
   * skipped. Implements `commit` of `CngxSliderRangeHost`, called by `CngxSliderThumb` with
   * the already snapped and clamped value.
   */
  commit(position: CngxSliderThumbPosition, value: number): void {
    const [start, end] = this.currentValue();
    if (position === 'start') {
      if (value !== start) {
        this.value.set([value, end]);
      }
    } else if (value !== end) {
      this.value.set([start, value]);
    }
  }

  /**
   * Maps a pointer position to a `0..1` fraction along the slider's own element, clamped to
   * that range; vertical sliders measure from the bottom edge. Implements
   * `fractionFromPointer` of `CngxSliderRangeHost`, called by `CngxSliderThumb` during pointer
   * interaction.
   */
  fractionFromPointer(clientX: number, clientY: number): number {
    return pointerFraction(this.el, this.orientation(), clientX, clientY);
  }

  constructor() {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      // Inputs are bound by the first render; the thumbs share these bounds.
      afterNextRender(() =>
        warnInvertedSliderBounds('cngxRangeSliderTrack', this.min(), this.max(), this.el),
      );
    }
  }
}
