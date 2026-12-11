import {
  afterRenderEffect,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  type OnInit,
  Renderer2,
  type Signal,
  signal,
} from '@angular/core';

import { nextUid } from '@cngx/core/utils';
import { CNGX_ICON_ALERT, CngxRuntimeError } from '@cngx/utils';

import { createIconSvgElement } from '@cngx/common/display';
import type { CngxErrorAggregatorContract } from '@cngx/common/interactive';

import { CNGX_TAB_GROUP_HOST, type CngxTabHandle } from './tab-group-host.token';
import { injectTabsConfig } from './tabs-config';

/**
 * Turns a consumer `<a routerLink>` into a registered {@link CngxTabHandle}
 * inside a {@link CngxTabNav}. \
 * Native parallel of {@link CngxMatTabLink}: in a
 * navigation bar the link IS the tab, so this per-anchor directive is the
 * registration seam - symmetric with how `CngxTab` registers each `[cngxTab]`.
 *
 * Carries no rendering and no click handler. Navigation is the native
 * `routerLink` (middle-click, open-in-new-tab and the hover URL all work),
 * gating is the link's own `CanDeactivate`, and the active marker comes from
 * the route: `[cngxTabsRouteSync]` on the nav reflects `NavigationEnd` onto the
 * presenter's `activeId`, which this link matches against its own `id`. \
 * There is no `select()` call - invoking it would re-enter the commit path the
 * routed-nav model deliberately keeps dormant.
 *
 * **Error communication is reactive:** `aria-invalid` plus a leading
 * `aria-hidden` alert icon (`.cngx-tab-link__error-icon`, built from the
 * shared icon data) signal the state, and an injected screen-reader
 * descriptor span (referenced by a permanent `aria-describedby`) carries the
 * direct `[error]` message string so assistive tech reads *why* the link is
 * invalid.
 *
 * ```html
 * <cngx-tab-nav cngxTabsRouteSync>
 *   <a cngxTabLink id="overview" routerLink="overview">Overview</a>
 *   <a cngxTabLink id="profile" routerLink="profile" [error]="profileInvalid">Profile</a>
 * </cngx-tab-nav>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/tabs/tab-link.directive.ts
 * @since 0.3.0
 * @relatedTo CngxTabNav, CngxTabsRouteSync, CngxTab, CngxMatTabLink
 */
@Directive({
  selector: '[cngxTabLink]',
  exportAs: 'cngxTabLink',
  standalone: true,
  host: {
    class: 'cngx-tab-nav__link',
    '[attr.aria-current]': 'ariaCurrentAttr()',
    '[attr.aria-invalid]': 'ariaInvalid()',
    '[attr.aria-describedby]': 'describedBy()',
    '[class.cngx-tab-nav__link--active]': 'selected()',
    '[class.cngx-tab-nav__link--error]': 'hasError()',
  },
})
export class CngxTabLink implements OnInit {
  private readonly host = inject(CNGX_TAB_GROUP_HOST, { optional: true });
  private readonly config = injectTabsConfig();
  private readonly destroyRef = inject(DestroyRef);
  private readonly renderer = inject(Renderer2);
  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /**
   * Handle id. Set it to the link's route segment so the nav's
   * `[cngxTabsRouteSync]` reflects the active route onto this link via the
   * default `(h) => [h.id]` mapping. Defaults to a fresh uid when route-sync
   * is not used.
   */
  readonly id = input<string>(nextUid('cngx-tab-link-'));
  /** Accessible label fed to the nav's live-region announcer. */
  readonly label = input<string | undefined>(undefined);
  /**
   * Direct error flag for the link - `true` or a non-empty string marks it
   * invalid (the string doubles as the message). Mirrors `CngxTab.error`.
   */
  readonly error = input<string | boolean>(false);
  /** Optional rich error aggregator for the link. */
  readonly errorAggregator = input<CngxErrorAggregatorContract | undefined>(undefined);

  /**
   * Resolved direct-error message: the `[error]` string when non-empty, else
   * `undefined`. Carried onto the registration handle by reference.
   * `computed` over the input - never written.
   */
  private readonly errorMessage: Signal<string | undefined> = computed(() => {
    const value = this.error();
    return typeof value === 'string' && value !== '' ? value : undefined;
  });

  /**
   * Per-link error fold driving `aria-invalid` and the `--error` class.
   * `true` when the direct `[error]` flag is set OR the optional aggregator
   * wants to reveal (`shouldShow()`, so deferred-reveal validation stays
   * silent until revealed). Mirrors `CngxTab.hasError`.
   */
  protected readonly hasError: Signal<boolean> = computed(
    () => {
      const direct = this.error();
      return (
        (direct !== false && direct !== '') || (this.errorAggregator()?.shouldShow?.() ?? false)
      );
    },
    { equal: Object.is },
  );

  /**
   * Which `aria-current` token the link publishes while it is active.
   * Cascade: this input -> `CngxTabsConfig.linkAriaCurrent`
   * ({@link withTabsLinkAriaCurrent}) -> `'page'`.
   *
   * Use `'true'` when the link owns a *subtree* and stays active for URLs
   * beneath it - a section nav driven by `[cngxTabsRouteSync]` in its
   * prefix mode. WAI-ARIA reserves `page` for the current page itself, so
   * `page` on an ancestor section over-claims: AT reads "current page" for
   * something that is not the page being viewed. A whole nav switches at
   * once via `provideTabsConfigAt(withTabsLinkAriaCurrent('true'))`; this
   * input is the per-link escape hatch.
   *
   * Not derived from the sync directive's match mode on purpose. `selected`
   * has exactly one source, the presenter's `activeId` (Pillar 1); reading
   * a sibling directive's mode here would fork that derivation and couple
   * the atom to a directive it does not otherwise know about.
   */
  readonly ariaCurrent = input<'page' | 'true' | 'location' | 'step' | undefined>(undefined);

  /** Resolved token: input -> config -> `'page'`. */
  protected readonly resolvedAriaCurrent: Signal<'page' | 'true' | 'location' | 'step'> = computed(
    () => this.ariaCurrent() ?? this.config.linkAriaCurrent ?? 'page',
  );

  /** `true` when the presenter's `activeId` equals this link's id. */
  protected readonly selected: Signal<boolean> = computed(
    () => this.host?.activeId() === this.id(),
    { equal: Object.is },
  );

  /**
   * Id of the injected SR error-message descriptor. The `aria-describedby`
   * host binding emits it only while `hasError()` - `aria-hidden` on a
   * directly-referenced node does not suppress it (accname 1.2 traverses
   * the reference), so the id reference itself is gated, not just the
   * span's visibility.
   */
  protected readonly descriptorId: Signal<string> = computed(() => `${this.id()}-desc`);

  // One read per signal per host block: repeated links share one consumer,
  // and the state classes re-read `selected` and `hasError` after other
  // reads, which walks their producer lists.
  protected readonly ariaCurrentAttr: Signal<'page' | 'true' | 'location' | 'step' | null> =
    computed(() => (this.selected() ? this.resolvedAriaCurrent() : null));
  protected readonly ariaInvalid: Signal<'true' | null> = computed(() =>
    this.hasError() ? 'true' : null,
  );
  protected readonly describedBy: Signal<string | null> = computed(() =>
    this.hasError() ? this.descriptorId() : null,
  );

  /** The injected descriptor `<span>`, created in {@link ngOnInit}. */
  private descriptorEl: HTMLElement | null = null;

  /** The leading alert icon, present while {@link hasError} holds. */
  private errorIconEl: HTMLElement | null = null;

  constructor() {
    if (!this.host) {
      throw new CngxRuntimeError(
        'CNGX1045',
        typeof ngDevMode !== 'undefined' &&
          ngDevMode &&
          '[cngxTabLink] must be placed inside <cngx-tab-nav> or an element with [cngxTabGroup].',
      );
    }
    // Mirror the direct-error message into the describedby span. DOM side
    // effect only - no signal writes. Guards until the span exists (created
    // in ngOnInit); errorMessage / descriptorId changes re-run it after.
    effect(() => {
      const el = this.descriptorEl;
      if (el) {
        this.syncDescriptor(el);
      }
    });
    // The anchor is consumer DOM, so the alert icon is built here rather
    // than templated: leading child, `aria-hidden`, so the link's name and
    // its textContent stay the label alone. An after-render effect never
    // runs on the server, so hydration meets the template's own DOM.
    afterRenderEffect({ write: () => this.syncErrorIcon(this.hasError()) });
  }

  ngOnInit(): void {
    // Register in ngOnInit, NOT the constructor: a dynamically-bound `[id]`
    // signal input is not applied until the first change detection, so a
    // constructor read would capture the default auto-id. The handle id is the
    // stable key the nav's route-sync matches the URL segment against.
    const host = this.host!;
    const handle: CngxTabHandle = {
      id: this.id(),
      label: this.label,
      subLabel: signal(undefined),
      disabled: signal(false),
      errorAggregator: this.errorAggregator,
      hasError: this.hasError,
      errorMessage: this.errorMessage,
      closable: signal(undefined),
    };
    host.register(handle);

    // Inject the SR error-message descriptor as a SIBLING of the anchor: a
    // child span would fold into the link's accessible name, so it lives
    // beside it and is reached only via the aria-describedby id.
    const descriptor = this.renderer.createElement('span') as HTMLElement;
    this.renderer.addClass(descriptor, 'cngx-sr-only');
    const parent = this.renderer.parentNode(this.hostEl) as HTMLElement | null;
    if (parent) {
      this.renderer.insertBefore(parent, descriptor, this.renderer.nextSibling(this.hostEl));
    }
    this.descriptorEl = descriptor;
    this.syncDescriptor(descriptor);

    this.destroyRef.onDestroy(() => {
      host.unregister(handle.id, handle);
      if (parent) {
        this.renderer.removeChild(parent, descriptor);
      }
    });
  }

  /**
   * Insert or remove the leading `aria-hidden` alert icon. The svg is
   * legible bare (see `createIconSvgElement`); a styled tab organism sizes
   * it through the `.cngx-tab-link__error-icon` hook.
   */
  private syncErrorIcon(show: boolean): void {
    if (!show) {
      if (this.errorIconEl) {
        this.renderer.removeChild(this.hostEl, this.errorIconEl);
        this.errorIconEl = null;
      }
      return;
    }
    if (this.errorIconEl) {
      return;
    }
    const span = this.renderer.createElement('span') as HTMLElement;
    this.renderer.addClass(span, 'cngx-tab-link__error-icon');
    this.renderer.setAttribute(span, 'aria-hidden', 'true');
    const svg = createIconSvgElement(this.renderer, CNGX_ICON_ALERT, 'cngx-tab-link__icon-svg');
    this.renderer.appendChild(span, svg.element);
    this.renderer.insertBefore(this.hostEl, span, this.hostEl.firstChild);
    this.errorIconEl = span;
  }

  /**
   * Write the current direct-error message into the descriptor span and
   * toggle its `aria-hidden` so a clear link exposes no description. Keeps
   * the span id in sync with {@link descriptorId} (read here so the effect
   * tracks an id change too).
   */
  private syncDescriptor(el: HTMLElement): void {
    this.renderer.setAttribute(el, 'id', this.descriptorId());
    const message = this.errorMessage() ?? '';
    this.renderer.setProperty(el, 'textContent', message);
    if (message) {
      this.renderer.removeAttribute(el, 'aria-hidden');
    } else {
      this.renderer.setAttribute(el, 'aria-hidden', 'true');
    }
  }
}
