import { effect, InjectionToken, signal, untracked, type Signal } from '@angular/core';

import type { CngxMenuDismissSource } from './dismiss-handler';
import type { CngxMenuHost } from './menu-host.token';
import type { CngxMenuNavStrategy } from './menu-nav-strategy';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';

/**
 * Minimal popover surface the focus stack hides when the outermost menu
 * level closes. Typed structurally to keep `@cngx/common/interactive` free
 * of a `@cngx/common/popover` import (menu-accepted-debt §7).
 */
export interface CngxMenuFocusStackPopoverRef {
  hide(): void;
}

/**
 * Dependencies for {@link createMenuFocusStack}. The caller injects the
 * keyboard policy and `Document` and passes them in, so the factory itself
 * stays pure and swappable via {@link CNGX_MENU_FOCUS_STACK_FACTORY}.
 */
export interface CngxMenuFocusStackDeps {
  /** Root menu host - the bottom of the submenu chain. */
  readonly rootMenu: () => CngxMenuHost;
  /** Popover to hide when the outermost level closes. */
  readonly popover: () => CngxMenuFocusStackPopoverRef;
  /** Keyboard policy consulted on ArrowRight / ArrowLeft. */
  readonly nav: CngxMenuNavStrategy;
  /** Document used to capture the pre-open focus target. */
  readonly document: Document;
}

/**
 * Submenu focus-stack model shared by `CngxMenuTrigger` and the
 * context-menu trigger core. Owns the active submenu chain, the
 * saved-focus slot restored after close, and the W3C APG
 * ArrowRight / ArrowLeft / Escape / activation routing.
 */
export interface CngxMenuFocusStack {
  /** Active submenu chain - empty when only the root menu is open. */
  readonly stack: Signal<readonly CngxMenuHost[]>;
  /** Top-of-stack menu host, or the root when the stack is empty. */
  effectiveMenu(): CngxMenuHost;
  /**
   * The submenu companion of the effective menu's active item, or `undefined`
   * when the active item is a leaf (or nothing is active). The single lookup
   * shared by keyboard, click, and hover activation - callers guard on the
   * result and route it to {@link openSubmenuFor} / {@link noteSubmenuOpened}.
   */
  activeSubmenu(): CngxMenuSubmenuLike | undefined;
  /** Capture the currently focused element (once) for post-close restore. */
  captureFocus(): void;
  /** Restore focus to the captured element after the close DOM settles. */
  restoreFocus(): void;
  /**
   * Drop the captured element without focusing it. For ownership handoffs
   * where another opener now owns focus and a restore would yank it away.
   */
  discardFocus(): void;
  /**
   * Settle focus after the menu closed, given the dismissal source that
   * closed it (`null` for an item activation or a toggle). The default
   * discards the saved focus for `'focus-out'` (focus stays where the user
   * moved it) and restores it for every other source. A custom factory
   * owns this policy per source.
   */
  settleFocus(source: CngxMenuDismissSource | null): void;
  /** Escape: pop the innermost submenu, or hide the popover at the root. */
  handleEscape(event: KeyboardEvent): void;
  /** ArrowRight: open the active item's submenu when the policy allows. */
  handleArrowRight(menu: CngxMenuHost, event: KeyboardEvent): void;
  /** ArrowLeft: pop the current submenu level when one is open. */
  handleArrowLeft(menu: CngxMenuHost, event: KeyboardEvent): void;
  /**
   * Enter/Space: activate the active item of `menu` with the pressed key
   * (`activateCurrent(event.key)`). Opening a submenu, keeping the menu open
   * or closing it is left to the trigger's activation routing, which listens
   * to the `activated` output.
   */
  handleActivation(menu: CngxMenuHost, event: KeyboardEvent): void;
  /**
   * Open a specific submenu through the stack - the single open-only primitive
   * shared by keyboard activation, pointer click, and hover. Delegates to the
   * same private open the ArrowRight path uses: opens the submenu popover
   * (flipping its `aria-expanded`), pushes the inner menu onto the stack, and
   * highlights the inner menu's first item. Idempotent - a no-op when the
   * submenu's inner menu is already on the stack, so repeated activation or
   * hover never double-pushes. Chain-correcting: hover can target a submenu
   * whose parent menu is not the top of the stack (a sibling parent while
   * another branch is open), so any levels above the submenu's parent menu
   * are popped first and the stack stays a strict chain. A no-op on an inert
   * brain (`inner` never resolved - an organism leaf item): there is nothing
   * to open and the open branch must survive a sweep across a leaf row. Also
   * a no-op when the submenu's parent menu is not part of the open chain
   * (its branch was popped since the caller resolved the submenu) - opening
   * there would show an orphaned popover and fork the stack.
   */
  openSubmenuFor(submenu: CngxMenuSubmenuLike): void;
  /**
   * Close a specific submenu through the stack - the close counterpart to
   * {@link openSubmenuFor} shared by hover leave and programmatic close.
   * Pops the stack innermost-first until the submenu's inner menu is off it
   * (closing any open descendants on the way), so keyboard routing falls
   * back to the parent level. When the submenu is not stack-tracked (already
   * popped by a sibling's chain-correcting open) it only ensures the popover
   * is hidden. Idempotent on a closed submenu; a no-op on an inert brain.
   */
  closeSubmenuFor(submenu: CngxMenuSubmenuLike): void;
  /**
   * Record that a submenu is already open, pushing its inner menu onto the
   * stack and highlighting the first item WITHOUT calling `submenu.open()`.
   * Safety net for opens the stack did not perform itself - e.g. the
   * organism's programmatic `openAsSubmenu` seam - so an externally opened
   * submenu is stack-tracked (ArrowLeft / Escape pop it) exactly like a
   * keyboard-opened one, with no risk of re-entering the open path. Hover
   * does not need it: it routes through {@link openSubmenuFor} via
   * `connectSubmenuHoverToFocusStack`, and this call is then an idempotent
   * no-op because the submenu is already on the stack.
   */
  noteSubmenuOpened(submenu: CngxMenuSubmenuLike): void;
  /** Close every open submenu innermost-first, then hide the popover. */
  closeAll(): void;
  /**
   * Close every open submenu innermost-first and clear the stack WITHOUT
   * hiding the root popover. Called on the trigger's close path so a stale
   * submenu chain never survives a non-Escape dismissal (outside-click, blur,
   * scroll): the root popover is already closing, and a reopened menu must
   * start from the root, not a submenu that no longer exists.
   */
  reset(): void;
}

/**
 * Factory that builds a {@link CngxMenuFocusStack} from its dependencies.
 * Matches the token {@link CNGX_MENU_FOCUS_STACK_FACTORY} so consumers can
 * swap the focus-stack model (alternative keyboard pattern, telemetry
 * wrapping, test double) enterprise-wide.
 */
export type CngxMenuFocusStackFactory = (deps: CngxMenuFocusStackDeps) => CngxMenuFocusStack;

/**
 * Default focus-stack implementation. Behaviour matches the W3C APG Menu
 * Button pattern that `CngxMenuTrigger` shipped inline before extraction.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-focus-stack.ts
 * @since 0.3.0
 */
export function createMenuFocusStack(deps: CngxMenuFocusStackDeps): CngxMenuFocusStack {
  const submenuStack = signal<readonly CngxMenuHost[]>([]);
  let savedFocus: HTMLElement | null = null;

  const effectiveMenu = (): CngxMenuHost => {
    const stack = submenuStack();
    return stack.length === 0 ? deps.rootMenu() : stack[stack.length - 1];
  };

  const findSubmenu = (
    menu: CngxMenuHost,
    activeId: string | null,
  ): CngxMenuSubmenuLike | undefined => {
    if (!activeId) {
      return undefined;
    }
    // An inert brain (organism leaf, `inner` never resolves) is no submenu.
    return menu.submenuItems().find((s) => s.id === activeId && s.inner !== null);
  };

  // Push the submenu's inner menu onto the stack and highlight its first item,
  // but only once - the external-open note (organism openAsSubmenu) and the open
  // paths (ArrowRight / click) both funnel here, so the guard keeps a submenu
  // from being pushed or re-highlighted twice. `inner` is null for an inert
  // brain: the context-menu organism applies CngxMenuItemSubmenu to every item,
  // so leaf items register a submenu-less brain whose `inner` never resolves.
  // Skip those - a leaf has no submenu to track.
  const pushIfAbsent = (submenu: CngxMenuSubmenuLike): void => {
    const inner = submenu.inner;
    if (inner === null || submenuStack().includes(inner)) {
      return;
    }
    submenuStack.update((s) => [...s, inner]);
    inner.ad.highlightFirst();
  };

  const openSubmenu = (submenu: CngxMenuSubmenuLike): void => {
    submenu.open();
    pushIfAbsent(submenu);
  };

  const popSubmenu = (): void => {
    const stack = submenuStack();
    if (stack.length === 0) {
      return;
    }
    const top = stack[stack.length - 1];
    const parent = stack.length === 1 ? deps.rootMenu() : stack[stack.length - 2];
    const submenu = parent.submenuItems().find((s) => s.inner === top);
    submenu?.close();
    submenuStack.update((prev) => prev.slice(0, -1));
  };

  const reset = (): void => {
    const stack = submenuStack();
    for (let i = stack.length - 1; i >= 0; i--) {
      const inner = stack[i];
      const parent = i === 0 ? deps.rootMenu() : stack[i - 1];
      const submenu = parent.submenuItems().find((s) => s.inner === inner);
      submenu?.close();
    }
    submenuStack.set([]);
  };

  const closeAll = (): void => {
    reset();
    deps.popover().hide();
  };

  const restoreFocus = (): void => {
    const target = savedFocus;
    savedFocus = null;
    if (!target) {
      return;
    }
    queueMicrotask(() => {
      target.focus();
    });
  };

  return {
    stack: submenuStack.asReadonly(),
    effectiveMenu,
    activeSubmenu(): CngxMenuSubmenuLike | undefined {
      const menu = effectiveMenu();
      return findSubmenu(menu, menu.ad.activeId());
    },
    captureFocus(): void {
      if (savedFocus === null) {
        const active = deps.document.activeElement;
        savedFocus = active instanceof HTMLElement ? active : null;
      }
    },
    restoreFocus,
    discardFocus(): void {
      savedFocus = null;
    },
    settleFocus(source: CngxMenuDismissSource | null): void {
      if (source === 'focus-out') {
        savedFocus = null;
        return;
      }
      restoreFocus();
    },
    handleEscape(event: KeyboardEvent): void {
      event.preventDefault();
      if (submenuStack().length > 0) {
        event.stopPropagation();
        popSubmenu();
      } else {
        deps.popover().hide();
      }
    },
    handleArrowRight(menu: CngxMenuHost, event: KeyboardEvent): void {
      const activeId = menu.ad.activeId();
      const submenu = findSubmenu(menu, activeId);
      const action = deps.nav.onArrowRight({
        activeId,
        hasSubmenu: !!submenu,
        submenuOpen: submenu?.isOpen() ?? false,
      });
      if (action.kind === 'open-submenu' && submenu) {
        event.preventDefault();
        openSubmenu(submenu);
      }
    },
    handleArrowLeft(menu: CngxMenuHost, event: KeyboardEvent): void {
      const stackOpen = submenuStack().length > 0;
      const action = deps.nav.onArrowLeft({
        activeId: menu.ad.activeId(),
        hasSubmenu: false,
        submenuOpen: stackOpen,
      });
      if (action.kind === 'close-submenu' && stackOpen) {
        event.preventDefault();
        popSubmenu();
      }
    },
    handleActivation(menu: CngxMenuHost, event: KeyboardEvent): void {
      const ad = menu.ad;
      if (!ad.activeItem()) {
        return;
      }
      event.preventDefault();
      ad.activateCurrent(event.key);
    },
    openSubmenuFor(submenu: CngxMenuSubmenuLike): void {
      // Inert brain (organism leaf item - no popover, `inner` never resolves):
      // nothing to open, and chain-correcting for it would tear down the open
      // branch on an incidental pointer sweep across a leaf row.
      const inner = submenu.inner;
      if (inner === null || submenuStack().includes(inner)) {
        return;
      }
      // Chain correction: locate the submenu's parent menu in the open chain
      // and pop any levels above it, so a hover onto a sibling parent while
      // another branch is open never produces a forked stack. Keyboard paths
      // always call with the parent already on top, so the loop no-ops there.
      const chain = [deps.rootMenu(), ...submenuStack()];
      const parentIndex = chain.findIndex((menu) => menu.submenuItems().includes(submenu));
      if (parentIndex < 0) {
        // Parent menu is not part of the open chain (its branch was popped
        // between the intent edge and this call): opening would show an
        // orphaned popover and push a forked stack entry.
        return;
      }
      while (submenuStack().length > parentIndex) {
        popSubmenu();
      }
      openSubmenu(submenu);
    },
    closeSubmenuFor(submenu: CngxMenuSubmenuLike): void {
      const inner = submenu.inner;
      if (inner === null) {
        // Inert brain - nothing was ever open.
        return;
      }
      if (!submenuStack().includes(inner)) {
        // Not stack-tracked (e.g. already popped by a sibling's
        // chain-correcting open) - only ensure the popover is hidden.
        submenu.close();
        return;
      }
      while (submenuStack().includes(inner)) {
        popSubmenu();
      }
    },
    noteSubmenuOpened(submenu: CngxMenuSubmenuLike): void {
      pushIfAbsent(submenu);
    },
    closeAll,
    reset,
  };
}

/**
 * Dependencies for {@link connectSubmenuHoverToFocusStack}.
 */
export interface CngxSubmenuHoverRoutingDeps {
  /** The trigger's focus-stack model that owns the open submenu chain. */
  readonly focusStack: CngxMenuFocusStack;
  /** Root menu host - the bottom of the submenu chain. */
  readonly rootMenu: () => CngxMenuHost;
  /**
   * Open-state of the root popover. When provided, a settled hover intent
   * opens only while the root menu is open: a dwell timer can outlive a
   * dismissal (hidden elements do not reliably fire `pointerleave`), and its
   * late true edge must not show an orphaned submenu popover. The edge is
   * still consumed, so reopening the root never retroactively opens a
   * submenu from a stale dwell. Close edges route regardless - closing is
   * always safe. Absent: opens are not gated.
   */
  readonly rootOpen?: () => boolean;
}

/**
 * Route submenu hover intent through the focus stack. Watches the
 * {@link CngxMenuSubmenuLike.hoverIntent} signal of every submenu companion
 * registered anywhere in the menu tree and routes its edges through the same
 * primitives keyboard and click use: a settled hover opens via
 * {@link CngxMenuFocusStack.openSubmenuFor} (stack-tracked, first item
 * highlighted, keyboard-visible), a settled un-hover closes via
 * {@link CngxMenuFocusStack.closeSubmenuFor} (stack popped innermost-first).
 * The submenu companion itself owns NO open/close mechanics for hover - it
 * only derives intent.
 *
 * The walk covers the WHOLE registered tree, not just the open chain: a
 * submenu whose menu drops out of the chain (popped by a chain-correcting
 * open, cleared by `reset()`) still decays its intent afterwards, and that
 * false edge must be observed or the bookkeeping would go stale and fire a
 * spurious close when the menu re-enters the chain. Items in a hidden menu
 * cannot produce real pointer events, so the extra tracking never opens
 * anything on its own.
 *
 * Edge-driven, not state-reconciling: a keyboard-opened submenu whose intent
 * never settled `true` is left alone, so pointer-less operation is unchanged.
 *
 * Must run in an injection context (constructor / field initializer) - it
 * installs an `effect`. Every focus-stack owner wires it once:
 * `CngxMenuTrigger`, `CngxContextMenuTrigger`, and `CngxContextMenuFor`.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-focus-stack.ts
 * @since 0.3.0
 * @relatedTo CngxMenuItemSubmenu, CngxMenuTrigger, CngxContextMenuTrigger, CNGX_MENU_FOCUS_STACK_FACTORY
 */
export function connectSubmenuHoverToFocusStack(deps: CngxSubmenuHoverRoutingDeps): void {
  const lastIntent = new WeakMap<CngxMenuSubmenuLike, boolean>();
  const visit = (menu: CngxMenuHost): void => {
    for (const submenu of menu.submenuItems()) {
      const intent = submenu.hoverIntent?.() ?? false;
      if ((lastIntent.get(submenu) ?? false) !== intent) {
        lastIntent.set(submenu, intent);
        untracked(() => {
          if (intent) {
            if (deps.rootOpen?.() === false) {
              return;
            }
            deps.focusStack.openSubmenuFor(submenu);
          } else {
            deps.focusStack.closeSubmenuFor(submenu);
          }
        });
      }
      const inner = submenu.inner;
      if (inner !== null) {
        visit(inner);
      }
    }
  };
  effect(() => visit(deps.rootMenu()));
}

/**
 * Dependencies for {@link connectMenuActivationRouting}.
 *
 * @internal
 */
export interface CngxMenuActivationRoutingDeps {
  /** Root menu host - the bottom of the submenu chain. */
  readonly rootMenu: () => CngxMenuHost;
  /** The trigger's focus-stack model that owns the open submenu chain. */
  readonly focusStack: CngxMenuFocusStack;
  /** Routes one activation of `menu` (the lifecycle's `routeActivation`). */
  readonly route: (menu: CngxMenuHost) => void;
}

/**
 * Route every item activation of the open menu chain (root plus every open
 * submenu) through `deps.route`, for click, Enter and Space alike, so a leaf
 * inside a submenu closes the whole chain. Must run in an injection context
 * (it installs an `effect`); wired by `CngxMenuTrigger` and
 * `CngxContextMenuTrigger`.
 *
 * @internal
 */
export function connectMenuActivationRouting(deps: CngxMenuActivationRoutingDeps): void {
  effect((onCleanup) => {
    const menus = [deps.rootMenu(), ...deps.focusStack.stack()];
    const subs = menus.map((menu) => menu.ad.activated.subscribe(() => deps.route(menu)));
    onCleanup(() => subs.forEach((sub) => sub.unsubscribe()));
  });
}

/**
 * DI token carrying the {@link CngxMenuFocusStackFactory}. Defaults to
 * {@link createMenuFocusStack}; override via `providers` / `viewProviders`
 * to swap the submenu focus-stack model (non-W3C keyboard routing,
 * telemetry-wrapped traversal, test-doubled stack) without forking the
 * trigger.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-focus-stack.ts
 * @since 0.3.0
 * @relatedTo CngxMenuTrigger, CngxContextMenuTrigger, CNGX_MENU_NAV_STRATEGY
 */
export const CNGX_MENU_FOCUS_STACK_FACTORY = new InjectionToken<CngxMenuFocusStackFactory>(
  'CNGX_MENU_FOCUS_STACK_FACTORY',
  { providedIn: 'root', factory: () => createMenuFocusStack },
);
