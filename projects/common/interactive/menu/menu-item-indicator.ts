import { inject, InjectionToken, type Signal } from '@angular/core';

import type { CngxIconData } from '@cngx/utils';

import { injectCheckedIndicator } from '../checked-indicator/checked-indicator';

/** Classes the base menu skin sizes and paints the leading checked indicator by. */
const MENU_ITEM_INDICATOR_CLASSES = {
  className: 'cngx-menu-item__indicator',
  svgClassName: 'cngx-menu-item__indicator-svg',
} as const;

/**
 * Opt-out for the base checked indicator of `CngxMenuItemCheckbox` and
 * `CngxMenuItemRadio`. A component that applies either item through
 * `hostDirectives` and renders its own checked cue provides `true` here,
 * so the base indicator does not double up. Read from the item's own
 * element only.
 *
 * ```ts
 * providers: [{ provide: CNGX_MENU_ITEM_OWN_INDICATOR, useValue: true }]
 * ```
 */
export const CNGX_MENU_ITEM_OWN_INDICATOR = new InjectionToken<boolean>(
  'CNGX_MENU_ITEM_OWN_INDICATOR',
);

/**
 * Leading checked indicator of a checkbox or radio menu item in the base
 * skin: an `aria-hidden` `<span><svg><path>` inserted as the item's first
 * child while `checked()` holds, removed when it clears. The items are
 * consumer-templated, so the indicator is built on the host instead of
 * rendered from a template; `cngx-menu.css` sizes it by its classes, and
 * hides it while the item projects a `cngxMenuItemIcon`. `aria-checked`
 * carries the state, the indicator never joins the name.
 *
 * Skipped when the host provides {@link CNGX_MENU_ITEM_OWN_INDICATOR}. Runs
 * after render, so it never touches server-rendered DOM before hydration.
 *
 * Call from an injection context.
 *
 * @internal
 */
export function injectMenuItemIndicator(checked: Signal<boolean>, icon: CngxIconData): void {
  if (inject(CNGX_MENU_ITEM_OWN_INDICATOR, { self: true, optional: true })) {
    return;
  }
  injectCheckedIndicator(checked, icon, MENU_ITEM_INDICATOR_CLASSES);
}
