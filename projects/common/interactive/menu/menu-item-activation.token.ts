import { InjectionToken } from '@angular/core';

/**
 * Activation step a component shell supplies for its `CngxMenuItem` host
 * directive, the way `CngxMenuItemCheckbox` supplies its toggle. The menu
 * item passes it to its core, so it runs inside the surrounding
 * `CngxActiveDescendant`'s `activateCurrent()` for click, Enter and Space,
 * before `activated` emits and so before the menu routing closes the menu.
 * Skipped while the item is disabled.
 */
export interface CngxMenuItemActivation {
  /** Run the item's own action (the context-menu item emits `select`). */
  activate(): void;
}

/**
 * DI token a component shell provides (`useExisting` on itself) to give its
 * `CngxMenuItem` host directive an activation step without a template input.
 * The menu item reads it from its own element injector (`self`), so an
 * ancestor's provider never leaks into a nested item. Lets
 * `@cngx/ui/context-menu` emit `select` while its panel and `context()` are
 * still open, also when the close runs synchronously (no close transition).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-activation.token.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CNGX_MENU_SUBMENU_WIRING
 */
export const CNGX_MENU_ITEM_ACTIVATION = new InjectionToken<CngxMenuItemActivation>(
  'CNGX_MENU_ITEM_ACTIVATION',
);
