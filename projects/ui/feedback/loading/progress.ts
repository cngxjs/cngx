import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { injectLocale, numberFormatterFor, type CngxAsyncState } from '@cngx/core/utils';

import { injectFeedbackI18n } from '../config/feedback-i18n';

/**
 * Visual variant for the progress indicator.
 */
export type ProgressVariant = 'linear' | 'circular';

/** @internal */
const CIRCUMFERENCE = 2 * Math.PI * 20; // r=20
/** @internal */
const PERCENT_FORMAT: Intl.NumberFormatOptions = { style: 'percent' };
/** @internal */
const CIRCLE_DASH_ARRAY = `${CIRCUMFERENCE}, ${CIRCUMFERENCE}`;

/**
 * Progress indicator atom - determinate or indeterminate.
 *
 * Automatically switches between modes based on whether `progress` is defined:
 * - **Indeterminate** (`progress === undefined`) - animated line, no value
 * - **Determinate** (`progress` 0–100) - bar with percentage
 *
 * CSS `transition` on bar width (300ms ease-out) smooths jumpy updates.
 * `aria-valuenow` is only present in determinate mode - AT uses its
 * absence to distinguish the two modes.
 *
 * ### With async state
 * ```html
 * <cngx-progress [state]="uploadState" label="File upload" [showLabel]="true" />
 * ```
 *
 * ### Manual progress
 * ```html
 * <cngx-progress [progress]="percent()" label="Processing" />
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/ui/feedback/loading/progress.ts
 * @since 0.3.0
 * @relatedTo CngxLoadingIndicator, CngxLoadingOverlay, CngxAsyncContainer
 *
 * <example-url>/#/ui/feedback/progress/circular-variant</example-url>
 * <example-url>/#/ui/feedback/progress/linear-determinate</example-url>
 * <example-url>/#/ui/feedback/progress/linear-indeterminate</example-url>
 * @axis level atom
 */
@Component({
  selector: 'cngx-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'cngx-progress',
    '[class.cngx-progress--linear]': 'variant() === "linear"',
    '[class.cngx-progress--circular]': 'variant() === "circular"',
    '[class.cngx-progress--determinate]': 'isDeterminate()',
    '[class.cngx-progress--indeterminate]': '!isDeterminate()',
    role: 'progressbar',
    '[attr.aria-valuemin]': 'ariaValueMin()',
    '[attr.aria-valuemax]': 'ariaValueMax()',
    '[attr.aria-valuenow]': 'ariaValueNow()',
    '[attr.aria-valuetext]': 'ariaValueText()',
    '[attr.aria-label]': 'resolvedLabel()',
  },
  template: `
    @if (variant() === 'linear') {
      <div class="cngx-progress__track">
        <div
          class="cngx-progress__fill"
          [style.width]="isDeterminate() ? effectiveProgress() + '%' : null"
        ></div>
      </div>
      @if (showLabel() && isDeterminate()) {
        <span class="cngx-progress__label" aria-hidden="true"> {{ formattedPercent() }} </span>
      }
    } @else {
      <svg class="cngx-progress__circle" viewBox="0 0 50 50" aria-hidden="true">
        <circle
          class="cngx-progress__circle-track"
          cx="25"
          cy="25"
          r="20"
          fill="none"
          stroke-width="4"
        />
        <circle
          class="cngx-progress__circle-fill"
          cx="25"
          cy="25"
          r="20"
          fill="none"
          stroke-width="4"
          stroke-linecap="round"
          [attr.stroke-dasharray]="circleDashArray"
          [attr.stroke-dashoffset]="circleDashOffset()"
        />
      </svg>
      @if (showLabel() && isDeterminate()) {
        <span class="cngx-progress__label" aria-hidden="true"> {{ formattedPercent() }} </span>
      }
    }
  `,
  styleUrls: ['./progress.css'],
})
export class CngxProgress {
  private readonly i18n = injectFeedbackI18n();
  private readonly locale = injectLocale();

  /** Bind an async state - reads `progress()` for determinate mode. */
  readonly state = input<CngxAsyncState<unknown> | undefined>(undefined);

  /** Direct progress value (0–100). `undefined` = indeterminate. */
  readonly progress = input<number | undefined>(undefined);

  /** Visual variant. */
  readonly variant = input<ProgressVariant>('linear');

  /** Show percentage label next to the bar. */
  readonly showLabel = input<boolean>(false);

  /**
   * Screen reader label describing *what* is progressing. Unbound,
   * `CNGX_FEEDBACK_I18N.progressLabel` applies.
   */
  readonly label = input<string | undefined>(undefined);

  /** @internal */
  protected readonly resolvedLabel = computed(() => this.label() ?? this.i18n().progressLabel);

  /** @internal */
  protected readonly effectiveProgress = computed(() => {
    const p = this.state()?.progress() ?? this.progress();
    if (p === undefined) {
      return undefined;
    }
    return Math.max(0, Math.min(100, Math.round(p)));
  });

  /** @internal */
  protected readonly isDeterminate = computed(() => this.effectiveProgress() !== undefined);
  // One read per signal per host block: repeated progress bars share one
  // consumer, and the determinate classes re-read `isDeterminate` after the attributes.
  protected readonly ariaValueMin = computed(() => (this.isDeterminate() ? 0 : null));
  // Same reason: a second raw read here would follow `aria-valuemin`'s.
  protected readonly ariaValueMax = computed(() => (this.isDeterminate() ? 100 : null));

  /** @internal - `null` removes the attribute from the DOM for indeterminate mode. */
  protected readonly ariaValueNow = computed(() => this.effectiveProgress() ?? null);

  /** @internal - the rounded percent formatted in the app locale (`42%`, `42 %`). */
  protected readonly formattedPercent = computed(() => {
    const p = this.effectiveProgress();
    if (p === undefined) {
      return null;
    }
    return numberFormatterFor(this.locale(), PERCENT_FORMAT).format(p / 100);
  });

  /** @internal */
  protected readonly ariaValueText = computed(() => {
    const p = this.effectiveProgress();
    const formatted = this.formattedPercent();
    if (p === undefined || formatted === null) {
      return null;
    }
    return this.i18n().progressValueText(p, formatted);
  });

  /** @internal */
  protected readonly circleDashArray = CIRCLE_DASH_ARRAY;

  /** @internal - SVG circle dash offset for determinate circular mode. */
  protected readonly circleDashOffset = computed(() => {
    const p = this.effectiveProgress();
    if (p === undefined) {
      return 0;
    }
    return CIRCUMFERENCE - (p / 100) * CIRCUMFERENCE;
  });
}
