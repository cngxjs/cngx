import { computed, ElementRef, inject, type Signal } from '@angular/core';

import { CngxActiveDescendant } from '@cngx/common/a11y';
import { coerceSignal, nextUid } from '@cngx/core/utils';
import { cngxDevWarn } from '@cngx/utils';

import {
  CNGX_HOVER_INTENT_ENTER_OWNER,
  CngxHoverIntent,
} from '../hover-intent/hover-intent.directive';
import { injectPointerGate } from '../internal/pointer-gate';
import { injectHostTextLabel } from '../internal/host-text-label';
import { CNGX_MENU_ANNOUNCER_FACTORY } from './menu-announcer';
import { injectMenuConfig } from './menu-config';

// Slot directives (`menu-item-slot.directives.ts`), the menu indicator
// (`menu-item-indicator.ts`) and the organism check gutter: chrome, not name.
const MENU_ITEM_CHROME_SELECTOR =
  '.cngx-menu-item__icon, .cngx-menu-item__kbd, .cngx-menu-item__suffix, ' +
  '.cngx-menu-item__indicator, .cngx-menu-item__check';

/**
 * Options for {@link injectMenuItemCore}.
 */
export interface CngxMenuItemCoreOptions<T = unknown> {
  /**
   * The item's payload value: what the active-descendant emits on `activated`. It does not
   * locate the item; click and pointer enter highlight the item by its `id`.
   */
  readonly value: Signal<T | undefined>;
  /** Disabled state - gates click activation and pointer highlight. */
  readonly disabled: Signal<boolean>;
  /**
   * Explicit label input; `label()` falls back to the host's live text minus the
   * icon, kbd and suffix slots and the indicator gutters.
   */
  readonly labelInput: Signal<string | undefined>;
  /**
   * Variant activation step (checkbox: toggle `checked`; radio: select in the
   * group; plain item: omitted). Runs from the surrounding
   * `CngxActiveDescendant` inside `activateCurrent()`, before `activated`
   * emits, on every activation path (click, Enter, Space), through the
   * returned `onActivate()` the variant exposes on its `CNGX_AD_ITEM` handle.
   */
  readonly onActivate?: () => void;
}

/**
 * The shared interaction bundle {@link injectMenuItemCore} returns. Menu
 * item variants re-export `id`/`isHighlighted`/`label` (their
 * `CngxAdItemHandle` surface) and delegate their host listeners to the
 * handler pair.
 */
export interface CngxMenuItemCore {
  /** Stable unique item id used for `aria-activedescendant` targeting. */
  readonly id: string;
  /** `true` while the surrounding active-descendant highlights this item. */
  readonly isHighlighted: Signal<boolean>;
  /**
   * Live label: the explicit input wins; otherwise the host's trimmed text without
   * the icon, kbd and suffix slots and the indicator gutters, re-read after every
   * text change (an interpolation, a language flip).
   */
  readonly label: Signal<string>;
  /** Bind to the host's `(click)` listener. */
  handleClick(): void;
  /**
   * Bind to the host's `(pointerenter)` listener. Highlights the item once the
   * pointer has moved since the item appeared and since the last key press; an
   * item that appears under a resting pointer stays unhighlighted until the
   * pointer moves over it.
   */
  handlePointerEnter(): void;
  /**
   * Bind to the host's `(mousedown)` listener. Keeps DOM focus on the menu: the press's
   * focus default is prevented, and a bare menu pressed while focus sits outside every
   * menu takes focus itself.
   */
  handleMouseDown(event: MouseEvent): void;
  /**
   * The variant's activation step, gated on `disabled()` (a disabled item
   * highlighted by keyboard while `skipDisabled` is off never toggles).
   * Expose it as `onActivate` on the variant's `CNGX_AD_ITEM` handle; the
   * active-descendant calls it inside `activateCurrent()`.
   */
  readonly onActivate: () => void;
}

/**
 * Shared interaction core of the three menu item variants
 * (`CngxMenuItem`, `CngxMenuItemCheckbox`, `CngxMenuItemRadio`) -
 * previously a tripled block. Owns the AD registration surface
 * (`id`, `isHighlighted`, `label`), the disabled-aware click handler with
 * the announcer's `itemDisabled` phrase, and the pointer-highlight
 * handler; only the activation step stays per-variant via `onActivate`.
 *
 * Call from a field initializer (injection context required - the core
 * injects `ElementRef`, the optional surrounding `CngxActiveDescendant`,
 * the announcer factory, and the menu config). Interaction contract,
 * preserved verbatim from the variants: a disabled click announces and
 * stops; without a surrounding active-descendant a click is a complete
 * no-op; on the AD path a click highlights the item by its `id` and calls
 * `activateCurrent()`, which runs the variant's `onActivate` hook before
 * `activated` emits (the same path Enter and Space take).
 *
 * On a submenu item (`CngxMenuItemSubmenu` on the same element) the core also
 * starts the composed `CngxHoverIntent` dwell from the pointer-gated
 * highlight; on any other item a `CngxHoverIntent` keeps its own listeners.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-item-core.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItem, CngxMenuItemCheckbox, CngxMenuItemRadio, CngxMenu
 */
export function injectMenuItemCore<T = unknown>(
  options: CngxMenuItemCoreOptions<T>,
): CngxMenuItemCore {
  const elementRef = inject(ElementRef<HTMLElement>);
  const ad = inject(CngxActiveDescendant, { optional: true });
  if (typeof ngDevMode !== 'undefined' && ngDevMode && !ad) {
    cngxDevWarn(
      'CNGX1058',
      'injectMenuItemCore(): the menu item has no surrounding [cngxMenu], so a click does ' +
        'nothing. Place the item inside an element with [cngxMenu].',
    );
  }
  const announcer = inject(CNGX_MENU_ANNOUNCER_FACTORY)();
  const ariaLabels = coerceSignal(injectMenuConfig().ariaLabels);

  const id = nextUid('cngx-menu-item');

  // A menu AD is never virtual (window offset 0), so the index into
  // `resolvedItems()` is the absolute index `highlightByIndex` expects.
  const highlightSelf = (): boolean => {
    if (!ad) {
      return false;
    }
    const index = ad.resolvedItems().findIndex((it) => it.id === id);
    if (index < 0) {
      return false;
    }
    ad.highlightByIndex(index);
    return true;
  };
  // A submenu item's hover intent starts with the highlight, so an armed
  // `pointerenter` and the arming `pointermove` both start the dwell and a
  // disarmed enter starts nothing. Fed only where the item owns the enter
  // (`CNGX_HOVER_INTENT_ENTER_OWNER`): a consumer's own `cngxHoverIntent` on a
  // plain item keeps its single host listener.
  const intent = inject(CNGX_HOVER_INTENT_ENTER_OWNER, { self: true, optional: true })
    ? inject(CngxHoverIntent, { self: true, optional: true })
    : null;
  const pointerGate = injectPointerGate(options.disabled, () => {
    highlightSelf();
    intent?.notifyEnter();
  });

  return {
    id,
    isHighlighted: computed<boolean>(() => ad?.activeId() === id),
    label: injectHostTextLabel({
      labelInput: options.labelInput,
      skipSelector: MENU_ITEM_CHROME_SELECTOR,
    }),
    handleClick(): void {
      if (options.disabled()) {
        announcer.announce(ariaLabels().itemDisabled);
        return;
      }
      if (!ad || !highlightSelf()) {
        return;
      }
      ad.activateCurrent();
    },
    handlePointerEnter(): void {
      if (options.disabled()) {
        return;
      }
      pointerGate.enter();
    },
    // The focus default would move DOM focus onto the `li` (tabindex -1) and
    // off the menu that owns `aria-activedescendant`. A press inside an open
    // submenu leaves focus on the root menu (`menu-accepted-debt.md` §18).
    handleMouseDown(event: MouseEvent): void {
      event.preventDefault();
      const host = elementRef.nativeElement as HTMLElement;
      const active = host.ownerDocument.activeElement;
      if (active?.closest('[role="menu"]')) {
        return;
      }
      const menu = host.closest<HTMLElement>('[role="menu"]');
      if (!menu?.hasAttribute('tabindex') || menu.tabIndex < 0) {
        return;
      }
      menu.focus({ preventScroll: true });
    },
    onActivate: (): void => {
      if (options.disabled()) {
        return;
      }
      options.onActivate?.();
    },
  };
}
