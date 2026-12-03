import { InjectionToken, type Signal } from '@angular/core';

/**
 * What an interactive leaf directive on a `<cngx-chip>` tells the chip
 * about its remove button.
 *
 * A leaf (`cngxChipInGroup`, `cngxChipInteraction`) provides this token
 * on the chip element; `CngxChip` reads it with `self: true`. Its presence
 * makes the remove button a pointer affordance (`tabindex="-1"`,
 * `aria-hidden="true"`, keyboard removal is the leaf's Delete / Backspace)
 * and marks every click on it handled (`defaultPrevented`), so the leaf's
 * own `(click)` does not toggle.
 *
 * @internal
 */
export interface CngxChipLeaf {
  /** `true` while the leaf is disabled or readonly: the remove button stays silent. */
  readonly removeLocked: Signal<boolean>;
}

/**
 * Per-element contract between `CngxChip` and the interactive leaf on the
 * same element. See {@link CngxChipLeaf}.
 *
 * @internal
 */
export const CNGX_CHIP_LEAF = new InjectionToken<CngxChipLeaf>('CngxChipLeaf');
