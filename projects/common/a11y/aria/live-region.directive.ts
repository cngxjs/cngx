import { computed, Directive, input } from '@angular/core';

/**
 * Configures the host element as an ARIA live region.
 *
 * Screen readers monitor live regions and announce content changes automatically.
 * `polite` announcements are queued after the current utterance finishes;
 * `assertive` announcements interrupt immediately. `off` disables announcements.
 *
 * Sets `role="alert"` for assertive regions and `role="status"` for polite regions
 * via a host binding - no manual attribute wiring needed.
 *
 * Unlike `CngxLiveAnnouncer` (hidden regions it owns, imperative
 * `announce()` calls), this directive decorates your own element
 * declaratively - the content you render IS the announcement.
 *
 * ### Status message
 * ```html
 * <div cngxLiveRegion [politeness]="'polite'">
 *   {{ statusMessage() }}
 * </div>
 * ```
 *
 * ### Form validation error (assertive)
 * ```html
 * <div cngxLiveRegion [politeness]="'assertive'"
 *      [style.color]="error() ? 'red' : 'transparent'">
 *   {{ error() }}
 * </div>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/a11y/aria/live-region.directive.ts
 * @since 0.3.0
 * @relatedTo CngxLiveAnnouncer
 * <example-url>/#/common/a11y/live-region/form-validation-assertive-error-announcements</example-url>
 * <example-url>/#/common/a11y/live-region/polite-vs-assertive</example-url>
 * @axis level atom
 */
@Directive({
  selector: '[cngxLiveRegion]',
  exportAs: 'cngxLiveRegion',
  standalone: true,
  host: {
    '[attr.aria-live]': 'politeness()',
    '[attr.aria-atomic]': 'atomic()',
    '[attr.aria-relevant]': 'relevant()',
    '[attr.role]': 'liveRole()',
  },
})
export class CngxLiveRegion {
  /**
   * Controls the urgency of announcements.
   * - `'polite'` - queued after current speech (default)
   * - `'assertive'` - interrupts immediately
   * - `'off'` - no announcements
   */
  readonly politeness = input<'polite' | 'assertive' | 'off'>('polite');
  // One read of `politeness` per host block: repeated regions share one
  // consumer, and a non-adjacent re-read walks its producer list.
  protected readonly liveRole = computed<'alert' | 'status' | null>(() => {
    const politeness = this.politeness();
    if (politeness === 'off') {
      return null;
    }
    return politeness === 'assertive' ? 'alert' : 'status';
  });
  /** Whether the entire region should be announced as a whole. */
  readonly atomic = input<boolean>(true);
  /** Which types of content changes to announce. Space-separated: `additions`, `removals`, `text`. */
  readonly relevant = input<string>('additions text');
}
