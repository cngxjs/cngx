import { computed, Directive, inject, input } from '@angular/core';

import { CNGX_AD_ITEM, type CngxAdItemHandle } from '@cngx/common/a11y';

import { CNGX_MENU_ITEM_ACTIVATION } from './menu-item-activation.token';
import { injectMenuItemCore } from './menu-item-core';

/**
 * A single action menuitem registered with a surrounding `CngxActiveDescendant`.
 * Unlike `CngxOption`, menu items carry no selection state - activation fires
 * the AD's `activated` output and the consumer dispatches the action.
 *
 * Click activates (honouring the disabled state). Pointer hover highlights
 * without activating, matching native menu behaviour, once the pointer has
 * moved since the item appeared and since the last key press: an item that
 * appears under a resting pointer stays unhighlighted until the pointer moves.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenu, CngxMenuItemCheckbox, CngxMenuItemRadio, CngxMenuItemSubmenu
 * <example-url>/#/common/interactive/context-menu/right-click-target-zone</example-url>
 * <example-url>/#/common/interactive/menu/submenu/two-level-submenu</example-url>
 * <example-url>/#/common/interactive/menu/trigger/dropdown-menu</example-url>
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 */
@Directive({
  selector: '[cngxMenuItem]',
  exportAs: 'cngxMenuItem',
  standalone: true,
  providers: [{ provide: CNGX_AD_ITEM, useExisting: CngxMenuItem }],
  host: {
    role: 'menuitem',
    '[id]': 'id',
    '[class.cngx-menu-item--highlighted]': 'isHighlighted()',
    '[class.cngx-menu-item--disabled]': 'disabled()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.tabindex]': '-1',
    '(click)': 'handleClick()',
    '(pointerenter)': 'handlePointerEnter()',
    '(mousedown)': 'handleMouseDown($event)',
  },
})
export class CngxMenuItem<T = unknown> implements CngxAdItemHandle {
  /**
   * Payload the surrounding menu emits when this item is activated (`itemActivated`, the
   * active-descendant's `activated`). It does not locate the item: click and pointer enter
   * highlight it by its `id`. Defaults to `undefined`.
   */
  readonly value = input<T | undefined>(undefined);
  /**
   * Disables the item. A click then announces the menu's `itemDisabled` phrase instead of
   * activating, pointer enter no longer highlights, and the host gets `aria-disabled`
   * and the `cngx-menu-item--disabled` class. Defaults to `false`.
   */
  readonly disabled = input<boolean>(false);
  /**
   * Binds as `[label]`. Explicit label that `label()` returns for the active-descendant;
   * when unset, `label()` falls back to the host's live text without the icon, kbd and
   * suffix slots.
   */
  readonly labelInput = input<string | undefined>(undefined, { alias: 'label' });
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `disabled` walks its producer list.
  protected readonly ariaDisabledAttr = computed<true | null>(() => this.disabled() || null);

  /** Activation step of a wrapping component shell (`CNGX_MENU_ITEM_ACTIVATION`). */
  private readonly activation = inject(CNGX_MENU_ITEM_ACTIVATION, { self: true, optional: true });

  private readonly core = injectMenuItemCore<T>({
    value: this.value,
    disabled: this.disabled,
    labelInput: this.labelInput,
    onActivate: () => this.activation?.activate(),
  });

  readonly id = this.core.id;

  readonly isHighlighted = this.core.isHighlighted;

  readonly label = this.core.label;

  /**
   * `CngxAdItemHandle` hook: runs the wrapping shell's activation step, no-op
   * without one and while disabled. The surrounding active-descendant runs it
   * inside `activateCurrent()` for click, Enter and Space.
   */
  readonly onActivate = this.core.onActivate;

  protected handleClick(): void {
    this.core.handleClick();
  }

  protected handlePointerEnter(): void {
    this.core.handlePointerEnter();
  }

  protected handleMouseDown(event: MouseEvent): void {
    this.core.handleMouseDown(event);
  }
}
