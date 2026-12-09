import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
  type Signal,
} from '@angular/core';
import { injectDirection } from '@cngx/core';
import { coerceSignal } from '@cngx/core/utils';
import { cngxDevWarn } from '@cngx/utils';

import { injectHostInteractionBlocked } from '../trigger-guard/host-interaction-blocked';
import {
  CNGX_MENU_DISMISS_HANDLER_FACTORY,
  type CngxMenuDismissPopoverRef,
} from './dismiss-handler';
import { CNGX_MENU_ANNOUNCER_FACTORY } from './menu-announcer';
import { injectMenuConfig } from './menu-config';
import {
  CNGX_MENU_FOCUS_STACK_FACTORY,
  connectMenuActivationRouting,
  connectSubmenuHoverToFocusStack,
} from './menu-focus-stack';
import type { CngxMenuHost } from './menu-host.token';
import { CNGX_MENU_NAV_STRATEGY } from './menu-nav-strategy';
import { createMenuTriggerLifecycle, isMenuShortcutCombo } from './menu-trigger-lifecycle';

/**
 * See `CngxListboxTrigger` - same structural contract, plus the composer
 * hints the popover trigger reads for `aria-haspopup`, `aria-controls` and
 * its focus return.
 */
interface PopoverController extends CngxMenuDismissPopoverRef {
  show(): void;
  claimHaspopup(owner: object, value: 'menu'): void;
  releaseHaspopup(owner: object): void;
  claimControls(owner: object, source: Signal<string>): void;
  releaseControls(owner: object): void;
  claimRestoreFocus(owner: object, value: boolean): void;
  releaseRestoreFocus(owner: object): void;
  claimPositionTryFallbacks(owner: object, value: readonly string[]): void;
  releasePositionTryFallbacks(owner: object): void;
}

/**
 * Trigger atom for dropdown menus.
 *
 * Pairs a focusable element with a `CngxMenu` and a `CngxPopover` through
 * explicit template references. Every item activation runs one routing
 * decision (WAI-ARIA APG Menu), shared with the context-menu trigger: a
 * plain item closes the whole menu chain, a submenu parent opens its
 * submenu, and a `menuitemcheckbox` / `menuitemradio` stays open on click
 * and Space and closes on Enter.
 *
 * Carries a focus-stack model for nested submenus: when a submenu opens,
 * its inner `CngxMenu` is pushed onto the stack so subsequent ArrowDown /
 * Up / Home / End / Enter target the submenu's items via its own
 * `CngxActiveDescendant`. ArrowLeft / Escape pop the stack and close the
 * top submenu. The stack model is supplied by
 * {@link CNGX_MENU_FOCUS_STACK_FACTORY}, so it is shared verbatim with the
 * context-menu trigger core and swappable enterprise-wide.
 *
 * ### Blocked host
 *
 * A blocked host opens on no key: native `disabled`, `aria-disabled="true"`,
 * or a co-hosted cngx button reporting `disabled` (a disabled `cngxButton`
 * stays focusable, so keydown still arrives). When a cngx button becomes
 * disabled while the panel is open, the panel closes. The trigger guards
 * only the keys it handles: a `(click)="pop.toggle()"` on a plain button
 * is the consumer's and must check the blocked state itself; the
 * `cngxMenuButton` / `cngxIconMenuButton` hosts refuse every click while
 * blocked.
 *
 * ### Focus model
 *
 * WAI-ARIA APG Menu Button Pattern: after the menu opens, DOM focus moves
 * into the `role="menu"` element (a microtask after open, so the popover's
 * top-layer mutation settles first), and the menu's own
 * `CngxActiveDescendant` owns `aria-activedescendant` and Down / Up /
 * Home / End / Enter / Space / typeahead. Every open path moves focus; the
 * keyboard opens highlight the first or last item, a pointer open leaves
 * the highlight empty until the first arrow key. A keyboard or activation
 * open of a submenu moves focus into its `role="menu"` (a hover open leaves
 * it on the parent), so the focused menu's own `CngxActiveDescendant`
 * handles its keys; ArrowLeft / Escape close the focused submenu and return
 * focus to the parent. The trigger routes only the submenu keys
 * (ArrowRight / ArrowLeft, and Escape while a submenu is open) through one
 * `document` capture listener filtered by the open chain. ArrowRight /
 * ArrowLeft still reach a consumer `(keydown)` on the focused menu (a
 * `horizontal` menu excepted, whose own navigation would act on them).
 * Escape at the root, an item activation
 * and every dismissal restore focus to the trigger, with two exceptions: a
 * focus-out close leaves focus where the user moved it, and an outside
 * click leaves focus on the control it focused (a click that focused no
 * other control restores). The context-menu trigger runs the same model
 * through the shared internal menu-trigger lifecycle.
 *
 * ### ARIA
 *
 * The co-hosted `CngxPopoverTrigger` is the single writer of
 * `aria-haspopup`, `aria-expanded` and `aria-controls`. This trigger
 * registers `menu` as the popover's haspopup hint and the menu's id as its
 * controls hint, so `aria-controls` names the `role="menu"` element. A
 * trigger without a co-hosted `[cngxPopoverTrigger]` emits none of the
 * three (dev builds warn [`CNGX1074`](/error-codes/cngx1074.md)).
 *
 * The trigger also claims a `position-try-fallbacks` chain on the popover
 * (`CngxMenuConfig.tryFallbacks`, default `CNGX_MENU_TRY_FALLBACKS`), so a
 * menu without room below opens above its trigger. A `[positionTryFallbacks]`
 * bound on the popover wins; `withTryFallbacks([])` turns the claim off
 * app-wide or per scope.
 *
 * ### Dismissal
 *
 * Five dismissal sources close the menu by default: `Escape`, `pointerdown`
 * outside the trigger and the open menu chain, window `blur`, document
 * `pointercancel`, and focus leaving the trigger and the open menu chain
 * (`Tab` / `Shift+Tab` out of the menu, `'focus-out'`). Window `scroll` is
 * opt-in via {@link withDismissOnScroll}. A focus-out close keeps focus
 * where the user moved it, an outside click keeps it on the control it
 * focused; every other source restores focus to the trigger. The source
 * that closed the menu, the first of its open cycle, is readable through
 * {@link lastDismissSource}.
 *
 * Override individual sources at app root with `withDismissOnOutsideClick`,
 * `withDismissOnScroll`, `withDismissOnBlur`, `withDismissOnFocusOut`, or
 * swap the whole handler via
 * {@link CNGX_MENU_DISMISS_HANDLER_FACTORY} for telemetry-wrapped or
 * test-doubled dismissal.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu-trigger.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenu, CngxContextMenuTrigger, CngxMenuItemSubmenu, CngxPopoverTrigger, CngxMenuButton
 * <example-url>/#/common/interactive/menu/submenu/two-level-submenu</example-url>
 * <example-url>/#/common/interactive/menu/trigger/dropdown-menu</example-url>
 * <example-url>/#/common/menu-button/menu-button/basic</example-url>
 * <example-url>/#/common/interactive/menu/trigger/flip-opt-out</example-url>
 * <example-url>/#/common/interactive/menu/trigger/esc-only-dismissal</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxMenuTrigger]',
  exportAs: 'cngxMenuTrigger',
  standalone: true,
  host: {
    '(keydown)': 'handleKeydown($event)',
  },
})
export class CngxMenuTrigger {
  /** Menu controlled by this trigger. */
  readonly menu = input.required<CngxMenuHost>({ alias: 'cngxMenuTrigger' });
  /** Popover that wraps the menu panel. */
  readonly popover = input.required<PopoverController>();

  /** Mirrors `CngxPopover.isVisible()`. */
  readonly isOpen = computed<boolean>(() => this.popover().isVisible());

  private readonly doc = inject(DOCUMENT);
  private readonly direction = injectDirection();
  private readonly hostElRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly menuConfig = injectMenuConfig();
  private readonly ariaLabels = coerceSignal(this.menuConfig.ariaLabels);
  private readonly announcer = inject(CNGX_MENU_ANNOUNCER_FACTORY)();

  /**
   * Submenu focus-stack model - the active submenu chain, the saved-focus
   * slot restored after close, and the ArrowRight / ArrowLeft / Escape /
   * activation routing that consults `CNGX_MENU_NAV_STRATEGY`. Shared with
   * the context-menu trigger core via {@link CNGX_MENU_FOCUS_STACK_FACTORY}.
   */
  private readonly focusStack = inject(CNGX_MENU_FOCUS_STACK_FACTORY)({
    rootMenu: () => this.menu(),
    popover: () => this.popover(),
    nav: inject(CNGX_MENU_NAV_STRATEGY),
    document: this.doc,
  });

  private readonly lifecycle = createMenuTriggerLifecycle({
    menu: () => this.menu(),
    popover: () => this.popover(),
    hostElement: this.hostElRef.nativeElement,
    menuConfig: this.menuConfig,
    dismissFactory: inject(CNGX_MENU_DISMISS_HANDLER_FACTORY),
    focusStack: this.focusStack,
    direction: this.direction,
    onDismiss: () => this.announcer.announce(this.ariaLabels().menuDismissed),
  });

  /**
   * The dismissal source that closed the menu most recently. `null`
   * before the first close. Surface for demos, telemetry, and audit
   * sinks - reads which path fired without re-installing listeners.
   */
  readonly lastDismissSource = this.lifecycle.lastDismissSource;

  /** A disabled `cngxButton` stays focusable, so keydown still reaches the trigger. */
  private readonly hostGuard = injectHostInteractionBlocked({
    isOpen: () => this.isOpen(),
    close: () => this.popover().hide(),
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifecycle.destroy());
    // Composer hints for the co-hosted CngxPopoverTrigger, the single writer
    // of aria-haspopup / aria-expanded / aria-controls. Tracks only the two
    // references; the menu id Signal itself is claimed, so an id change
    // reaches aria-controls without re-running this effect. Claims are keyed
    // by this trigger, so releasing them leaves a co-composer's hint (a
    // popover panel around the menu) in place. The restore claim is `false`:
    // the menu focus stack is the only restorer and decides per dismiss
    // source, so the popover trigger must not restore a second time.
    effect((onCleanup) => {
      const pop = this.popover();
      const menu = this.menu();
      untracked(() => {
        pop.claimHaspopup(this, 'menu');
        pop.claimControls(this, menu.id);
        pop.claimRestoreFocus(this, false);
        pop.claimPositionTryFallbacks(this, this.menuConfig.tryFallbacks);
      });
      onCleanup(() => {
        pop.releaseHaspopup(this);
        pop.releaseControls(this);
        pop.releaseRestoreFocus(this);
        pop.releasePositionTryFallbacks(this);
      });
    });
    effect(() => {
      const open = this.isOpen();
      untracked(() => (open ? this.lifecycle.open() : this.lifecycle.close()));
    });
    // Click, Enter and Space all end in the menu's `activated` output, so
    // one routing decides: a submenu parent opens, a checkable item stays
    // open on click and Space, everything else closes the whole chain.
    connectMenuActivationRouting({
      rootMenu: () => this.menu(),
      focusStack: this.focusStack,
      route: (menu) => this.lifecycle.routeActivation(menu),
    });
    // Hover routing: submenu companions only derive debounced hover intent;
    // this connector routes the edges through the same openSubmenuFor /
    // closeSubmenuFor primitives keyboard and click use, so a hover-opened
    // submenu is stack-tracked (keyboard-visible, ArrowLeft/Escape pop it).
    connectSubmenuHoverToFocusStack({
      focusStack: this.focusStack,
      rootMenu: () => this.menu(),
      rootOpen: () => this.isOpen(),
    });
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      const host = this.hostElRef.nativeElement;
      afterNextRender(() => {
        if (host.hasAttribute('aria-expanded')) {
          return;
        }
        cngxDevWarn(
          'CNGX1074',
          '[cngxMenuTrigger] has no aria-expanded writer. Co-host [cngxPopoverTrigger] on the same element; it writes aria-haspopup, aria-expanded and aria-controls for the menu.',
          host,
        );
      });
    }
  }

  protected handleKeydown(event: KeyboardEvent): void {
    if (this.isOpen()) {
      this.lifecycle.routeHostKey(event);
      return;
    }
    if (isMenuShortcutCombo(event) || this.hostGuard.isBlockedNow()) {
      return;
    }
    const key = event.key;
    if (key === 'ArrowDown' || key === 'Enter' || key === ' ') {
      event.preventDefault();
      this.popover().show();
      this.menu().ad.highlightFirst();
      return;
    }
    if (key === 'ArrowUp') {
      event.preventDefault();
      this.popover().show();
      this.menu().ad.highlightLast();
    }
  }
}
