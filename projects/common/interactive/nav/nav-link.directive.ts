import {
  afterNextRender,
  afterRenderEffect,
  computed,
  Directive,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { CNGX_NAV_CONFIG } from './nav-config';
import { injectNavInitial } from './nav-initial';

/**
 * Navigation link atom. Applied to `<a>` or `<button>` elements in a
 * sidebar or nav menu.
 *
 * Sets a `--cngx-nav-depth` CSS custom property for indentation and
 * toggles an `active` class. Does NOT depend on `@angular/router` -
 * the consumer wires `routerLinkActive` or binds `[active]` manually.
 *
 * ### With Router
 * ```html
 * <a cngxNavLink routerLink="/dashboard" routerLinkActive
 *    #rla="routerLinkActive" [active]="rla.isActive">
 *   Dashboard
 * </a>
 * ```
 *
 * ### Manual active state
 * ```html
 * <a cngxNavLink [active]="currentRoute() === '/settings'" href="/settings">
 *   Settings
 * </a>
 * ```
 *
 * ### Nested (depth-based indentation)
 * ```html
 * <a cngxNavLink [depth]="0">Top level</a>
 * <a cngxNavLink [depth]="1">Nested</a>
 * <a cngxNavLink [depth]="2">Deep nested</a>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/nav/nav-link.directive.ts
 * @selector [cngxNavLink]
 * @since 0.3.0
 * @relatedTo CngxNavGroup, CngxNavLabel, CngxNavBadge, CngxDisclosure
 * <example-url>/#/common/interactive/nav/nav-badge-counts-and-dots</example-url>
 * <example-url>/#/common/interactive/nav/nav-group-accordion-sections</example-url>
 * <example-url>/#/common/interactive/nav/nav-links-active-state-depth</example-url>
 * @axis level atom
 */
@Directive({
  selector: 'a[cngxNavLink], button[cngxNavLink]',
  exportAs: 'cngxNavLink',
  standalone: true,
  host: {
    '[class.cngx-nav-link]': 'true',
    '[class.cngx-nav-link--active]': 'active()',
    '[attr.aria-current]': 'ariaCurrentAttr()',
    '[attr.tabindex]': 'needsFocusFix() ? 0 : null',
    '[attr.role]': "needsFocusFix() ? 'link' : null",
    '[style.--cngx-nav-depth]': 'depth()',
    '[style.--cngx-nav-indent]': 'navIndent',
    '[style.--cngx-nav-transition]': 'navTransition',
  },
})
export class CngxNavLink {
  private readonly config = inject(CNGX_NAV_CONFIG, { optional: true });

  // Emitted only when explicitly configured - a default here would sit on
  // the host element and shadow ancestor-cascade values, breaking the
  // documented var(--token, fallback) consumer path.
  protected readonly navIndent = this.config?.indent !== undefined ? `${this.config.indent}px` : null;
  protected readonly navTransition =
    this.config?.animationDuration !== undefined ? `${this.config.animationDuration}ms` : null;

  /**
   * `true` when the host `<a>` lacks an `href` attribute and needs `tabindex="0"`
   * + `role="link"` for keyboard focusability.
   *
   * Evaluated after the first render so Angular bindings such as `[href]` are
   * already resolved before the check runs.
   */
  readonly needsFocusFix = signal(false);

  private readonly initialized = signal(false);

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    injectNavInitial(el);

    afterNextRender(() => {
      if (el.tagName === 'A') {
        this.needsFocusFix.set(!el.hasAttribute('href'));
      }
      this.initialized.set(true);
    });

    // Scroll into view when becoming active (e.g., after route change).
    // Skips the initial render to avoid scroll jank on page load. After render,
    // not in a plain effect: scrollIntoView forces a style pass, and inside
    // change detection that pass sees rows whose classes are not bound yet, so
    // their colour transitions start from the wrong state and flash.
    afterRenderEffect(() => {
      if (!this.initialized() || !this.active() || !this.scrollOnActive()) {
        return;
      }
      el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    });
  }

  /** Whether this link is the currently active route/item. */
  readonly active = input<boolean>(false);

  /** Whether to scroll this link into view when it becomes active. */
  readonly scrollOnActive = input<boolean>(true);

  /**
   * The `aria-current` value when active. Screen readers announce this
   * to indicate the current page/step/location.
   *
   * Common values: `'page'` (default), `'step'`, `'location'`, `'true'`.
   */
  readonly ariaCurrent = input<string>('page');

  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `active` walks its producer list.
  protected readonly ariaCurrentAttr = computed<string | null>(() =>
    this.active() ? this.ariaCurrent() : null,
  );

  /** Nesting depth for indentation. Consumer sets manually - no ancestor injection. */
  readonly depth = input<number>(0);
}
