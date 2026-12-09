import { DOCUMENT } from '@angular/common';
import {
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  HostAttributeToken,
  inject,
  input,
  untracked,
} from '@angular/core';
import { injectDirection } from '@cngx/core';

import {
  createContextMenuTriggerCore,
  type CngxContextMenuTriggerPopoverRef,
} from './context-menu-trigger-core';
import { CNGX_MENU_DISMISS_HANDLER_FACTORY } from './dismiss-handler';
import { CNGX_MENU_ANNOUNCER_FACTORY } from './menu-announcer';
import { injectMenuConfig } from './menu-config';
import {
  CNGX_MENU_FOCUS_STACK_FACTORY,
  connectMenuActivationRouting,
  connectSubmenuHoverToFocusStack,
} from './menu-focus-stack';
import type { CngxMenuHost } from './menu-host.token';
import { CNGX_MENU_NAV_STRATEGY } from './menu-nav-strategy';

/** Roles that allow `aria-haspopup` (ARIA 1.2, used in plus inherited into). */
const HASPOPUP_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
  'combobox',
  'gridcell',
  'link',
  'menuitem',
  'slider',
  'tab',
  'textbox',
  'treeitem',
  'columnheader',
  'menuitemcheckbox',
  'menuitemradio',
  'rowheader',
  'searchbox',
]);

/** Roles that allow `aria-expanded` (ARIA 1.2, used in plus inherited into). */
const EXPANDED_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
  'checkbox',
  'combobox',
  'gridcell',
  'link',
  'listbox',
  'menuitem',
  'row',
  'rowheader',
  'tab',
  'treeitem',
  'columnheader',
  'menuitemcheckbox',
  'menuitemradio',
  'switch',
]);

const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(['text', 'email', 'tel', 'url']);
const BUTTON_INPUT_TYPES: ReadonlySet<string> = new Set(['button', 'submit', 'reset', 'image']);

/**
 * Role of a context-menu target: the first token of a static `role`, else the
 * implicit role of a native host (HTML-AAM), else `null`.
 */
function contextMenuHostRole(element: HTMLElement, role: string | null): string | null {
  const explicit = role?.trim().split(/\s+/)[0]?.toLowerCase();
  if (explicit) {
    return explicit;
  }
  const tag = element.tagName.toLowerCase();
  if (tag === 'button') {
    return 'button';
  }
  if (tag === 'a') {
    return element.hasAttribute('href') ? 'link' : null;
  }
  if (tag === 'textarea') {
    return 'textbox';
  }
  if (tag !== 'input') {
    return null;
  }
  const type = (element.getAttribute('type') ?? 'text').toLowerCase();
  const hasList = element.hasAttribute('list');
  if (TEXT_INPUT_TYPES.has(type)) {
    return hasList ? 'combobox' : 'textbox';
  }
  if (type === 'search') {
    return hasList ? 'combobox' : 'searchbox';
  }
  if (BUTTON_INPUT_TYPES.has(type)) {
    return 'button';
  }
  if (type === 'range') {
    return 'slider';
  }
  if (type === 'checkbox') {
    return 'checkbox';
  }
  return null;
}

/**
 * Opens a `CngxMenu`-bearing popover at pointer coordinates in response to
 * `contextmenu` (right-click) or `Shift+F10` (keyboard equivalent).
 *
 * Two inputs:
 * - `cngxContextMenuTrigger`: the `CngxMenu` (or any `CngxMenuHost`) the
 *   popover wraps.
 * - `popover`: the `CngxPopover` panel containing the menu. Must be marked
 *   `[exclusive]="true"` (default) so that opening this menu light-dismisses
 *   any other popover.
 *
 * A thin shell over {@link createContextMenuTriggerCore}: the core owns the
 * `contextmenu` / `Shift+F10` handling, the transient pointer anchor, the
 * dismiss binding, and focus save/restore, so `CngxContextMenuFor`
 * (`@cngx/ui/context-menu`) can reuse the same implementation without
 * inheritance. This directive supplies no `resolveOpen` seam, so it keeps
 * the always-open, always-`preventDefault` behaviour.
 *
 * Anchoring uses a transient zero-size DOM element positioned at the
 * pointer coords, installed via the popover's `setAnchorElement` - virtual
 * `getBoundingClientRect` objects are not yet supported as anchors, so
 * the transient div is the workaround.
 *
 * Touch-driven opening via long-press is deliberately out of scope for the
 * initial commit; consumers can compose `CngxLongPress` against the same
 * popover anchor pattern as a follow-up.
 *
 * ### Activation
 *
 * Item activation runs the same routing as `CngxMenuTrigger`: a plain item
 * closes the whole menu chain, a submenu parent opens its submenu, and a
 * `menuitemcheckbox` / `menuitemradio` stays open on click and Space and
 * closes on Enter. An `(itemActivated)` handler runs the action only; it
 * does not hide the popover.
 *
 * ### Dismissal
 *
 * Five sources close the menu by default: `Escape`, `pointerdown` outside
 * the trigger and the open menu chain, window `blur`, document
 * `pointercancel`, and focus leaving the target and the open menu chain
 * (`'focus-out'`, which leaves focus where it went). An outside click
 * leaves focus on the control it focused; every other source restores
 * focus to the target. Window `scroll` is opt-in via
 * {@link withDismissOnScroll}. Touch users get backdrop dismissal through
 * the same `pointerdown` listener - no ESC dependency.
 * The source that closed the menu, the first of its open cycle, is readable
 * through {@link lastDismissSource}.
 *
 * Override individual sources at app root with `withDismissOnOutsideClick`,
 * `withDismissOnScroll`, `withDismissOnBlur`, `withDismissOnFocusOut`, or
 * swap the whole handler via
 * {@link CNGX_MENU_DISMISS_HANDLER_FACTORY}.
 *
 * ### ARIA on the target
 *
 * The target writes only what its role allows (ARIA 1.2): `aria-haspopup="menu"`
 * on a role that takes it (`button`, `link`, `treeitem`, `textbox`, ...),
 * `aria-expanded` on a role that takes that (`button`, `link`, `treeitem`,
 * `checkbox`, `switch`, ...), and, while open, `aria-controls` naming the
 * `role="menu"` element on a host that carries `aria-haspopup`. The role is the
 * first token of a static `role` attribute, else the implicit role of a native
 * `<button>`, `<a href>`, `<textarea>` or `<input>`. A role-less zone (a plain
 * `<div>`) gets none of the three. A bound `[attr.role]` is not seen: the role
 * is read once at construction.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/context-menu-trigger.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenu, CngxMenuTrigger, CngxPopover
 * <example-url>/#/common/interactive/context-menu/right-click-target-zone</example-url>
 * <example-url>/#/common/interactive/context-menu/scroll-dismisses-menu</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxContextMenuTrigger]',
  exportAs: 'cngxContextMenuTrigger',
  standalone: true,
  host: {
    '[attr.aria-haspopup]': 'haspopupAllowed ? "menu" : null',
    '[attr.aria-expanded]': 'expandedAllowed ? isOpen() : null',
    '[attr.aria-controls]': 'haspopupAllowed && isOpen() ? menu().id() : null',
    '(contextmenu)': 'handleContextMenu($event)',
    '(keydown)': 'handleKeydown($event)',
  },
})
export class CngxContextMenuTrigger {
  /** Menu controlled by this trigger. */
  readonly menu = input.required<CngxMenuHost>({ alias: 'cngxContextMenuTrigger' });
  /** Popover that wraps the menu panel. */
  readonly popover = input.required<CngxContextMenuTriggerPopoverRef>();

  /** Mirrors `popover.isVisible()`. */
  readonly isOpen = computed<boolean>(() => this.popover().isVisible());

  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly hostRole = contextMenuHostRole(
    this.hostElement,
    inject(new HostAttributeToken('role'), { optional: true }),
  );
  /** Whether the host role allows `aria-haspopup` (and so `aria-controls`). */
  protected readonly haspopupAllowed = this.hostRole !== null && HASPOPUP_ROLES.has(this.hostRole);
  /** Whether the host role allows `aria-expanded`. */
  protected readonly expandedAllowed = this.hostRole !== null && EXPANDED_ROLES.has(this.hostRole);

  private readonly core = createContextMenuTriggerCore({
    menu: () => this.menu(),
    popover: () => this.popover(),
    hostElement: this.hostElement,
    document: inject(DOCUMENT),
    menuConfig: injectMenuConfig(),
    dismissFactory: inject(CNGX_MENU_DISMISS_HANDLER_FACTORY),
    announcer: inject(CNGX_MENU_ANNOUNCER_FACTORY)(),
    nav: inject(CNGX_MENU_NAV_STRATEGY),
    direction: injectDirection(),
    focusStackFactory: inject(CNGX_MENU_FOCUS_STACK_FACTORY),
  });

  /**
   * The dismissal source that closed the menu most recently. `null`
   * before the first close. Surface for demos, telemetry, and audit
   * sinks - reads which path fired without re-installing listeners.
   */
  readonly lastDismissSource = this.core.lastDismissSource;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.core.destroy());
    effect(() => {
      // A close before this flush leaves `isOpen` unchanged; the cycle count re-runs the close branch.
      this.core.openCycle();
      const open = this.isOpen();
      untracked(() => this.core.syncOpenState(open));
    });
    // Hover routing: route submenu hover-intent edges through the core's
    // focus stack, same primitives as keyboard/click (see CngxMenuTrigger).
    connectSubmenuHoverToFocusStack({
      focusStack: this.core.focusStack,
      rootMenu: () => this.menu(),
      rootOpen: () => this.isOpen(),
    });
    // Click, Enter and Space on any menu of the open chain route through the
    // shared activation routing (see CngxMenuTrigger). A leaf close settles
    // through the isOpen effect above (menu-accepted-debt §22).
    connectMenuActivationRouting({
      rootMenu: () => this.menu(),
      focusStack: this.core.focusStack,
      route: (menu) => this.core.routeActivation(menu),
    });
  }

  protected handleContextMenu(event: MouseEvent): void {
    this.core.handleContextMenu(event);
  }

  protected handleKeydown(event: KeyboardEvent): void {
    this.core.handleKeydown(event);
  }
}
