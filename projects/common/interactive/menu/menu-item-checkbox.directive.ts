import { computed, Directive, input, model } from '@angular/core';

import { CNGX_AD_ITEM, type CngxAdItemHandle } from '@cngx/common/a11y';
import { CNGX_ICON_CHECK } from '@cngx/utils';

import { injectMenuItemCore } from './menu-item-core';
import { injectMenuItemIndicator } from './menu-item-indicator';

/**
 * Checkable menu item (`role="menuitemcheckbox"`). Activation (click, Enter
 * or Space) toggles `checked` and emits `checkedChange`. Unlike
 * `CngxMenuItem`, the item carries its own selection state. Inside a menu
 * trigger, click and Space keep the menu open and Enter closes it.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-checkbox.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemRadio, CngxMenu
 * <example-url>/#/common/interactive/menu/checkable/text-formatting-menu</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxMenuItemCheckbox]',
  exportAs: 'cngxMenuItemCheckbox',
  standalone: true,
  providers: [{ provide: CNGX_AD_ITEM, useExisting: CngxMenuItemCheckbox }],
  host: {
    role: 'menuitemcheckbox',
    '[id]': 'id',
    '[attr.aria-checked]': 'ariaChecked()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[class.cngx-menu-item--highlighted]': 'isHighlighted()',
    '[class.cngx-menu-item--disabled]': 'disabled()',
    '[class.cngx-menu-item--checked]': 'checked()',
    '[attr.tabindex]': '-1',
    '(click)': 'handleClick()',
    '(pointerenter)': 'handlePointerEnter()',
    '(mousedown)': 'handleMouseDown($event)',
  },
})
export class CngxMenuItemCheckbox<T = unknown> implements CngxAdItemHandle {
  /**
   * Payload the surrounding menu emits when this item is activated (`itemActivated`, the
   * active-descendant's `activated`). It does not locate the item: click and pointer enter
   * highlight it by its `id`. Defaults to `undefined`.
   */
  readonly value = input<T | undefined>(undefined);
  /**
   * Disables the item. A click then announces the menu's `itemDisabled` phrase and leaves
   * `checked` unchanged, pointer enter no longer highlights, and the host gets `aria-disabled`
   * and the `cngx-menu-item--disabled` class. Defaults to `false`.
   */
  readonly disabled = input<boolean>(false);
  /**
   * Binds as `[label]`. Explicit label that `label()` returns for the active-descendant;
   * when unset, `label()` falls back to the host's live text without the icon, kbd and
   * suffix slots.
   */
  readonly labelInput = input<string | undefined>(undefined, { alias: 'label' });
  /**
   * Checked state, two-way bindable as `[(checked)]`. A click, Enter or Space inside a
   * surrounding `[cngxMenu]` flips it and emits `checkedChange`; it is mirrored to `aria-checked`, the
   * `cngx-menu-item--checked` class and the check indicator. Defaults to `false`.
   */
  readonly checked = model<boolean>(false);

  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `checked` walks its producer list.
  protected readonly ariaChecked = computed<boolean>(() => this.checked());
  // Same reason for `disabled`.
  protected readonly ariaDisabledAttr = computed<true | null>(() => this.disabled() || null);

  private readonly core = injectMenuItemCore<T>({
    value: this.value,
    disabled: this.disabled,
    labelInput: this.labelInput,
    onActivate: () => this.checked.update((c) => !c),
  });

  readonly id = this.core.id;

  readonly isHighlighted = this.core.isHighlighted;

  readonly label = this.core.label;

  /**
   * `CngxAdItemHandle` hook: toggles `checked`, no-op while disabled. The surrounding
   * active-descendant runs it inside `activateCurrent()` for click, Enter and Space.
   */
  readonly onActivate = this.core.onActivate;

  constructor() {
    injectMenuItemIndicator(this.checked, CNGX_ICON_CHECK);
  }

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
