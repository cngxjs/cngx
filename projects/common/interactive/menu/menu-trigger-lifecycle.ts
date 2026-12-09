import { type Signal } from '@angular/core';
import { resolveInlineArrowKey, type CngxDirection } from '@cngx/core';
import { isUnclaimedFocus } from '@cngx/core/utils';

import {
  createMenuTriggerDismissBinding,
  type CngxMenuDismissHandlerFactory,
  type CngxMenuDismissPopoverRef,
  type CngxMenuDismissSource,
} from './dismiss-handler';
import type { CngxMenuConfig } from './menu-config';
import { deepActiveElement, type CngxMenuFocusStack } from './menu-focus-stack';
import type { CngxMenuHost } from './menu-host.token';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';

/**
 * Keys a keydown on the trigger host routes to the innermost menu while a
 * submenu is open (the window before focus lands, or a host that forwards
 * keys). Keys from inside the chain are left to the focused menu's own
 * `CngxActiveDescendant`; only the submenu keys are routed from there.
 */
const SUBMENU_ROUTED_KEYS: ReadonlySet<string> = new Set([
  'Escape',
  'ArrowDown',
  'ArrowUp',
  'Home',
  'End',
  'Enter',
  ' ',
]);

/**
 * `true` for a Ctrl / Cmd / Alt combo. Menu triggers never hijack browser or
 * app shortcuts; Shift stays allowed.
 */
export function isMenuShortcutCombo(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey || event.altKey;
}

/** Item roles whose activation changes state without closing the menu. */
const CHECKABLE_ROLES: ReadonlySet<string> = new Set(['menuitemcheckbox', 'menuitemradio']);

/**
 * What an item activation does to the open menu chain.
 *
 * @internal
 */
export type CngxMenuActivationRoute =
  | { readonly kind: 'open-submenu'; readonly submenu: CngxMenuSubmenuLike }
  | { readonly kind: 'keep-open' }
  | { readonly kind: 'close-all' };

/** Input of {@link resolveMenuActivation}. @internal */
export interface CngxMenuActivationInput {
  /** Menu whose active item was activated. */
  readonly menu: CngxMenuHost;
  /** ARIA `role` of the active item element, `null` when it is not found. */
  readonly activeRole: string | null;
  /** Key that activated the item, `null` for a pointer or programmatic activation. */
  readonly key: string | null;
}

/**
 * The one activation decision of every menu shell (WAI-ARIA APG Menu): a
 * submenu parent opens its submenu, a `menuitemcheckbox` / `menuitemradio`
 * stays open on click and Space and closes on Enter, every other item closes
 * the whole chain. An inert submenu brain (`inner === null`, the context-menu
 * organism's leaf items) is a leaf.
 *
 * @internal
 */
export function resolveMenuActivation({
  menu,
  activeRole,
  key,
}: CngxMenuActivationInput): CngxMenuActivationRoute {
  const activeId = menu.ad.activeId();
  const submenu = activeId
    ? menu.submenuItems().find((s) => s.id === activeId && s.inner !== null)
    : undefined;
  if (submenu) {
    return { kind: 'open-submenu', submenu };
  }
  if (activeRole !== null && CHECKABLE_ROLES.has(activeRole) && key !== 'Enter') {
    return { kind: 'keep-open' };
  }
  return { kind: 'close-all' };
}

/** Dependencies for {@link createMenuTriggerLifecycle}. */
export interface CngxMenuTriggerLifecycleDeps {
  /** Root menu of the trigger. */
  readonly menu: () => CngxMenuHost;
  /** Popover that wraps the root menu. */
  readonly popover: () => CngxMenuDismissPopoverRef;
  /** Trigger host element - the dismiss filter and the focus-out target. */
  readonly hostElement: HTMLElement;
  /** Menu config supplying the dismissal toggles. */
  readonly menuConfig: CngxMenuConfig;
  /** Dismiss-handler factory (from `CNGX_MENU_DISMISS_HANDLER_FACTORY`). */
  readonly dismissFactory: CngxMenuDismissHandlerFactory;
  /** Submenu focus-stack model (from `CNGX_MENU_FOCUS_STACK_FACTORY`). */
  readonly focusStack: CngxMenuFocusStack;
  /** Writing direction - resolves the physical arrow to its inline intent. */
  readonly direction: Signal<CngxDirection>;
  /** Runs after a dismissal source closed the menu (announcer hook). */
  readonly onDismiss?: (source: CngxMenuDismissSource) => void;
}

/**
 * Open / close / key-routing lifecycle shared by `CngxMenuTrigger` and the
 * context-menu trigger core, so both triggers run one focus model (WAI-ARIA
 * APG Menu Button): focus moves into the root menu a microtask after open and
 * into each submenu as a keyboard or activation open pushes it (a hover open
 * leaves it on the parent). The focused menu's own `CngxActiveDescendant`
 * owns navigation, activation and typeahead; ArrowLeft / Escape return focus
 * to the parent level.
 *
 * Propagation rule for keys from inside the open chain (one `document`
 * capture listener): only ArrowRight / ArrowLeft and, with a submenu open,
 * Escape are routed. The arrows keep propagating, since a vertical menu
 * ignores them; only a `horizontal` focused menu has them stopped. A routed
 * submenu Escape is stopped, so the popover's global Escape never hides a
 * submenu past the stack.
 *
 * @internal
 */
export interface CngxMenuTriggerLifecycle {
  /** The dismissal source that closed the menu most recently. */
  readonly lastDismissSource: Signal<CngxMenuDismissSource | null>;
  /**
   * Open branch: capture the pre-open focus, install the dismiss listeners
   * and the chain's `document` capture keydown, and schedule the focus move into the
   * root menu. Idempotent within one open cycle.
   */
  open(): void;
  /**
   * Close branch: hand the closing source to the focus stack's
   * `settleFocus`, which owns the restore-or-discard policy, then remove the
   * listeners, cancel a pending focus move and clear the submenu chain
   * (settle first: the outside-click rule reads the open chain). Focus settles
   * only when an open cycle is active, so the caller's mount-time
   * `isOpen() === false` run settles nothing. The teardown half always runs:
   * a submenu can be pushed by a routed key before the `isOpen` effect ran
   * `open()`, and the next open must still start from the root.
   */
  close(): void;
  /**
   * Relinquish an open without settling focus (shared-panel handoff): the
   * new owner holds focus, so the saved focus is discarded.
   */
  standDown(): void;
  /**
   * Open-state key routing for a keydown that reached the trigger host
   * (the microtask window before focus lands in the menu, or a host that
   * forwards keys). Keys that originate inside the open menu chain are left
   * to the chain's `document` capture listener, which saw them first.
   */
  routeHostKey(event: KeyboardEvent): void;
  /**
   * Route an item activation of `menu` (any menu of the open chain) through
   * {@link resolveMenuActivation}: open the submenu, keep the chain open, or
   * close it. Reads the key from `menu.ad.activationKey()`, so it runs from
   * an `activated` listener.
   */
  routeActivation(menu: CngxMenuHost): void;
  /** Teardown. */
  destroy(): void;
}

// The node the key was pressed on. A `document` listener sees a key from
// inside a shadow root retargeted to the shadow host.
const composedTarget = (event: Event): EventTarget | null =>
  event.composedPath()[0] ?? event.target;

/**
 * Build a {@link CngxMenuTriggerLifecycle}. Pure factory - the caller
 * injects the collaborators and drives `open` / `close` from its `isOpen`
 * effect (inside `untracked`).
 *
 * @internal
 */
export function createMenuTriggerLifecycle(
  deps: CngxMenuTriggerLifecycleDeps,
): CngxMenuTriggerLifecycle {
  const { focusStack } = deps;

  // Chain containment for the dismiss binding and the key listener: root
  // popover, root menu, every stacked menu and the panels of the open submenu
  // companions (a panel is a DOM sibling of the root popover and can hold more
  // than its inner menu).
  const menuChainContains = (node: Node): boolean =>
    deps.popover().elementRef.nativeElement.contains(node) ||
    [deps.menu(), ...focusStack.stack()].some(
      (m) =>
        m.contains(node) ||
        m.submenuItems().some((s) => s.isOpen() && (s.contains?.(node) ?? false)),
    );

  const dismissBinding = createMenuTriggerDismissBinding({
    popover: () => deps.popover(),
    hostElement: deps.hostElement,
    menuConfig: deps.menuConfig,
    factory: deps.dismissFactory,
    menuChainContains,
    // Read at the keystroke, before the chain listener pops a submenu: the
    // binding's capture listeners are attached first in open().
    escapeClosesMenu: () =>
      focusStack.stack().length === 0 && deps.popover().escapeEnabled?.() !== false,
    onDismiss: (source) => deps.onDismiss?.(source),
  });

  // Bumped on every close / destroy so a focus move queued by an earlier
  // open never lands after the menu closed or the trigger was destroyed.
  let focusTicket = 0;
  let destroyed = false;
  // Set by open(), cleared by close / standDown / destroy: settleFocus runs
  // only when an open cycle actually ends.
  let cycleOpen = false;

  const scheduleMenuFocus = (): void => {
    const ticket = ++focusTicket;
    // One microtask lets showPopover()'s top-layer mutation settle first.
    // A context-menu shell calls open() twice (openAt and its isOpen effect);
    // a submenu focused in between keeps focus.
    queueMicrotask(() => {
      if (ticket !== focusTicket || destroyed || !deps.popover().isVisible()) {
        return;
      }
      const active = deepActiveElement(deps.hostElement.ownerDocument);
      if (focusStack.stack().some((m) => m.contains(active))) {
        return;
      }
      deps.menu().focus();
    });
  };

  // The innermost chain menu that holds `target`; the effective menu when only
  // a popover wrapper does. After a hover open the stack top is the hovered
  // submenu while focus is still on its parent, so the keys act on the
  // focused level, not on the stack top.
  const focusedChainMenu = (target: EventTarget | null): CngxMenuHost => {
    if (target instanceof Node) {
      const chain = [deps.menu(), ...focusStack.stack()];
      for (let i = chain.length - 1; i >= 0; i--) {
        if (chain[i].contains(target)) {
          return chain[i];
        }
      }
    }
    return focusStack.effectiveMenu();
  };

  // A key from inside the chain: the focused menu's own CngxActiveDescendant
  // navigates, activates and runs typeahead. Only the submenu keys and, with a
  // submenu open, Escape are routed. `stopPropagation` at the `document`
  // capture node keeps a horizontal menu's AD from stepping on the arrows; it
  // does not cancel other `document` capture listeners.
  const routeChainKey = (event: KeyboardEvent, logical: string, target: EventTarget): void => {
    const submenuKey = logical === 'ArrowRight' || logical === 'ArrowLeft';
    const submenuEscape = logical === 'Escape' && focusStack.stack().length > 0;
    if (!submenuKey && !submenuEscape) {
      return;
    }
    const menu = focusedChainMenu(target);
    if (submenuKey && menu.ad.orientation() === 'horizontal') {
      event.stopPropagation();
    }
    switch (logical) {
      case 'Escape':
        focusStack.handleEscape(event, menu);
        return;
      case 'ArrowRight':
        focusStack.handleArrowRight(menu, event);
        return;
      case 'ArrowLeft':
        focusStack.handleArrowLeft(menu, event);
        return;
    }
  };

  // A key that reached the trigger host: routed to the innermost menu.
  const routeHostKeyTo = (event: KeyboardEvent, logical: string): void => {
    const submenuKey = logical === 'ArrowRight' || logical === 'ArrowLeft';
    const submenuOpen = focusStack.stack().length > 0;
    if (!submenuKey) {
      if (!SUBMENU_ROUTED_KEYS.has(logical)) {
        return;
      }
      // Root Escape stays with CngxPopover, which owns closeOnEscape.
      if (logical === 'Escape' && !submenuOpen) {
        return;
      }
    }
    const menu = focusStack.effectiveMenu();
    const ad = menu.ad;
    switch (logical) {
      case 'Escape':
        focusStack.handleEscape(event);
        return;
      case 'ArrowDown':
        event.preventDefault();
        ad.highlightNext();
        return;
      case 'ArrowUp':
        event.preventDefault();
        ad.highlightPrev();
        return;
      case 'Home':
        event.preventDefault();
        ad.highlightFirst();
        return;
      case 'End':
        event.preventDefault();
        ad.highlightLast();
        return;
      case 'ArrowRight':
        focusStack.handleArrowRight(menu, event);
        return;
      case 'ArrowLeft':
        focusStack.handleArrowLeft(menu, event);
        return;
      case ' ':
        // Space extends a running typeahead term of the effective menu.
        if (ad.typeahead() && ad.typeaheadActive()) {
          event.preventDefault();
          ad.typeaheadChar(' ');
          return;
        }
        focusStack.handleActivation(menu, event);
        return;
      case 'Enter':
        focusStack.handleActivation(menu, event);
        return;
    }
  };

  const route = (event: KeyboardEvent, chainTarget: EventTarget | null): void => {
    // A key an inner handler already took must not act a second time.
    if (event.defaultPrevented || isMenuShortcutCombo(event)) {
      return;
    }
    const logical = resolveInlineArrowKey(event.key, deps.direction());
    if (chainTarget !== null) {
      routeChainKey(event, logical, chainTarget);
      return;
    }
    routeHostKeyTo(event, logical);
  };

  // Shadow-DOM safe: the items live in the host's tree. A detached host
  // (unit test) is its own root node, so fall back to its document.
  const roleOf = (id: string | null): string | null => {
    if (!id) {
      return null;
    }
    const root = deps.hostElement.getRootNode();
    const el =
      'getElementById' in root
        ? (root as Document | ShadowRoot).getElementById(id)
        : deps.hostElement.ownerDocument.getElementById(id);
    return el?.getAttribute('role') ?? null;
  };

  // One `document` capture listener reaches every chain level, submenu
  // popovers included (DOM siblings of the root popover), with no per-level
  // bookkeeping. Installed after the dismiss binding's capture listeners, so
  // the Escape intent check sees the stack before a routed pop. An Escape
  // while focus fell to <body> (a click on non-focusable panel padding) is
  // routed too: otherwise the popover's global Escape hides the submenu past
  // the stack.
  let keydownDoc: Document | null = null;
  // The last keydown routed from the chain: a host that forwards keys (the
  // context-menu organism panels) hands the same event to routeHostKey after
  // the routing already mutated the chain.
  let lastChainKeyEvent: KeyboardEvent | null = null;

  const onChainKeydown = (event: KeyboardEvent): void => {
    const doc = deps.hostElement.ownerDocument;
    const target = composedTarget(event);
    const inChain = target instanceof Node && menuChainContains(target);
    const strandedEscape =
      event.key === 'Escape' && focusStack.stack().length > 0 && isUnclaimedFocus(target, doc);
    if (!inChain && !strandedEscape) {
      return;
    }
    lastChainKeyEvent = event;
    route(event, target ?? doc);
  };

  const attachKeydown = (): void => {
    if (keydownDoc !== null) {
      return;
    }
    keydownDoc = deps.hostElement.ownerDocument;
    keydownDoc.addEventListener('keydown', onChainKeydown, true);
  };

  const detachKeydown = (): void => {
    keydownDoc?.removeEventListener('keydown', onChainKeydown, true);
    keydownDoc = null;
    lastChainKeyEvent = null;
  };

  // The close event of the popover, subscribed once per popover reference and
  // kept across open cycles: every close, whichever path took it, drops the
  // highlight in the subscription callback, so an open gesture stored while
  // the menu had no items never lands on a closed menu.
  type ClosedOutput = NonNullable<CngxMenuDismissPopoverRef['closed']>;
  let closedSource: ClosedOutput | null = null;
  let closedSubscription: { unsubscribe(): void } | null = null;

  const attachClosed = (): void => {
    const closed = deps.popover().closed ?? null;
    if (closed === closedSource) {
      return;
    }
    detachClosed();
    closedSource = closed;
    closedSubscription = closed?.subscribe(() => deps.menu().ad.resetHighlight()) ?? null;
  };

  const detachClosed = (): void => {
    closedSubscription?.unsubscribe();
    closedSubscription = null;
    closedSource = null;
  };

  const release = (): void => {
    focusTicket++;
    dismissBinding.detach();
    detachKeydown();
    focusStack.reset();
  };

  return {
    lastDismissSource: dismissBinding.lastSource,
    open(): void {
      cycleOpen = true;
      focusStack.captureFocus(deps.hostElement);
      dismissBinding.attach();
      attachKeydown();
      attachClosed();
      scheduleMenuFocus();
    },
    close(): void {
      // Settle before release(): the outside-click rule snapshots the submenu
      // chain, which release() resets. release() still bumps focusTicket
      // synchronously, so a queued open focus cannot land.
      if (cycleOpen) {
        cycleOpen = false;
        focusStack.settleFocus(dismissBinding.closedBy());
      }
      release();
    },
    standDown(): void {
      cycleOpen = false;
      release();
      focusStack.discardFocus();
    },
    routeHostKey(event: KeyboardEvent): void {
      // A key at the trigger host comes from the host's own tree, so
      // `event.target` needs no composed path here.
      if (
        event === lastChainKeyEvent ||
        (event.target instanceof Node && menuChainContains(event.target))
      ) {
        return;
      }
      route(event, null);
    },
    routeActivation(menu: CngxMenuHost): void {
      const decision = resolveMenuActivation({
        menu,
        activeRole: roleOf(menu.ad.activeId()),
        key: menu.ad.activationKey(),
      });
      switch (decision.kind) {
        case 'open-submenu':
          focusStack.openSubmenuFor(decision.submenu);
          return;
        case 'keep-open':
          return;
        case 'close-all':
          focusStack.closeAll();
          return;
      }
    },
    destroy(): void {
      destroyed = true;
      cycleOpen = false;
      focusTicket++;
      dismissBinding.detach();
      detachKeydown();
      detachClosed();
    },
  };
}
