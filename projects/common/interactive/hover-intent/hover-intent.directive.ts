import {
  DestroyRef,
  Directive,
  inject,
  InjectionToken,
  Injector,
  input,
  output,
  type Signal,
  signal,
} from '@angular/core';

/**
 * Optional app-wide defaults for `CngxHoverIntent`'s dwell timings. Provide it
 * to move the `enterDelay` / `leaveDelay` fallbacks an organism composes the
 * atom with, without touching the per-instance input surface. Every key is
 * optional - an unset key keeps the atom's literal (120 / 0).
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/hover-intent/hover-intent.directive.ts
 * @since 0.3.0
 */
export interface CngxHoverIntentDefaults {
  /** Fallback for `enterDelay` (ms) when the input is not bound. */
  readonly enterDelay?: number;
  /** Fallback for `leaveDelay` (ms) when the input is not bound. */
  readonly leaveDelay?: number;
}

/**
 * Optional DI fallback for `CngxHoverIntent`'s `enterDelay` / `leaveDelay`
 * input defaults. Resolution is `bound input -> injected default -> literal`
 * (120 / 0). A hostDirective input default cannot be overridden by the host
 * that composes it, so this token is the layered extension point any
 * hover-to-reveal organism uses to set app-wide dwell defaults. `optional`, so
 * standalone `[cngxHoverIntent]` stays byte-identical when the token is absent.
 *
 * ```ts
 * providers: [{ provide: CNGX_HOVER_INTENT_DEFAULTS, useValue: { enterDelay: 200 } }]
 * ```
 *
 * @relatedTo CngxHoverIntent
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/hover-intent/hover-intent.directive.ts
 * @since 0.3.0
 */
export const CNGX_HOVER_INTENT_DEFAULTS = new InjectionToken<CngxHoverIntentDefaults>(
  'CNGX_HOVER_INTENT_DEFAULTS',
);

/**
 * Contract for a directive that composes `CngxHoverIntent` as a host
 * directive and feeds the dwell from its own inputs instead of re-exposing
 * `enterDelay` / `leaveDelay` (a composer of that composer could not expose
 * them further). `CngxSidebar` implements it. Provided by the composer on the
 * same element (`useExisting`), resolved lazily with `self: true`. An
 * `undefined` delay falls back to the atom's own input.
 *
 * @relatedTo CngxHoverIntent, CNGX_HOVER_INTENT_DRIVER
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/hover-intent/hover-intent.directive.ts
 * @since 0.3.0
 */
export interface CngxHoverIntentDriver {
  /** Dwell in ms before `active` settles to `true`; wins over `[enterDelay]`. */
  readonly hoverEnterDelay: Signal<number | undefined>;
  /** Dwell in ms before `active` settles back to `false`; wins over `[leaveDelay]`. */
  readonly hoverLeaveDelay: Signal<number | undefined>;
}

/**
 * Lets a composing directive (`CngxSidebar`) override `CngxHoverIntent`'s
 * `enterDelay` / `leaveDelay` from its own state. Provide it with
 * `useExisting: <composer>` on the element that hosts the atom; see
 * {@link CngxHoverIntentDriver}.
 *
 * @relatedTo CngxHoverIntent
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/hover-intent/hover-intent.directive.ts
 * @since 0.3.0
 */
export const CNGX_HOVER_INTENT_DRIVER = new InjectionToken<CngxHoverIntentDriver>(
  'CngxHoverIntentDriver',
);

/**
 * `true` when a composer on the same element owns the host's `pointerenter`:
 * the atom then ignores its own enter listener and starts the dwell only
 * through {@link CngxHoverIntent.notifyEnter}. `CngxMenuItemSubmenu` provides
 * it so the dwell waits for the pointer gate (a resting pointer never opens a
 * submenu after a keyboard open). Resolved lazily with `self: true`; the
 * leave path is unchanged.
 *
 * @internal
 */
export const CNGX_HOVER_INTENT_ENTER_OWNER = new InjectionToken<boolean>(
  'CNGX_HOVER_INTENT_ENTER_OWNER',
);

/**
 * Debounced hover-intent primitive. Turns raw pointer enter/leave into a
 * boolean signal that flips `true` only after the pointer has rested on the
 * host for `enterDelay` ms of continuous hover, and back to `false` after
 * `leaveDelay` ms of continuous un-hover.
 *
 * A pointer that merely passes over the host never fires: the pending timer
 * is cancelled by the opposite event before it elapses. Use it for
 * hover-to-reveal panels, hover-to-prefetch triggers, or any affordance that
 * reads as nervous when it reacts to an instant `mouseenter`.
 *
 * The `active` signal is read-only - it is derived from pointer events and is
 * never consumer-writable, so it is exposed via `asReadonly()` plus an
 * `intentChange` output rather than a two-way `model()`. Pointer-only, no
 * keyboard surface: hover intent is a mouse concept and carries no ARIA. A
 * consumer that reveals content on `active()` owns the keyboard path to the
 * same content, e.g. `(focusin)` / `(focusout)` forwarded to
 * `notifyEnter()` / `notifyLeave()`, or a separate focus flag.
 *
 * ### Hover to reveal
 * ```html
 * <div cngxHoverIntent #hi="cngxHoverIntent" [enterDelay]="150">
 *   <span>Card</span>
 *   @if (hi.active()) { <div class="detail">…</div> }
 * </div>
 * ```
 *
 * ### Bind the edge
 * ```html
 * <a cngxHoverIntent (intentChange)="$event && prefetch()">Link</a>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/hover-intent/hover-intent.directive.ts
 * @since 0.3.0
 * @relatedTo CngxHoverable, CngxLongPress, CngxExpandable
 * <example-url>/#/common/interactive/hover-intent/hover-to-reveal</example-url>
 * <example-url>/#/common/interactive/hover-intent/hover-to-prefetch</example-url>
 * @axis level atom
 */
@Directive({
  selector: '[cngxHoverIntent]',
  exportAs: 'cngxHoverIntent',
  standalone: true,
  host: {
    '(pointerenter)': 'handleEnter()',
    '(pointerleave)': 'handleLeave()',
  },
})
export class CngxHoverIntent {
  /**
   * Optional app-wide dwell defaults. Declared first so the input initialisers
   * below can source their fallback from it. Absent by default - standalone
   * `[cngxHoverIntent]` then keeps the 120 / 0 literals.
   */
  private readonly defaults = inject(CNGX_HOVER_INTENT_DEFAULTS, { optional: true });

  /** ms of continuous hover before `active` settles to `true`. */
  readonly enterDelay = input<number>(this.defaults?.enterDelay ?? 120);
  /** ms of continuous un-hover before `active` settles back to `false`. */
  readonly leaveDelay = input<number>(this.defaults?.leaveDelay ?? 0);

  private readonly intentState = signal(false);
  /** Debounced hover-intent state. `true` only after `enterDelay` ms of continuous hover. */
  readonly active = this.intentState.asReadonly();

  /** Emitted on every debounced edge: `true` on settle-in, `false` on settle-out. */
  readonly intentChange = output<boolean>();

  private pendingTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly injector = inject(Injector);
  private resolvedDriver: CngxHoverIntentDriver | null | undefined = undefined;
  private driver(): CngxHoverIntentDriver | null {
    if (this.resolvedDriver === undefined) {
      this.resolvedDriver = this.injector.get(CNGX_HOVER_INTENT_DRIVER, null, { self: true });
    }
    return this.resolvedDriver;
  }
  private resolvedEnterOwned: boolean | undefined = undefined;
  private enterOwned(): boolean {
    this.resolvedEnterOwned ??= this.injector.get(CNGX_HOVER_INTENT_ENTER_OWNER, false, {
      self: true,
    });
    return this.resolvedEnterOwned;
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearPending());
  }

  protected handleEnter(): void {
    if (this.enterOwned()) {
      return;
    }
    this.notifyEnter();
  }

  protected handleLeave(): void {
    this.notifyLeave();
  }

  /**
   * Feed a satellite element's `pointerenter` into the debounce. For hosts
   * whose hover surface spans more than the directive's own element (a submenu
   * parent item plus its popover panel), forward the extra element's pointer
   * events here so ONE debounced intent covers the combined surface: an enter
   * on either element cancels a pending leave timer exactly like the host's
   * own listeners, so crossing the gap between the elements never flickers.
   * Also the only enter path of a host whose composer owns the enter
   * (`CngxMenuItemSubmenu`, which feeds it from the pointer-gated highlight).
   */
  notifyEnter(): void {
    this.schedule(true, this.driver()?.hoverEnterDelay() ?? this.enterDelay());
  }

  /** Satellite counterpart to {@link notifyEnter} for `pointerleave`. */
  notifyLeave(): void {
    this.schedule(false, this.driver()?.hoverLeaveDelay() ?? this.leaveDelay());
  }

  private schedule(target: boolean, delay: number): void {
    this.clearPending();
    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = undefined;
      if (this.intentState() === target) {
        return;
      }
      this.intentState.set(target);
      this.intentChange.emit(target);
    }, delay);
  }

  private clearPending(): void {
    if (this.pendingTimer !== undefined) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = undefined;
    }
  }
}
