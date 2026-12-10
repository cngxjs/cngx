import { Directive } from '@angular/core';

/**
 * Marker directive for the leading icon position inside a `[cngxMenuItem]`.
 * Applies `cngx-menu-item__icon` to the host element and defaults the host
 * to `aria-hidden="true"` - the slot is decorative, the item's accessible
 * name comes from the projected label. Consumers needing a screen-reader
 * label on the icon override the default with `[attr.aria-hidden]="null"`.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-slot.directives.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemLabel, CngxMenuItemSuffix, CngxMenuItemKbd
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 */
@Directive({
  selector: '[cngxMenuItemIcon]',
  exportAs: 'cngxMenuItemIcon',
  standalone: true,
  host: {
    class: 'cngx-menu-item__icon',
    'aria-hidden': 'true',
  },
})
export class CngxMenuItemIcon {}

/**
 * Marker directive for the primary label position inside a
 * `[cngxMenuItem]`. Applies `cngx-menu-item__label`. No `aria-hidden`
 * default - the label is the menu item's accessible name and must reach
 * assistive technology.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-slot.directives.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemIcon, CngxMenuItemSuffix, CngxMenuItemKbd
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 */
@Directive({
  selector: '[cngxMenuItemLabel]',
  exportAs: 'cngxMenuItemLabel',
  standalone: true,
  host: { class: 'cngx-menu-item__label' },
})
export class CngxMenuItemLabel {}

/**
 * Marker directive for a trailing detail slot inside a `[cngxMenuItem]`
 * - secondary text or a status pill that sits between the label and the
 * keyboard-shortcut hint. Applies `cngx-menu-item__suffix` and defaults
 * the host to `aria-hidden="true"`. The slot is supplemental, the
 * primary name belongs to the label. Override with
 * `[attr.aria-hidden]="null"` when the suffix carries meaning AT needs
 * (status text, semantic badge).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-slot.directives.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemIcon, CngxMenuItemLabel, CngxMenuItemKbd
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 */
@Directive({
  selector: '[cngxMenuItemSuffix]',
  exportAs: 'cngxMenuItemSuffix',
  standalone: true,
  host: {
    class: 'cngx-menu-item__suffix',
    'aria-hidden': 'true',
  },
})
export class CngxMenuItemSuffix {}

/**
 * Marker directive for the keyboard-shortcut hint position inside a
 * `[cngxMenuItem]`. Applies `cngx-menu-item__kbd` and defaults the host
 * to `aria-hidden="true"` - the hint only shows an accelerator that is
 * wired on the item (see below); AT readout of the hint would just repeat
 * it. Typically placed on a `<kbd>`.
 * Override with `[attr.aria-hidden]="null"` if the hint is a consumer's
 * primary affordance.
 *
 * The hint stays `aria-hidden` and writes no `aria-keyshortcuts`. To
 * announce the shortcut, put `[cngxKeyboardShortcut]` on the menu item: it
 * registers the accelerator and writes `aria-keyshortcuts` on the
 * `menuitem`. Its scope is `'global'` by default, so the accelerator fires
 * while the item is rendered, also with the menu closed, like a desktop
 * menu accelerator. A Ctrl, Meta or Alt combo skips the menu's arrow-key
 * and typeahead handling: the `CngxActiveDescendant` keydown handler the
 * menu hosts and the menu trigger both return on those modifiers.
 *
 * ```html
 * <li cngxMenuItem [cngxKeyboardShortcut]="'mod+s'" (shortcutTriggered)="save()">
 *   <span cngxMenuItemLabel>Save</span>
 *   <kbd cngxMenuItemKbd>Ctrl+S</kbd>
 * </li>
 * ```
 *
 * `mod` resolves to Meta on macOS and to Ctrl elsewhere, so `Ctrl+S` above
 * is the non-macOS hint. Build the hint text from the same combo
 * (`resolveKeyComboParts`) so it matches the key that fires.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-slot.directives.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemIcon, CngxMenuItemLabel, CngxMenuItemSuffix, CngxKeyboardShortcut
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 */
@Directive({
  selector: '[cngxMenuItemKbd]',
  exportAs: 'cngxMenuItemKbd',
  standalone: true,
  host: {
    class: 'cngx-menu-item__kbd',
    'aria-hidden': 'true',
  },
})
export class CngxMenuItemKbd {}
