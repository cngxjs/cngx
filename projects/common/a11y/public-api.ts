/**
 * @module `@cngx/common/a11y`
 */
export {
  CngxAriaExpanded,
  CNGX_ARIA_EXPANDED_DRIVER,
  type CngxAriaExpandedDriver,
} from './aria/aria-expanded.directive';
export { CngxLiveRegion } from './aria/live-region.directive';
export { CngxLiveAnnouncer, type AriaLivePoliteness } from './aria/live-announcer';
export { injectScopedLiveRegion, type CngxScopedLiveRegion } from './aria/scoped-live-region';
export type { CngxPendingAnnouncement } from './aria/live-region-pair';
export { CngxAutofocus } from './focus/autofocus.directive';
export {
  CngxFocusRestore,
  CNGX_FOCUSABLE_SELECTOR,
  CNGX_FOCUS_RESTORE_DRIVER,
  type CngxFocusRestoreDriver,
} from './focus/focus-restore.directive';
export {
  CngxFocusTrap,
  CNGX_FOCUS_TRAP_DRIVER,
  type CngxFocusTrapDriver,
} from './focus/focus-trap.directive';
export { CngxFocusVisible } from './focus/focus-visible.directive';
export {
  CngxRovingTabindex,
  CngxRovingItem,
  CNGX_ROVING_ANCHOR,
  type CngxRovingAnchor,
} from './roving/roving-tabindex.directive';
export { CngxActiveDescendant } from './active-descendant/active-descendant.directive';
export {
  CNGX_AD_ITEM,
  type ActiveDescendantItem,
  type CngxAdItemHandle,
} from './active-descendant/ad-item.token';
export { CngxReducedMotion } from './motion/reduced-motion.directive';
