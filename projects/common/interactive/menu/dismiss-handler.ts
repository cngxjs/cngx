import { InjectionToken, signal, type OutputRef, type Signal } from '@angular/core';
import { isUnclaimedFocus } from '@cngx/core/utils';

import type { CngxMenuConfig } from './menu-config';

/**
 * Structural contract the menu dismiss handler reads from the popover.
 * Mirrors the inline `PopoverController` shape in
 * `menu-trigger.directive.ts` / `context-menu-trigger.directive.ts` to keep
 * `@cngx/common/interactive` free of `@cngx/common/popover` imports - the
 * popover module already depends on this entry-point and the reverse
 * import would close a circular ng-packagr dependency.
 */
export interface CngxMenuDismissPopoverRef {
  readonly isVisible: () => boolean;
  hide(): void;
  readonly elementRef: { readonly nativeElement: HTMLElement };
  /**
   * Close event of the popover (`CngxPopover.closed`). Optional: when present,
   * every close drops the menu's highlight, also an open gesture still
   * waiting for items.
   */
  readonly closed?: OutputRef<void>;
  /**
   * `true` while the popover's own Escape close is on
   * (`CngxPopover.escapeEnabled`, from `closeOnEscape`). Optional: absent
   * counts as on. The trigger binding reads it to commit an `'escape'` report
   * only when the Escape closes the menu.
   */
  readonly escapeEnabled?: () => boolean;
}

/**
 * Identifier for a dismissal path. A trigger keeps the first one to fire in
 * an open cycle as `lastDismissSource`.
 *
 * - `outside-click` - pointerdown outside the trigger host and the open
 *   menu chain (root popover plus every open submenu panel).
 * - `scroll` - window scroll while the menu is open.
 * - `blur` - window blur (system notification, OS-native context menu
 *   overlaying the cngx menu).
 * - `pointer-cancel` - document pointercancel originating outside the
 *   trigger host and the open menu chain (palm rejection from outside the
 *   menu, gesture cancelled by the browser). In-menu palm rejections do
 *   not dismiss.
 * - `escape` - document `keydown` matching the `Escape` key while the
 *   popover is visible. Detected by the factory's capture-phase keydown
 *   listener so the source is recorded regardless of where DOM focus
 *   sits (trigger button, menu container, or elsewhere).
 *
 *   **The handler reports intent, the trigger binding commits it.** The
 *   handler reports `'escape'` synchronously on the keystroke and does NOT
 *   call `popover.hide()`; `CngxPopover.closeOnEscape` owns the close. A
 *   trigger binding ({@link createMenuTriggerDismissBinding}) commits the
 *   report (`lastSource`, `closedBy()`, the announcement) only when the
 *   Escape closes the root: no submenu is open (a submenu Escape closes
 *   that level only) and the root popover's Escape close is on. The other
 *   sources (`outside-click`, `scroll`, `blur`, `pointer-cancel`,
 *   `focus-out`) call `popover.hide()` themselves and so always coincide
 *   with an actual close.
 * - `focus-out` - focus leaves the trigger and the open menu chain: a
 *   `Tab` out of the menu, a `Shift+Tab` that lands back on the trigger,
 *   or focus landing anywhere outside the trigger host, the popover and
 *   the open submenus. Focus is NOT restored to the trigger after a
 *   focus-out close; it stays where the user moved it.
 */
export type CngxMenuDismissSource =
  | 'outside-click'
  | 'scroll'
  | 'blur'
  | 'pointer-cancel'
  | 'escape'
  | 'focus-out';

/**
 * Options for {@link createMenuDismissHandler}.
 *
 * Each boolean toggles its listener (pair) independently. When
 * `dismissOnBlur` is `true`, both window `blur` and document
 * `pointercancel` listeners install together - they represent the same
 * "context lost" semantic and consumers who want one rarely want the
 * other off.
 */
export interface CngxMenuDismissHandlerOptions {
  /** Popover whose `.hide()` runs when any dismissal source fires. */
  readonly popover: CngxMenuDismissPopoverRef;
  /**
   * Trigger host element. Pointerdown / pointercancel events whose
   * target lies inside this element are NOT treated as dismissal -
   * interactions with the trigger itself should never close the menu
   * it just opened.
   */
  readonly hostElement: HTMLElement;
  /** Install document `pointerdown` outside-click listener. */
  readonly dismissOnOutsideClick: boolean;
  /** Install window `scroll` listener (capture, passive). */
  readonly dismissOnScroll: boolean;
  /**
   * Install window `blur` AND document `pointercancel` listeners.
   * Bundled together because both signal context loss. `pointercancel`
   * events whose target lies outside the trigger host and the open menu
   * chain dismiss; in-menu palm rejection does not.
   */
  readonly dismissOnBlur: boolean;
  /**
   * Install the document `focusin` listener behind the `focus-out` source,
   * plus the one-shot `Tab` arm that closes a `Shift+Tab` back onto the
   * trigger.
   */
  readonly dismissOnFocusOut: boolean;
  /**
   * `true` when a node lies inside the open menu chain. Submenu popovers
   * are siblings of the root popover, so the popover element alone cannot
   * tell a pointer or focus move into a submenu from one that leaves the
   * menu. Read by every pointer source (`outside-click`, `pointer-cancel`)
   * and by `focus-out`.
   */
  readonly menuChainContains?: (node: Node) => boolean;
  /**
   * Synchronous callback invoked from the DOM event handler whenever a
   * dismissal source fires. Runs AFTER `popover.hide()` so consumers
   * observing the source see the post-close state. Used by
   * {@link createMenuTriggerDismissBinding} to write a reactive
   * `lastSource` signal from outside any Angular `effect()` context.
   */
  readonly onDismiss?: (source: CngxMenuDismissSource) => void;
  /**
   * Sources whose listeners should NOT install even when their toggle
   * is `true`. Lets a consumer keep `dismissOnBlur: true` but skip the
   * bundled `pointer-cancel` listener (or vice versa) with a one-line
   * factory wrapper:
   *
   * ```ts
   * providers: [{
   *   provide: CNGX_MENU_DISMISS_HANDLER_FACTORY,
   *   useValue: (opts) => createMenuDismissHandler({
   *     ...opts,
   *     skipSources: new Set(['pointer-cancel']),
   *   }),
   * }]
   * ```
   *
   * `'escape'` may be skipped too; the popover's global Escape listener
   * still owns the close path, so skipping only stops the source from
   * being recorded on `lastSource`.
   */
  readonly skipSources?: ReadonlySet<CngxMenuDismissSource>;
}

/**
 * Handler returned by {@link createMenuDismissHandler}. Call `attach()`
 * once per menu open; invoke the returned teardown on close.
 *
 * Source observation runs through
 * {@link CngxMenuDismissHandlerOptions.onDismiss}; the handler exposes
 * no reactive state of its own so the trigger directive can store it as
 * a plain field rather than a signal (avoids a signal write inside the
 * `isOpen` effect).
 */
export interface CngxMenuDismissHandler {
  /**
   * Install the listeners enabled by the options. Returns a teardown
   * closure that removes every installed listener. Each `attach()` must
   * be balanced by exactly one teardown call.
   */
  attach(): () => void;
}

/**
 * Factory signature for {@link CNGX_MENU_DISMISS_HANDLER_FACTORY}.
 */
export type CngxMenuDismissHandlerFactory = (
  opts: CngxMenuDismissHandlerOptions,
) => CngxMenuDismissHandler;

/**
 * Default factory. Pure closure over `opts` - no Angular DI. Mirrors the
 * shape of `@cngx/forms/select`'s `createDismissHandler` so future
 * cross-family consolidation has a clean target.
 *
 * Override via {@link CNGX_MENU_DISMISS_HANDLER_FACTORY} for
 * telemetry-wrapped or test-doubled dismissal.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/dismiss-handler.ts
 * @since 0.3.0
 */
export function createMenuDismissHandler(
  opts: CngxMenuDismissHandlerOptions,
): CngxMenuDismissHandler {
  const isInsideMenu = (target: EventTarget | null): boolean => {
    if (!(target instanceof Node)) {
      return false;
    }
    return (
      opts.popover.elementRef.nativeElement.contains(target) ||
      (opts.menuChainContains?.(target) ?? false)
    );
  };

  const isInsideMenuOrHost = (target: EventTarget | null): boolean =>
    isInsideMenu(target) || (target instanceof Node && opts.hostElement.contains(target));

  const fire = (source: CngxMenuDismissSource): void => {
    if (!opts.popover.isVisible()) {
      return;
    }
    opts.popover.hide();
    opts.onDismiss?.(source);
  };

  const attach = (): (() => void) => {
    const teardowns: (() => void)[] = [];
    const doc = opts.hostElement.ownerDocument;
    const win = doc.defaultView;
    const skip = opts.skipSources;
    const focusOut = opts.dismissOnFocusOut && !skip?.has('focus-out');
    // Armed by a Tab inside the menu, so the focus it moves closes the menu
    // even when it lands on the trigger host (Shift+Tab). The close itself
    // waits for that focusin: hiding the popover inside the Tab keydown
    // would let the browser's focus fixup send the Tab to `body`.
    let tabArmed = false;

    if (focusOut) {
      const onTabKeyDown = (event: KeyboardEvent): void => {
        if (event.key === 'Tab' && opts.popover.isVisible() && isInsideMenu(event.target)) {
          tabArmed = true;
        }
      };
      doc.addEventListener('keydown', onTabKeyDown, true);
      const onFocusIn = (event: FocusEvent): void => {
        if (!opts.popover.isVisible() || isInsideMenu(event.target)) {
          return;
        }
        const armed = tabArmed;
        tabArmed = false;
        // Focus that fell to <html> (a click on a tabindex=-1 root) is no
        // user focus-out; <body> never receives focusin, so this aligns both.
        if (isUnclaimedFocus(event.target, doc)) {
          return;
        }
        if (!armed && opts.hostElement.contains(event.target as Node | null)) {
          return;
        }
        fire('focus-out');
      };
      doc.addEventListener('focusin', onFocusIn, true);
      // A Tab that leaves the document fires no focusin, so the arm would
      // survive into the next pointer focus on the trigger and close the
      // menu the click is about to reopen. A pointer press or a window blur
      // ends the Tab gesture.
      const disarm = (): void => {
        tabArmed = false;
      };
      doc.addEventListener('pointerdown', disarm, true);
      win?.addEventListener('blur', disarm);
      teardowns.push(() => {
        doc.removeEventListener('keydown', onTabKeyDown, true);
        doc.removeEventListener('focusin', onFocusIn, true);
        doc.removeEventListener('pointerdown', disarm, true);
        win?.removeEventListener('blur', disarm);
      });
    }

    // Escape detection. Records the source without calling popover.hide() -
    // `CngxPopover.closeOnEscape` owns the actual close decision, so a
    // consumer that disables escape-close on the popover still sees the
    // user's intent surface on `lastSource`. Installed unconditionally
    // because Escape is the canonical menu-dismissal key (WAI-ARIA APG
    // Menu Pattern); skip only via `opts.skipSources`.
    if (!skip?.has('escape')) {
      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape') {
          return;
        }
        if (!opts.popover.isVisible()) {
          return;
        }
        opts.onDismiss?.('escape');
      };
      doc.addEventListener('keydown', onKeyDown, true);
      teardowns.push(() => {
        doc.removeEventListener('keydown', onKeyDown, true);
      });
    }

    if (opts.dismissOnOutsideClick && !skip?.has('outside-click')) {
      const onPointerDown = (event: PointerEvent): void => {
        if (!opts.popover.isVisible()) {
          return;
        }
        if (isInsideMenuOrHost(event.target)) {
          return;
        }
        fire('outside-click');
      };
      doc.addEventListener('pointerdown', onPointerDown, true);
      teardowns.push(() => {
        doc.removeEventListener('pointerdown', onPointerDown, true);
      });
    }

    if (opts.dismissOnScroll && !skip?.has('scroll') && win) {
      const onScroll = (): void => fire('scroll');
      win.addEventListener('scroll', onScroll, { capture: true, passive: true });
      teardowns.push(() => {
        win.removeEventListener('scroll', onScroll, { capture: true });
      });
    }

    if (opts.dismissOnBlur) {
      if (win && !skip?.has('blur')) {
        const onBlur = (): void => fire('blur');
        win.addEventListener('blur', onBlur);
        teardowns.push(() => {
          win.removeEventListener('blur', onBlur);
        });
      }
      // Filter pointercancel against the host and the open menu chain so
      // in-menu palm rejection (touch noise inside any open level) does not
      // dismiss.
      // Outside-targeted cancellation still fires - matches the
      // "context lost" semantics the blur listener covers.
      if (!skip?.has('pointer-cancel')) {
        const onPointerCancel = (event: PointerEvent): void => {
          if (!opts.popover.isVisible()) {
            return;
          }
          if (isInsideMenuOrHost(event.target)) {
            return;
          }
          fire('pointer-cancel');
        };
        doc.addEventListener('pointercancel', onPointerCancel);
        teardowns.push(() => {
          doc.removeEventListener('pointercancel', onPointerCancel);
        });
      }
    }

    return () => {
      for (const t of teardowns) {
        t();
      }
    };
  };

  return { attach };
}

/**
 * Factory token for {@link CngxMenuDismissHandler}. Default
 * {@link createMenuDismissHandler}. Override via
 * `{ provide: CNGX_MENU_DISMISS_HANDLER_FACTORY, useFactory: () => myHandler }`
 * at app root for telemetry instrumentation, or in `viewProviders` for a
 * single feature scope.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/dismiss-handler.ts
 * @since 0.3.0
 */
export const CNGX_MENU_DISMISS_HANDLER_FACTORY = new InjectionToken<CngxMenuDismissHandlerFactory>(
  'CngxMenuDismissHandlerFactory',
  {
    providedIn: 'root',
    factory: () => createMenuDismissHandler,
  },
);

/**
 * Options for {@link createMenuTriggerDismissBinding}. The popover is
 * passed as a thunk because trigger directives resolve their popover
 * input lazily (after Angular binds inputs) - the binding cannot capture
 * the concrete reference at construction time.
 */
export interface CngxMenuTriggerDismissBindingOptions {
  readonly popover: () => CngxMenuDismissPopoverRef;
  readonly hostElement: HTMLElement;
  readonly menuConfig: CngxMenuConfig;
  readonly factory: CngxMenuDismissHandlerFactory;
  /**
   * `true` when a node lies inside the open menu chain (root popover, root
   * menu, the open submenus and their panels). Forwarded to the handler for
   * the pointer sources and `focus-out`.
   */
  readonly menuChainContains?: (node: Node) => boolean;
  /**
   * `false` when an Escape keystroke would not close the root menu (a
   * submenu is open, or the root popover's Escape close is off). Read at the
   * keystroke: an `'escape'` report is then dropped (no `lastSource`, no
   * `closedBy()`, no `onDismiss`). Absent: every Escape commits.
   */
  readonly escapeClosesMenu?: () => boolean;
  /**
   * Synchronous notification invoked from the DOM event handler after
   * the binding's `lastSource` signal is updated. Trigger directives
   * use it to call `CngxMenuAnnouncer.announce(...)` so screen readers
   * hear which path closed the menu. Runs from the same call stack as
   * the source DOM event - safe for signal reads.
   */
  readonly onDismiss?: (source: CngxMenuDismissSource) => void;
}

/**
 * Trigger-side dismiss lifecycle. Owns the reactive `lastSource` signal
 * and the attach/detach pair both trigger directives invoke from their
 * `isOpen` effect. Extracted so `CngxMenuTrigger` and
 * `CngxContextMenuTrigger` share the same wiring without forking it.
 */
export interface CngxMenuTriggerDismissBinding {
  /**
   * Resolve the popover thunk, instantiate the handler on first call,
   * and install its listeners. Idempotent within a single open cycle.
   */
  attach(): void;
  /** Remove the listeners installed by the last `attach()`. Idempotent. */
  detach(): void;
  /**
   * The dismissal source that closed the menu most recently. `null`
   * before the first close. Read by templates / telemetry sinks.
   */
  readonly lastSource: Signal<CngxMenuDismissSource | null>;
  /**
   * The source that closed the current open cycle, `null` while open or
   * after a close no source reported (an item activation, a toggle). Reset
   * on every `attach()`. A plain read for the trigger's close branch, which
   * discards the saved focus after a `focus-out` instead of restoring it.
   */
  closedBy(): CngxMenuDismissSource | null;
}

/**
 * Build the dismiss lifecycle for a menu-bearing trigger directive.
 * Lazily instantiates the handler on first `attach()` so the trigger's
 * popover input is bound before the factory reads it. The returned
 * `lastSource` signal is owned by this binding - the factory writes it
 * via its `onDismiss` callback, which runs from DOM event handlers
 * (never inside an Angular `effect()`).
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/dismiss-handler.ts
 * @since 0.3.0
 */
export function createMenuTriggerDismissBinding(
  opts: CngxMenuTriggerDismissBindingOptions,
): CngxMenuTriggerDismissBinding {
  const _lastSource = signal<CngxMenuDismissSource | null>(null);
  let handler: CngxMenuDismissHandler | null = null;
  let teardown: (() => void) | null = null;
  let cycleSource: CngxMenuDismissSource | null = null;

  const attach = (): void => {
    if (teardown !== null) {
      return;
    }
    cycleSource = null;
    // Stable-input assumption: the popover thunk and menuConfig snapshot
    // resolve once at first open and are reused for the directive's
    // lifetime. Trigger directives bind popover via input.required (stable
    // post-mount) and read menuConfig once from injectMenuConfig(); a
    // future config-swap path would need to invalidate `handler` here.
    handler ??= opts.factory({
      popover: opts.popover(),
      hostElement: opts.hostElement,
      dismissOnOutsideClick: opts.menuConfig.dismissOnOutsideClick,
      dismissOnScroll: opts.menuConfig.dismissOnScroll,
      dismissOnBlur: opts.menuConfig.dismissOnBlur,
      dismissOnFocusOut: opts.menuConfig.dismissOnFocusOut,
      menuChainContains: opts.menuChainContains,
      onDismiss: (source) => {
        // One committed dismiss per open cycle: a popover in its close
        // transition still reports visible, so an outside click on a
        // focusable control reports 'outside-click' and then 'focus-out', and
        // an Escape during 'closing' reports again. The first source wins.
        if (cycleSource !== null) {
          return;
        }
        if (source === 'escape' && opts.escapeClosesMenu?.() === false) {
          return;
        }
        cycleSource = source;
        _lastSource.set(source);
        opts.onDismiss?.(source);
      },
    });
    teardown = handler.attach();
  };

  const detach = (): void => {
    if (teardown === null) {
      return;
    }
    teardown();
    teardown = null;
  };

  return {
    attach,
    detach,
    lastSource: _lastSource.asReadonly(),
    closedBy: () => cycleSource,
  };
}
