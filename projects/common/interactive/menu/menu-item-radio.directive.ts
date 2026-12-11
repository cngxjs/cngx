import { computed, Directive, inject, input } from '@angular/core';

import { CNGX_AD_ITEM, type CngxAdItemHandle } from '@cngx/common/a11y';
import { CNGX_ICON_DOT, CngxRuntimeError } from '@cngx/utils';

import { injectMenuItemCore } from './menu-item-core';
import { injectMenuItemIndicator } from './menu-item-indicator';
import { CNGX_MENU_RADIO_GROUP, type CngxMenuRadioGroup } from './menu-radio-controller';

/**
 * Radio-style menu item (`role="menuitemradio"`). Mutual exclusion is scoped
 * to the enclosing `CngxMenuGroup` - only one radio per group is checked at
 * a time. Activation (click, Enter or Space) selects it; inside a menu
 * trigger, click and Space keep the menu open and Enter closes it.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-radio.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemCheckbox, CngxMenuGroup
 * <example-url>/#/common/interactive/menu/checkable/text-formatting-menu</example-url>
 */
@Directive({
  selector: '[cngxMenuItemRadio]',
  exportAs: 'cngxMenuItemRadio',
  standalone: true,
  providers: [{ provide: CNGX_AD_ITEM, useExisting: CngxMenuItemRadio }],
  host: {
    role: 'menuitemradio',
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
export class CngxMenuItemRadio<T = unknown> implements CngxAdItemHandle {
  /**
   * Required value this radio represents. The item is checked while the enclosing
   * `CngxMenuGroup` `selectedValue` is identical (`Object.is`) to it, and activation selects it.
   */
  readonly value = input.required<T>();
  /**
   * Disables the item. A click then announces the menu's `itemDisabled` phrase and does not
   * change the group selection, pointer enter no longer highlights, and the host gets
   * `aria-disabled` and the `cngx-menu-item--disabled` class. Defaults to `false`.
   */
  readonly disabled = input<boolean>(false);
  /**
   * Binds as `[label]`. Explicit label that `label()` returns for the active-descendant;
   * when unset, `label()` falls back to the host's live text without the icon, kbd and
   * suffix slots.
   */
  readonly labelInput = input<string | undefined>(undefined, { alias: 'label' });

  private readonly group = injectMenuRadioGroup();

  private readonly core = injectMenuItemCore<T>({
    value: this.value,
    disabled: this.disabled,
    labelInput: this.labelInput,
    onActivate: () => this.group.select(this.value()),
  });

  readonly id = this.core.id;

  readonly isHighlighted = this.core.isHighlighted;

  /** Whether this radio is the currently selected value in its group. */
  readonly checked = computed<boolean>(() => Object.is(this.group.selectedValue(), this.value()));
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `checked` walks its producer list.
  protected readonly ariaChecked = computed<boolean>(() => this.checked());
  // Same reason for `disabled`.
  protected readonly ariaDisabledAttr = computed<true | null>(() => this.disabled() || null);

  readonly label = this.core.label;

  /**
   * `CngxAdItemHandle` hook: selects this radio in its group, no-op while disabled. The
   * surrounding active-descendant runs it inside `activateCurrent()` for click, Enter and
   * Space.
   */
  readonly onActivate = this.core.onActivate;

  constructor() {
    injectMenuItemIndicator(this.checked, CNGX_ICON_DOT);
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

function injectMenuRadioGroup(): CngxMenuRadioGroup<unknown> {
  const group = inject(CNGX_MENU_RADIO_GROUP, { optional: true });
  if (!group) {
    throw new CngxRuntimeError(
      'CNGX1057',
      typeof ngDevMode !== 'undefined' &&
        ngDevMode &&
        '[cngxMenuItemRadio] must be placed inside an element with [cngxMenuGroup].',
    );
  }
  return group;
}
