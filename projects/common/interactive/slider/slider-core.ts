import { computed, type Signal, type WritableSignal } from '@angular/core';
import { numberFormatterFor } from '@cngx/core/utils';
import { cngxDevWarn, decimalPlaces } from '@cngx/utils';

const SLIDER_VALUE_OPTIONS: Intl.NumberFormatOptions = {
  useGrouping: false,
  maximumFractionDigits: 20,
};

/**
 * @internal - the default `aria-valuetext` of a slider value: the number in
 * `locale` without grouping (en-US output equals `String(value)` for every
 * non-exponential value; de-DE gets the decimal comma). Without a locale it
 * is `String(value)`.
 */
export function formatSliderValue(value: number, locale: string | undefined): string {
  if (locale === undefined || !Number.isFinite(value)) {
    return String(value);
  }
  // Intl prints -0 as "-0"; String(-0) is "0".
  return numberFormatterFor(locale, SLIDER_VALUE_OPTIONS).format(value === 0 ? 0 : value);
}

/**
 * @internal - dev-only check for an inverted track (`min > max`). The slider
 * then pins every value to `min`, while `aria-valuemin` / `aria-valuemax`
 * announce a range no value can sit in. The tracks call it once after their
 * first render.
 */
export function warnInvertedSliderBounds(
  selector: string,
  min: number,
  max: number,
  host: HTMLElement,
): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  if (!(min > max)) {
    return;
  }
  cngxDevWarn(
    'CNGX1086',
    `[${selector}] min (${min}) is greater than max (${max}), so the slider pins every value to min and assistive technology hears an impossible range; swap the bounds.`,
    host,
  );
}

/**
 * Inputs for {@link createSliderCore}. Every field is a `Signal`, so the
 * derived values track their sources without any manual sync. `value` is
 * the single writable source of truth - the only thing the keyboard and
 * pointer handlers ever mutate. `boundedMin` / `boundedMax` default to
 * `min` / `max`; a dual-thumb host narrows them to the sibling-thumb bound
 * so the cross-clamp math lives here rather than in an effect.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider-core.ts
 * @since 0.3.0
 */
export interface CngxSliderCoreOptions {
  /** Writable source of truth. The only signal the core ever writes. */
  readonly value: WritableSignal<number>;
  /** Track lower bound. Also the snap-to-step origin. */
  readonly min: Signal<number>;
  /** Track upper bound. */
  readonly max: Signal<number>;
  /** Step granularity. `<= 0` disables snapping (continuous slider). */
  readonly step: Signal<number>;
  /** Effective lower bound (sibling clamp for a range thumb). Defaults to `min`. */
  readonly boundedMin?: Signal<number>;
  /** Effective upper bound (sibling clamp for a range thumb). Defaults to `max`. */
  readonly boundedMax?: Signal<number>;
  /**
   * Maps the current value to an `aria-valuetext` string (currency, dates,
   * t-shirt sizes). When omitted, `aria-valuetext` mirrors the numeric value,
   * formatted in {@link CngxSliderCoreOptions.locale} when one is given.
   */
  readonly valueText?: (value: number) => string;
  /**
   * Locale of the default `aria-valuetext` (no grouping, locale decimal
   * separator). The slider directives pass `injectLocale()`. When omitted,
   * the default is `String(value)`.
   */
  readonly locale?: Signal<string>;
}

/**
 * Derived view and write surface produced by {@link createSliderCore}. All
 * read members are `computed()` from the option signals; all mutation goes
 * through the four imperative helpers, which snap-to-step and clamp before
 * writing. The directive binds `clampedValue` to `aria-valuenow`, `fraction`
 * to its thumb-position CSS var, and `ariaValueText` to `aria-valuetext`.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider-core.ts
 * @since 0.3.0
 */
export interface CngxSliderCore {
  /**
   * Raw model value (may sit outside the effective bounds, or be a non-number,
   * until first write).
   */
  readonly value: Signal<number>;
  /**
   * `value` snapped to step and clamped to the effective bounds, the upper one
   * being the last on-grid value at or below it; a non-number reads as the
   * lower bound. Bind to `aria-valuenow`.
   */
  readonly clampedValue: Signal<number>;
  /** Position along the track in `[0, 1]` - bind to the thumb-position CSS var. */
  readonly fraction: Signal<number>;
  /** `fraction` as a `0..100` percentage. */
  readonly percent: Signal<number>;
  /** `aria-valuetext` string (formatter output or the numeric value). */
  readonly ariaValueText: Signal<string>;
  /** True when the clamped value sits on the effective lower bound. */
  readonly atMin: Signal<boolean>;
  /** True when the clamped value sits on the effective upper bound. */
  readonly atMax: Signal<boolean>;
  /** Snap and clamp `next`, then write it (no-op when unchanged). */
  setValue(next: number): void;
  /** Map a `[0, 1]` track fraction to a value, then {@link setValue} it. */
  setFromFraction(fraction: number): void;
  /** Move by `stepCount` steps from the current value (negative to decrease). */
  stepBy(stepCount: number): void;
  /** Jump to the effective lower bound. */
  stepToMin(): void;
  /** Jump to the effective upper bound. */
  stepToMax(): void;
}

function snapToStep(raw: number, origin: number, step: number): number {
  if (step <= 0 || !Number.isFinite(step)) {
    return raw;
  }
  const steps = Math.round((raw - origin) / step);
  const snapped = origin + steps * step;
  // Float-drift correction: 0.1 * 3 = 0.30000000000000004 otherwise leaks
  // into aria-valuenow. Round to the precision the step itself carries.
  const decimals = Math.max(decimalPlaces(step), decimalPlaces(origin));
  return Number(snapped.toFixed(decimals));
}

function clamp(value: number, lo: number, hi: number): number {
  if (hi < lo) {
    return lo;
  }
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Largest value `min + k * step` that is `<= max`. A slider whose `max` sits
 * off the step grid stops on this value, so the model never stores a value
 * the next read snaps away from.
 */
function lastOnGrid(min: number, max: number, step: number): number {
  if (step <= 0 || !Number.isFinite(step) || !Number.isFinite(min) || !Number.isFinite(max)) {
    return max;
  }
  // The epsilon absorbs float drift: (0.3 - 0) / 0.1 is 2.9999999999999996.
  const steps = Math.floor((max - min) / step + 1e-9);
  const decimals = Math.max(decimalPlaces(step), decimalPlaces(min));
  return Number((min + steps * step).toFixed(decimals));
}

/**
 * The one resolve rule for reads and writes: a non-number or `NaN` becomes
 * `lo`, everything else is snapped to the grid of `origin` and clamped to
 * `lo..hi`.
 */
function resolve(raw: unknown, origin: number, step: number, lo: number, hi: number): number {
  if (typeof raw !== 'number' || Number.isNaN(raw)) {
    return lo;
  }
  return clamp(snapToStep(raw, origin, step), lo, hi);
}

/**
 * @internal - the resolve rule of {@link createSliderCore} against the track
 * bounds alone (no sibling clamp): a non-number or `NaN` reads as `min`, the
 * rest is snapped to the grid of `min` and clamped to `min` and the last
 * on-grid value at or below `max`. The range track runs each end of its tuple
 * through it, so the tuple and the thumbs agree.
 */
export function resolveSliderValue(raw: unknown, min: number, max: number, step: number): number {
  return resolve(raw, min, step, min, lastOnGrid(min, max, step));
}

/**
 * Pure factory for a slider's value derivation - the brain shared by
 * {@link CngxSliderTrack} and each {@link CngxSliderThumb} of a range slider. It
 * owns no DI and no DOM: hand it the source signals, get back the clamped
 * value, the track fraction, the `aria-valuetext` string, and the four
 * mutation helpers the keyboard / pointer handlers call. Snapping and
 * bound-clamping live in {@link CngxSliderCore.setValue}, so every write
 * path stays valid without an effect syncing state (Pillar 1).
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider-core.ts
 * @since 0.3.0
 * @relatedTo CngxSlider, CngxRangeSlider, CngxSliderThumb
 */
export function createSliderCore(options: CngxSliderCoreOptions): CngxSliderCore {
  const { value, min, max, step } = options;
  const boundedMin = options.boundedMin ?? min;
  const boundedMax = options.boundedMax ?? max;

  const upper = computed(() => lastOnGrid(min(), Math.min(max(), boundedMax()), step()));

  const clampedValue = computed(() => resolve(value(), min(), step(), boundedMin(), upper()));

  const fraction = computed(() => {
    const lo = min();
    const span = max() - lo;
    if (span <= 0) {
      return 0;
    }
    return clamp((clampedValue() - lo) / span, 0, 1);
  });

  const percent = computed(() => fraction() * 100);

  const ariaValueText = computed(() => {
    const current = clampedValue();
    const format = options.valueText;
    return format ? format(current) : formatSliderValue(current, options.locale?.());
  });

  const atMin = computed(() => clampedValue() <= boundedMin());
  const atMax = computed(() => clampedValue() >= upper());

  const setValue = (next: number): void => {
    if (!Number.isFinite(next)) {
      return;
    }
    const resolved = resolve(next, min(), step(), boundedMin(), upper());
    if (resolved !== value()) {
      value.set(resolved);
    }
  };

  return {
    value,
    clampedValue,
    fraction,
    percent,
    ariaValueText,
    atMin,
    atMax,
    setValue,
    setFromFraction: (f) => setValue(min() + clamp(f, 0, 1) * (max() - min())),
    stepBy: (stepCount) => setValue(clampedValue() + stepCount * (step() > 0 ? step() : 1)),
    stepToMin: () => setValue(boundedMin()),
    stepToMax: () => setValue(boundedMax()),
  };
}
