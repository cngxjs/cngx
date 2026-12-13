import { DOCUMENT } from '@angular/common';
import {
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

import { injectDirection } from '@cngx/core';
import {
  coerceSignal,
  createSlotRegistry,
  hasTransition,
  nextUid,
  onTransitionDone,
  type TransitionDoneHandle,
} from '@cngx/core/utils';
import { cngxDevWarn } from '@cngx/utils';

import {
  ANCHOR_AREA_PROPERTY,
  POSITION_AREA,
  resolveAnchorMargin,
  resolveDirectionalPlacement,
  resolveFloatingPlacement,
  SUPPORTS_ANCHOR,
} from './anchor-positioning';
import { CNGX_POPOVER_ARROW_BOUNDS, type CngxPopoverArrowBounds } from './popover-arrow-bounds';
import { createPopoverHintClaims } from './popover-hint-claims';
import {
  CNGX_POPOVER_PRESENTATION,
  type CngxPopoverPresentationSeam,
} from './popover-presentation';
import {
  CNGX_FLOATING_FALLBACK,
  createFloatingPositioner,
  FLOATING_PLACEMENT,
} from './floating-fallback';
import type {
  ArrowEdge,
  PopoverHaspopup,
  PopoverMode,
  PopoverPlacement,
  PopoverPositionTryFallback,
  PopoverState,
} from './popover.types';

/**
 * @internal Module-level registry of open popovers (insertion-ordered).
 */
const openPopovers = new Set<CngxPopover>();

function setOrRemoveStyle(
  style: CSSStyleDeclaration,
  property: string,
  value: string | null,
): void {
  if (value === null) {
    style.removeProperty(property);
    return;
  }
  style.setProperty(property, value);
}

/**
 * @internal
 * Derive the panel's actual placement relative to the trigger from the live
 * rects. The arrow always sits on the panel edge that *faces* the trigger,
 * so a `position-try-fallbacks` flip (e.g. requested `bottom`, browser
 * resolved to `top` because there is no room below) routes the arrow to the
 * opposite edge without the consumer touching anything.
 *
 * Returns the requested placement's primary edge when the rects overlap -
 * the only case where no clean side is geometrically correct.
 */
function resolveActualEdge(
  trigger: DOMRect,
  panel: DOMRect,
  requested: PopoverPlacement,
): ArrowEdge {
  const tolerance = 4;
  if (panel.top >= trigger.bottom - tolerance) {
    return 'bottom';
  }
  if (panel.bottom <= trigger.top + tolerance) {
    return 'top';
  }
  if (panel.right <= trigger.left + tolerance) {
    return 'left';
  }
  if (panel.left >= trigger.right - tolerance) {
    return 'right';
  }
  return requested.split('-')[0] as ArrowEdge;
}

/** @internal Tracks which Documents already have the global Escape listener. */
const escapeListenerDocs = new WeakSet<Document>();
/** @internal */
function installGlobalEscapeListener(doc: Document): void {
  if (escapeListenerDocs.has(doc)) {
    return;
  }
  escapeListenerDocs.add(doc);
  doc.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || openPopovers.size === 0) {
      return;
    }
    // most-recently-opened wins (relies on Set's insertion-order iteration)
    const last = [...openPopovers].at(-1);
    if (last?.escapeEnabled()) {
      e.stopPropagation();
      last.hide();
    }
  });
}

/** @internal Tracks which Documents already have the global outside-click listener. */
const outsideClickListenerDocs = new WeakSet<Document>();
/** @internal */
function installGlobalOutsideClickListener(doc: Document): void {
  if (outsideClickListenerDocs.has(doc)) {
    return;
  }
  outsideClickListenerDocs.add(doc);
  // Capture phase so the dismiss decision runs before in-popover handlers can
  // stopPropagation. Snapshot the set: hide() mutates `openPopovers` mid-loop.
  doc.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (openPopovers.size === 0) {
        return;
      }
      for (const popover of [...openPopovers]) {
        popover.closeIfOutsidePointerDown(e.target);
      }
    },
    true,
  );
}

/** @internal Tracks which Documents have already warned about missing Popover API. */
const popoverApiWarnedDocs = new WeakSet<Document>();

/**
 * @internal - test hook. Resets the per-Document warning suppression so
 * specs can exercise the warning path against a shared jsdom Document.
 * Do not call from production code.
 */
export function __resetPopoverApiWarnings(doc: Document): void {
  popoverApiWarnedDocs.delete(doc);
}
/** @internal Shared with `CngxTooltip`, which opens its own popover element. */
export function warnMissingPopoverApi(el: HTMLElement, owner: 'cngxPopover' | 'cngxTooltip'): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  const doc = el.ownerDocument;
  if (popoverApiWarnedDocs.has(doc)) {
    return;
  }
  if (typeof el.showPopover !== 'function') {
    popoverApiWarnedDocs.add(doc);
    cngxDevWarn(
      'CNGX1036',
      `[${owner}] the native Popover API is not supported in this browser. ` +
        'Install @oddbird/popover-polyfill and import it in your polyfills:\n\n' +
        '  npm install @oddbird/popover-polyfill\n' +
        '  // polyfills.ts\n' +
        "  import '@oddbird/popover-polyfill';\n",
    );
  }
}

/** @internal Tracks which Documents have already warned about missing Floating-UI middleware. */
const floatingMiddlewareWarnedDocs = new WeakSet<Document>();

/**
 * @internal - test hook. Resets the per-Document warning suppression so
 * specs can exercise the warning path against a shared jsdom Document.
 * Do not call from production code.
 */
export function __resetFloatingMiddlewareWarnings(doc: Document): void {
  floatingMiddlewareWarnedDocs.delete(doc);
}
/** @internal */
function warnMissingFloatingMiddleware(doc: Document): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  if (floatingMiddlewareWarnedDocs.has(doc)) {
    return;
  }
  floatingMiddlewareWarnedDocs.add(doc);
  cngxDevWarn(
    'CNGX1037',
    '[cngxPopover] provideFloatingFallback(computePosition) was registered without middleware. ' +
      'Popovers in browsers without CSS Anchor Positioning will clip against the viewport edge ' +
      'because no flip/shift recovery is configured. Pass middleware on registration:\n\n' +
      "  import { computePosition, flip, shift } from '@floating-ui/dom';\n\n" +
      '  providers: [\n' +
      '    provideFloatingFallback(computePosition, [flip(), shift()]),\n' +
      '  ],\n',
  );
}

/**
 * Signal-driven state machine for the native Popover API.
 *
 * Wraps the browser's `popover` attribute with reactive state,
 * CSS-transition-aware lifecycle, and CSS Anchor Positioning.
 * Pure state machine - contains no trigger logic, no delays.
 *
 * State lifecycle: `closed` → `opening` → `open` → `closing` → `closed`.
 * CSS classes `cngx-popover--opening`, `cngx-popover--open`, and
 * `cngx-popover--closing` are applied to the host for transition hooks.
 * The host is `inert` while `closing`, so a reader and a pointer skip a
 * panel that is fading out.
 *
 * ### Declarative click popover
 * ```html
 * <button [cngxPopoverTrigger]="pop" (click)="pop.toggle()">Menu</button>
 * <div cngxPopover #pop="cngxPopover" placement="bottom-start">
 *   <menu><li>Edit</li><li>Delete</li></menu>
 * </div>
 * ```
 *
 * ### Controlled open state
 * ```html
 * <div cngxPopover [cngxPopoverOpen]="showErrors()" role="alert">
 *   {{ errorSummary() }}
 * </div>
 * ```
 * <example-url>/#/common/interactive/listbox/trigger/select-dropdown</example-url>
 * <example-url>/#/common/popover/click-popover</example-url>
 * <example-url>/#/common/popover/controlled-open</example-url>
 * <example-url>/#/common/popover/escape-mode</example-url>
 * <example-url>/#/common/popover/placement-variants</example-url>
 *
 * ### Collision recovery with `<try-tactic>` fallbacks
 * Apply CSS Anchor Positioning's `position-try-fallbacks` declaratively
 * by binding the new `positionTryFallbacks` input. Each entry is a CSS
 * `<try-tactic>` keyword (or composed pair) written verbatim into the
 * host's `position-try-fallbacks` property. Mirrors the precedent in
 * `@cngx/forms/select` panels.
 *
 * ```html
 * <div cngxPopover
 *      placement="right-start"
 *      [positionTryFallbacks]="['flip-inline', 'flip-block', 'flip-block flip-inline']">
 *   <!-- popover content -->
 * </div>
 * ```
 *
 * When the array is empty (default), the host does not write a
 * `position-try-fallbacks` style - the browser positions the popover at
 * the declared `placement` regardless of viewport clipping.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/popover/popover.directive.ts
 * @since 0.3.0
 * @relatedTo CngxPopoverTrigger, CngxPopoverPanel, CngxTooltip
 * @axis level molecule
 */
@Directive({
  selector: '[cngxPopover]',
  exportAs: 'cngxPopover',
  standalone: true,
  host: {
    '[attr.popover]': 'mode()',
    '[id]': 'id()',
    '[attr.aria-hidden]': '!isVisible()',
    '[attr.data-arrow-placement]': 'resolvedEdge()',
    '[class.cngx-popover--opening]': 'isOpening()',
    '[class.cngx-popover--open]': 'isOpen()',
    '[class.cngx-popover--closing]': 'isClosing()',
    '[style.position-anchor]': 'cssAnchorRef()',
    '[style.--cngx-popover-anchor-offset]': 'cssOffset()',
    '[style.--cngx-popover-arrow-offset]': 'arrowOffset()',
    '(toggle)': 'handleToggle($event)',
  },
})
export class CngxPopover {
  /**
   * Host ElementRef. Public for consumers that need to pass the
   * popover's native element to APIs expecting an `ElementRef`
   * (scroll observers, intersection observers, focus managers, …).
   * Notable consumer: `injectRecycler({ scrollElement: pop.elementRef })`
   * for `@cngx/forms/select` virtualisation - the popover IS the
   * scroll container when `select-base.css`'s `max-height + overflow-y`
   * rules apply.
   */
  readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly elRef = this.elementRef;
  private readonly destroyRef = inject(DestroyRef);
  private readonly doc = inject(DOCUMENT);
  private readonly floatingFallback = inject(CNGX_FLOATING_FALLBACK, { optional: true });
  private readonly _injector = inject(Injector);
  private readonly direction = injectDirection();

  // Armed while a close transition runs; cancelled on destroy so the
  // transitionend listener and fallback timer never outlive the directive.
  private pendingClose: TransitionDoneHandle | null = null;
  // The close fade sets inert on the host only when the host is not inert
  // already: an open modal sheet may hold an inert claim on it as a page
  // sibling, and the end of the fade must not drop that claim.
  private ownsFadeInert = false;
  /**
   * Arrow-bounds contract resolved lazily on first use.
   * Eager inject() would loop: CngxPopover (host directive on the panel)
   * is constructed BEFORE the panel itself, so `useExisting: CngxPopoverPanel`
   * cannot resolve at directive-construction time.
   */
  private _arrowBounds: CngxPopoverArrowBounds | null | undefined = undefined;
  private getArrowBounds(): CngxPopoverArrowBounds | null {
    if (this._arrowBounds === undefined) {
      this._arrowBounds = this._injector.get(CNGX_POPOVER_ARROW_BOUNDS, null);
    }
    return this._arrowBounds;
  }

  /**
   * Presentation seam resolved lazily on first use, same reason as
   * {@link getArrowBounds}: the modifier providing it constructs after this
   * directive. `self: true` keeps a popover nested inside a sheet's host from
   * picking up the outer sheet's seam.
   */
  private _presentationSeam: CngxPopoverPresentationSeam | null | undefined = undefined;
  private presentationSeam(): CngxPopoverPresentationSeam | null {
    if (this._presentationSeam === undefined) {
      this._presentationSeam = this._injector.get(CNGX_POPOVER_PRESENTATION, null, {
        self: true,
      });
    }
    return this._presentationSeam;
  }

  /**
   * `false` while a presentation modifier lays the panel out as a sheet or
   * fullscreen. Gates every anchor, margin, fallback and floating write:
   * inline styles beat author CSS, so the sheet stylesheet cannot win
   * against them.
   */
  private readonly anchored = computed(
    () => (this.presentationSeam()?.presentation() ?? 'anchored') === 'anchored',
  );

  // Re-entrancy guard for hide(): a hide() / toggle() from inside the
  // seam's onHide() must not start a second close.
  private hiding = false;

  /** Anchor-relative placement. */
  readonly placement = input<PopoverPlacement>('bottom');

  /**
   * CSS `<try-tactic>` fallbacks for `position-try-fallbacks`. Unbound
   * (default) defers to a composer claim ({@link claimPositionTryFallbacks},
   * a menu trigger claims a flip chain), else writes nothing. A bound
   * empty array writes nothing and opts out of every claim. Non-empty
   * entries are written verbatim, comma-joined, in declaration order.
   * Spec-compatible vocabulary only (no cngx placement tokens).
   */
  readonly positionTryFallbacks = input<readonly PopoverPositionTryFallback[] | undefined>(
    undefined,
  );

  /**
   * Gap between anchor and popover in px, on the placement's main axis
   * (block axis for `top` / `bottom`, inline axis for `left` / `right`);
   * the cross axis stays flush. Same on both positioning engines.
   */
  readonly offset = input(8);

  /**
   * Whether Escape key dismisses the popover. Bind a `Signal<boolean>` (not
   * its value) when the gate flips inside an event handler: the popover then
   * reads it at keydown time, so an Escape right after the flip, before the
   * next change detection, already sees the new value.
   */
  readonly closeOnEscape = input<boolean | Signal<boolean>>(true);

  /**
   * Current Escape gate, resolved from {@link closeOnEscape}. Read it instead
   * of the input: a bound signal is read live.
   */
  readonly escapeEnabled: Signal<boolean> = computed(() => coerceSignal(this.closeOnEscape())());

  /**
   * Whether a `pointerdown` outside both the popover and its anchor (trigger)
   * dismisses it - menu / listbox light-dismiss. Opt-in (default `false`) so
   * existing manual-mode popovers keep full control; the anchor is excluded so
   * a click on the trigger toggles via the trigger's own handler instead of
   * being closed here and immediately reopened.
   */
  readonly closeOnOutsideClick = input(false);

  /** Native popover mode. `'manual'` for full control, `'auto'` for browser light dismiss. */
  readonly mode = input<PopoverMode>('manual');

  /**
   * Controlled open state. When set, drives the popover reactively.
   * `undefined` = uncontrolled (default).
   */
  readonly controlledOpen = input<boolean | undefined>(undefined, {
    alias: 'cngxPopoverOpen',
  });

  /**
   * When `true` (default), opening this popover closes any other open
   * `CngxPopover` instance. Set to `false` to allow multiple popovers
   * open simultaneously.
   *
   * Exclusivity governs sibling popovers only: a popover nested inside
   * another open popover (a select panel or submenu opening within a
   * popover-hosted surface) is that container's child, not a rival, and
   * never evicts its ancestor.
   */
  readonly exclusive = input(true);

  /**
   * Emits once each time the popover opens: at the end of `show()`, in the
   * caller's task, after the native `showPopover()` call. A `show()` that
   * returns early (already open, no Popover API) emits nothing. Bind it to
   * react to the open as an event instead of watching `state` in an effect.
   */
  readonly opened = output<void>();

  /**
   * Emits once each time the popover reaches `closed`: after `hide()` (at
   * the end of the exit transition when there is one) and after the
   * browser's own light dismiss. A no-op `hide()` and the teardown on
   * destroy emit nothing.
   */
  readonly closed = output<void>();

  /**
   * Programmatic override of {@link exclusive}. `null` (default) defers to the
   * `[exclusive]` input; a boolean wins over it. Lets a composing organism
   * (e.g. a submenu wiring in `@cngx/ui/context-menu`) open a nested panel
   * non-exclusively without a consumer-side `[exclusive]="false"` handgrip.
   * Controlled+uncontrolled derivation: {@link effectiveExclusive} resolves
   * the override first, then the input.
   */
  private readonly exclusiveOverrideState = signal<boolean | null>(null);

  /**
   * @internal Read-only view of the programmatic {@link exclusive} override.
   * Written via {@link setExclusiveOverride}.
   */
  readonly exclusiveOverride = this.exclusiveOverrideState.asReadonly();

  /** Effective exclusivity - override wins, else the `[exclusive]` input. */
  private readonly effectiveExclusive = computed<boolean>(
    () => this.exclusiveOverride() ?? this.exclusive(),
  );

  /**
   * Programmatic override of {@link placement}. `null` (default) defers to the
   * `[placement]` input; a value wins over it. Lets a composing organism (the
   * submenu wiring in `@cngx/ui/context-menu`) flank a nested panel to the
   * inline-end without a consumer-side `[placement]` handgrip. Mirrors
   * {@link exclusiveOverride}; {@link effectivePlacement} resolves the override
   * first, then the input.
   */
  private readonly placementOverrideState = signal<PopoverPlacement | null>(null);

  /**
   * @internal Read-only view of the programmatic {@link placement} override.
   * Written via {@link setPlacementOverride}.
   */
  readonly placementOverride = this.placementOverrideState.asReadonly();

  /**
   * Effective placement for the CSS-anchor path - override wins, else the
   * `[placement]` input, then fully mirrored against the ambient writing
   * direction. Feeds the `POSITION_AREA` write, the token-split arrow edge,
   * and `resolveActualEdge`: `POSITION_AREA` uses physical keywords with no
   * direction awareness, so the whole mirror happens here. A submenu that
   * flanks inline-end under `ltr` flanks the physically-opposite side under
   * `rtl`, matching the shipped keyboard direction-awareness.
   */
  private readonly effectivePlacement = computed<PopoverPlacement>(() =>
    resolveDirectionalPlacement(this.placementOverride() ?? this.placement(), this.direction()),
  );

  /**
   * Effective placement for the floating-ui fallback path - the same source
   * as {@link effectivePlacement} but mirrored side-only. `@floating-ui/dom`
   * flips the inline alignment of vertical placements under `rtl` itself, so
   * feeding it the fully-mirrored token would double-flip `top-start` /
   * `bottom-end`. This path mirrors the side and defers alignment to
   * floating-ui.
   */
  private readonly floatingPlacement = computed<PopoverPlacement>(() =>
    resolveFloatingPlacement(this.placementOverride() ?? this.placement(), this.direction()),
  );

  /**
   * Programmatic override of {@link positionTryFallbacks}, paired with
   * {@link placementOverride} so a submenu wiring installs the flip chain too.
   * `null` (default) defers to the `[positionTryFallbacks]` input, then to
   * the last live composer claim ({@link claimPositionTryFallbacks}).
   */
  private readonly positionTryFallbacksOverrideState = signal<
    readonly PopoverPositionTryFallback[] | null
  >(null);

  /**
   * @internal Read-only view of the programmatic {@link positionTryFallbacks}
   * override. Written via {@link setPositionTryFallbacksOverride}.
   */
  readonly positionTryFallbacksOverride = this.positionTryFallbacksOverrideState.asReadonly();

  /** Owner-keyed claims behind the composer default of {@link positionTryFallbacks}. */
  private readonly positionTryFallbacksClaims =
    createPopoverHintClaims<readonly PopoverPositionTryFallback[]>();

  /**
   * Effective try-fallbacks: the override, else the `[positionTryFallbacks]`
   * input, else the last live composer claim, else none.
   */
  private readonly effectivePositionTryFallbacks = computed<readonly PopoverPositionTryFallback[]>(
    () =>
      this.positionTryFallbacksOverride() ??
      this.positionTryFallbacks() ??
      this.positionTryFallbacksClaims.current() ??
      [],
  );

  private readonly stateSignal = signal<PopoverState>('closed');
  private readonly idSignal = signal(nextUid('cngx-popover'));

  /** Current lifecycle state. */
  readonly state = this.stateSignal.asReadonly();

  /** Unique auto-generated ID for this popover instance. */
  readonly id = this.idSignal.asReadonly();

  /** Backing state for {@link focusOrigin}. */
  private readonly focusOriginState = signal<HTMLElement | null>(null);

  /**
   * The element that held focus when {@link show} was entered, captured
   * synchronously BEFORE the native `showPopover()` call - content
   * autofocus inside the panel therefore cannot displace it.
   * `CngxPopoverTrigger`'s `restoreFocus` reads it as the restore
   * target; cleared on finalize.
   */
  readonly focusOrigin = this.focusOriginState.asReadonly();

  /**
   * @internal Single close-listener slot, claimed by `CngxPopoverTrigger`
   * through {@link registerCloseListener}. Last registration wins, like the
   * implicit anchor slot: one trigger per popover.
   */
  private readonly closeListenerSlot = createSlotRegistry<(origin: HTMLElement | null) => void>();

  /**
   * Implicit anchor slot, written by `CngxPopoverTrigger` and composing
   * organisms via {@link setAnchorElement}.
   */
  private readonly anchorElementState = signal<HTMLElement | null>(null);

  /**
   * @internal The implicit anchor ({@link setAnchorElement}) even while an
   * explicit anchor shadows it. Read by `CngxPopoverSheet` only: its focus
   * fallback needs a focusable opener when the explicit anchor is a
   * non-focusable box.
   */
  readonly implicitAnchorElement = this.anchorElementState.asReadonly();

  /** Explicit anchor slot, claimed by `CngxPopoverAnchor`. */
  private readonly explicitAnchorElementSlot = createSlotRegistry<HTMLElement>();

  /**
   * The element a `CngxPopoverAnchor` registered via
   * {@link registerAnchorElement}, or `null`. While non-null it shadows
   * the implicit anchor and `CngxPopoverTrigger` yields its
   * `anchor-name`.
   */
  readonly explicitAnchorElement = this.explicitAnchorElementSlot.current;

  /**
   * The anchor element for Floating UI fallback positioning, the
   * arrow-offset geometry and the outside-click guard. Precedence: the
   * explicit anchor ({@link registerAnchorElement}, `CngxPopoverAnchor`)
   * wins over the implicit one ({@link setAnchorElement},
   * `CngxPopoverTrigger` or a composing organism).
   */
  readonly anchorElement = computed<HTMLElement | null>(
    () => this.explicitAnchorElement() ?? this.anchorElementState(),
  );

  /**
   * Inline-axis position the arrow ornament should sit at, expressed as
   * a CSS length pinned to the anchor's centre. Computed from
   * `anchorElement()` + the panel's own bounding box on every show /
   * reposition / window resize.
   *
   * Why a JS-computed CSS variable instead of `anchor(center)` in the
   * arrow's stylesheet: CSS Anchor Positioning's `anchor()` function does
   * not resolve from descendants of a top-layer element back to anchors
   * in the regular document flow. The panel itself can anchor to the
   * trigger, but the arrow inside the panel cannot. Writing the offset
   * from JS sidesteps that limitation and works identically in the
   * CSS-Anchor path and the Floating-UI fallback path.
   */
  private readonly _arrowOffset = signal<string | null>(null);

  /**
   * Public read-only view of the arrow's inline-axis offset (`<px>` or
   * `null` before the first geometry read). Consumers projecting a
   * `cngxPopoverArrow` template use this to render their own glyph at
   * the same coordinate the default arrow ornament would.
   */
  readonly arrowOffset = computed(() => (this.anchored() ? this._arrowOffset() : null));

  /** Owner-keyed claims behind {@link haspopup}. */
  private readonly haspopupClaims = createPopoverHintClaims<PopoverHaspopup>();

  /**
   * Hint for the `CngxPopoverTrigger`'s `aria-haspopup` value. Composers
   * such as `CngxPopoverPanel` claim it via {@link claimHaspopup} so any
   * trigger pointing at the popover defaults to the right role without
   * the consumer having to set `haspopup` on every trigger element. With
   * several composers the last live claim wins, and a release keeps the
   * others. Consumer-supplied `haspopup` on the trigger still wins.
   */
  readonly haspopup = computed<PopoverHaspopup | undefined>(() =>
    // A sheet or fullscreen presentation is a modal dialog, whatever a
    // composer claimed for the anchored layout.
    this.anchored() ? this.haspopupClaims.current() : 'dialog',
  );

  /** Owner-keyed claims behind {@link controlsHint}: each holds an id source. */
  private readonly controlsClaims = createPopoverHintClaims<Signal<string>>();

  /**
   * Hint for the `CngxPopoverTrigger`'s `aria-controls` value: the id of the
   * popup element inside the popover (a `role="menu"`), read from the source
   * a composer claims via {@link claimControls}. Derived, so a change of
   * that source id reaches every trigger without another claim. The last
   * live claim wins. `null` in a sheet or fullscreen presentation, where the
   * popup is the dialog itself, so the trigger names the popover. A
   * `controls` bound on the trigger still wins.
   */
  readonly controlsHint = computed<string | null>(() =>
    this.anchored() ? (this.controlsClaims.current()?.() ?? null) : null,
  );

  /** Owner-keyed claims behind {@link restoreFocusHint}. */
  private readonly restoreFocusClaims = createPopoverHintClaims<boolean>();

  /**
   * Hint for the `CngxPopoverTrigger`'s focus return on close, used when the
   * trigger binds no `[restoreFocus]`. Composers claim it via
   * {@link claimRestoreFocus}: `CngxPopoverPanel` claims `true` (dialog
   * pattern), a menu trigger claims `false` because its focus stack restores.
   * The last live claim wins. `false` in a sheet or fullscreen presentation,
   * where `CngxPopoverSheet` restores focus itself.
   */
  readonly restoreFocusHint = computed<boolean | undefined>(() =>
    this.anchored() ? this.restoreFocusClaims.current() : false,
  );

  protected readonly isOpening = computed(() => this.stateSignal() === 'opening');
  protected readonly isOpen = computed(() => this.stateSignal() === 'open');
  protected readonly isClosing = computed(() => this.stateSignal() === 'closing');
  readonly isVisible = computed(() => this.stateSignal() !== 'closed');
  /**
   * Whether the popover counts as expanded for its trigger's `aria-expanded`:
   * `true` while `opening` or `open`. Unlike {@link isVisible} it turns
   * `false` as soon as the popover starts `closing`, so a trigger that gets
   * focus back during the close animation already reads collapsed.
   */
  readonly isExpanded = computed(
    () => this.stateSignal() === 'opening' || this.stateSignal() === 'open',
  );

  protected readonly cssAnchorRef = computed(() =>
    SUPPORTS_ANCHOR && this.anchored() ? `--cngx-pop-${this.idSignal()}` : null,
  );

  /**
   * Primary edge of the placement, written from the live trigger and panel
   * rects so the arrow lands on the side that actually faces the trigger.
   * Falls back to the requested placement's edge before the first geometry
   * read so the arrow CSS rules still match on the very first paint.
   * Browsers normalise compound `position-area` values to a
   * non-deterministic keyword order; an explicit attribute is the stable
   * hook for the arrow stylesheet.
   */
  private readonly resolvedEdgeSignal = signal<ArrowEdge | null>(null);

  /**
   * Primary edge of the panel facing the trigger after browser-driven
   * shift / flip recovery. `top` | `bottom` | `left` | `right`. Public
   * so consumers projecting a `cngxPopoverArrow` template can rotate
   * their own glyph to match the rendered placement.
   */
  readonly resolvedEdge = computed<ArrowEdge>(
    () =>
      (this.anchored() ? this.resolvedEdgeSignal() : null) ??
      (this.effectivePlacement().split('-')[0] as ArrowEdge),
  );

  protected readonly cssMargin = computed(() =>
    SUPPORTS_ANCHOR && this.anchored()
      ? resolveAnchorMargin(this.effectivePlacement(), this.offset())
      : null,
  );

  /**
   * The same offset as one length, for `calc()` consumers: the margin above
   * is a shorthand (`8px 0`) and cannot be multiplied. The sheet skin caps
   * an anchored sheet with it.
   */
  protected readonly cssOffset = computed(() =>
    SUPPORTS_ANCHOR && this.anchored() ? `${this.offset()}px` : null,
  );

  /**
   * Comma-joined `position-try-fallbacks` value, or `null` to skip the
   * style write. Written by `writeAnchorPlacement()` so empty / cleared lists
   * drop the property cleanly. Unsupported browsers ignore the unknown
   * property - gating on `SUPPORTS_ANCHOR` would only suppress a harmless write.
   */
  protected readonly cssPositionTryFallbacks = computed(() => {
    if (!this.anchored()) {
      return null;
    }
    const list = this.effectivePositionTryFallbacks();
    return list.length > 0 ? list.join(', ') : null;
  });

  constructor() {
    // One writer for the placement-derived anchor styles: this effect and
    // show(), which must not wait for change detection before showPopover().
    effect(() => this.writeAnchorPlacement());
    // A presentation flip while open: leaving the anchored layout stops the
    // floating engine (the arrow geometry is gated in its computeds); coming
    // back re-positions right away instead of waiting for the next scroll or
    // resize.
    effect(() => {
      const anchored = this.anchored();
      untracked(() => {
        if (this.stateSignal() === 'closed') {
          return;
        }
        if (!anchored) {
          this.floatingPositioner?.stop();
          this.clearFloatingPosition();
          return;
        }
        this.applyFloatingPosition();
        this.cancelArrowFrame();
        this.arrowFrame = requestAnimationFrame(() => {
          this.arrowFrame = null;
          this.updateArrowOffset();
        });
      });
    });
    this.destroyRef.onDestroy(() => this.cancelArrowFrame());
    effect(() => {
      const desired = this.controlledOpen();
      if (desired === undefined) {
        return;
      }
      // show()/hide() read state, exclusivity, anchoring and the seam; none
      // of those may become a dependency - only `controlledOpen` drives this.
      const current = untracked(() => this.stateSignal());
      if (desired && current === 'closed') {
        untracked(() => this.show());
      }
      if (!desired && (current === 'open' || current === 'opening')) {
        untracked(() => this.hide());
      }
    });

    this.destroyRef.onDestroy(() => {
      // finalize() disarms pendingClose; a 'closed' state means it already
      // ran and the handle is gone. An output cannot emit on a destroyed
      // directive, so the teardown close stays silent.
      if (this.stateSignal() !== 'closed') {
        this.finalize(false);
      }
    });

    // Recompute arrow offset on viewport resize while the popover is open.
    // takeUntilDestroyed handles teardown so finalize() does not need an
    // explicit removeEventListener pair.
    const view = this.doc.defaultView;
    if (view) {
      fromEvent(view, 'resize')
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          if (this.stateSignal() !== 'closed') {
            this.updateArrowOffset();
          }
        });
    }
  }

  /** Open the popover. No-op if not `closed`. */
  show(): void {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      warnMissingPopoverApi(this.elRef.nativeElement, 'cngxPopover');
    }
    if (this.stateSignal() !== 'closed') {
      return;
    }
    // Without the native Popover API (no polyfill) the open cannot happen.
    // Bail before any state change, so the popover stays closed and can open
    // once a polyfill lands instead of latching in 'opening'.
    if (typeof this.elRef.nativeElement.showPopover !== 'function') {
      return;
    }
    // Snapshot the pre-open focus target before showPopover() runs -
    // autofocus content inside the panel lands right after that call,
    // and a post-CD capture (the trigger's effect) would store the
    // panel content instead of the element to restore to.
    this.focusOriginState.set(this.doc.activeElement as HTMLElement | null);
    if (this.effectiveExclusive()) {
      // Snapshot the set: hide() mutates `openPopovers` mid-loop. An ancestor
      // is this popover's container, not a rival - hiding it would take this
      // panel down with it (the ancestor's display: none cascades).
      for (const other of [...openPopovers]) {
        if (other !== this && !other.elRef.nativeElement.contains(this.elRef.nativeElement)) {
          other.hide();
        }
      }
    }
    openPopovers.add(this);
    this.stateSignal.set('opening');
    if (!this.anchored()) {
      this.clearFloatingPosition();
    }
    // A placement or try-fallback override set in this turn reaches the
    // effect only on the next change detection; the first frame must not
    // paint at the previous placement.
    untracked(() => this.writeAnchorPlacement());
    this.elRef.nativeElement.showPopover();
    // The host binding writes aria-hidden on the next change detection; the
    // seam may move focus into the panel right now, which must not land
    // under a stale aria-hidden="true".
    this.elRef.nativeElement.setAttribute('aria-hidden', 'false');
    this.presentationSeam()?.onShown();
    installGlobalEscapeListener(this.doc);
    installGlobalOutsideClickListener(this.doc);
    this.applyFloatingPosition();
    requestAnimationFrame(() => {
      if (this.stateSignal() === 'opening') {
        this.stateSignal.set('open');
      }
      // After layout settles the browser's anchor / shift recovery has
      // already placed the panel; reading its rect now reflects the
      // final position the arrow needs to point at. The panel-side
      // border-radius arrives through CNGX_POPOVER_ARROW_BOUNDS - no
      // getComputedStyle read on this directive's side.
      this.updateArrowOffset();
    });
    this.opened.emit();
  }

  /**
   * Writes `position-area`, `position-try-fallbacks` and the anchor margin from
   * their computeds. `position-area` goes through a style call because its
   * property name differs per browser (`ANCHOR_AREA_PROPERTY`).
   */
  private writeAnchorPlacement(): void {
    const style = this.elRef.nativeElement.style;
    const anchored = this.anchored();
    const area = SUPPORTS_ANCHOR && anchored ? POSITION_AREA[this.effectivePlacement()] : null;
    setOrRemoveStyle(style, ANCHOR_AREA_PROPERTY, area);
    setOrRemoveStyle(style, 'position-try-fallbacks', this.cssPositionTryFallbacks());
    setOrRemoveStyle(style, '--cngx-popover-anchor-margin', this.cssMargin());
  }

  /** Close the popover. No-op if already `closed` or `closing`. */
  hide(): void {
    if (this.stateSignal() === 'closed' || this.stateSignal() === 'closing') {
      return;
    }
    if (this.hiding) {
      return;
    }
    this.hiding = true;
    try {
      this.presentationSeam()?.onHide();
      this.startClosing();
    } finally {
      this.hiding = false;
    }
  }

  /** Toggle between open and closed. */
  toggle(): void {
    if (this.stateSignal() === 'closed') {
      this.show();
    } else {
      this.hide();
    }
  }

  /**
   * Register the anchor element for fallback positioning and arrow
   * geometry, or clear it with `null`. Called by `CngxPopoverTrigger`
   * on registration/destroy and by composing organisms that anchor a
   * panel to a virtual element (context-menu pointer coords).
   */
  setAnchorElement(element: HTMLElement | null): void {
    this.anchorElementState.set(element);
  }

  /**
   * Release the implicit anchor slot - but only while `element` still
   * holds it. A trigger destroyed after another writer claimed the slot
   * leaves that writer untouched.
   */
  releaseAnchorElement(element: HTMLElement): void {
    this.anchorElementState.update((held) => (held === element ? null : held));
  }

  /**
   * Claim the explicit anchor slot. Called by `CngxPopoverAnchor`; last
   * registration wins. The explicit anchor shadows every
   * {@link setAnchorElement} writer (trigger, submenu, context-menu
   * virtual anchor) for positioning, arrow geometry and outside-click
   * handling until it is unregistered.
   */
  registerAnchorElement(element: HTMLElement): void {
    this.explicitAnchorElementSlot.register(element);
  }

  /**
   * Release the explicit anchor slot - but only while `element` still
   * holds it. A stale anchor releasing after a successor registered is
   * a no-op.
   */
  unregisterAnchorElement(element: HTMLElement): void {
    this.explicitAnchorElementSlot.unregister(element);
  }

  /**
   * Claim the `aria-haspopup` hint triggers fall back to when the consumer
   * sets none. Composers (`CngxPopoverPanel`, menu wirings) claim with
   * themselves as `owner` and release on destroy. The last live claim wins;
   * a re-claim by the same owner replaces its earlier one.
   */
  claimHaspopup(owner: object, value: PopoverHaspopup): void {
    this.haspopupClaims.claim(owner, value);
  }

  /**
   * Release `owner`'s `aria-haspopup` claim. Release removes only this
   * owner's claim, so a co-composer's hint survives it.
   */
  releaseHaspopup(owner: object): void {
    this.haspopupClaims.release(owner);
  }

  /**
   * Claim the id source triggers name in `aria-controls` when the consumer
   * sets none. Composers (menu wirings) pass the popup element's id Signal,
   * not its value. The last live claim wins; a re-claim by the same owner
   * replaces its earlier one.
   */
  claimControls(owner: object, source: Signal<string>): void {
    this.controlsClaims.claim(owner, source);
  }

  /**
   * Release `owner`'s `aria-controls` claim. Release removes only this
   * owner's claim, so a co-composer's hint survives it.
   */
  releaseControls(owner: object): void {
    this.controlsClaims.release(owner);
  }

  /**
   * Claim the `position-try-fallbacks` chain the popover falls back to
   * while the consumer binds no `[positionTryFallbacks]`. Composers (menu
   * wirings) claim with themselves as `owner` and release on destroy. The
   * last live claim wins; a re-claim by the same owner replaces its
   * earlier one. A bound list, including an empty one, wins over every
   * claim.
   */
  claimPositionTryFallbacks(owner: object, value: readonly PopoverPositionTryFallback[]): void {
    this.positionTryFallbacksClaims.claim(owner, value);
  }

  /**
   * Release `owner`'s `position-try-fallbacks` claim. Release removes only
   * this owner's claim, so a co-composer's chain survives it.
   */
  releasePositionTryFallbacks(owner: object): void {
    this.positionTryFallbacksClaims.release(owner);
  }

  /**
   * Claim the focus-return hint triggers fall back to when the consumer
   * binds no `[restoreFocus]`. The last live claim wins; a re-claim by the
   * same owner replaces its earlier one.
   */
  claimRestoreFocus(owner: object, value: boolean): void {
    this.restoreFocusClaims.claim(owner, value);
  }

  /**
   * Release `owner`'s focus-return claim. Release removes only this owner's
   * claim, so a co-composer's hint survives it.
   */
  releaseRestoreFocus(owner: object): void {
    this.restoreFocusClaims.release(owner);
  }

  /**
   * @internal Install the listener `finalize()` calls synchronously at the
   * end of every close, with the {@link focusOrigin} captured before it is
   * cleared. Runs on every close path (`hide()`, light dismiss), so a close
   * that lands before the next change detection pass still reaches it. A
   * fading close also calls it once at its start, in the `closing` state and
   * before the panel turns `inert`, with the same origin.
   * Replacing a different live listener warns in dev mode (CNGX1081).
   */
  registerCloseListener(fn: (origin: HTMLElement | null) => void): void {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      const current = untracked(() => this.closeListenerSlot.current());
      if (current && current !== fn) {
        cngxDevWarn(
          'CNGX1081',
          '[cngxPopover] a second CngxPopoverTrigger registered on this popover and replaced ' +
            'the first one. Only the last-registered trigger restores focus on close, so bind ' +
            'one CngxPopoverTrigger per popover.',
          this.popoverElement,
        );
      }
    }
    this.closeListenerSlot.register(fn);
  }

  /**
   * @internal Release `fn`. Clears the slot only while `fn` still holds it,
   * so a stale trigger's teardown leaves a successor registered.
   */
  releaseCloseListener(fn: (origin: HTMLElement | null) => void): void {
    this.closeListenerSlot.unregister(fn);
  }

  /**
   * @internal Install or clear the programmatic {@link exclusive} override.
   * `null` defers back to the `[exclusive]` input.
   */
  setExclusiveOverride(value: boolean | null): void {
    this.exclusiveOverrideState.set(value);
  }

  /**
   * @internal Install or clear the programmatic {@link placement} override.
   * `null` defers back to the `[placement]` input.
   */
  setPlacementOverride(value: PopoverPlacement | null): void {
    this.placementOverrideState.set(value);
  }

  /**
   * @internal Install or clear the programmatic {@link positionTryFallbacks}
   * override. `null` defers back to the `[positionTryFallbacks]` input, then
   * to the last live composer claim.
   */
  setPositionTryFallbacksOverride(value: readonly PopoverPositionTryFallback[] | null): void {
    this.positionTryFallbacksOverrideState.set(value);
  }

  protected handleToggle(e: ToggleEvent): void {
    // Sync with browser when it closes the popover (e.g. popover="auto" light
    // dismiss). Must run the full finalize() teardown, not just the state
    // write: a bare state sync leaves the instance in the module registry,
    // where it swallows the next Escape and leaks past destroy.
    if (e.newState === 'closed' && this.stateSignal() !== 'closed') {
      this.finalize();
    }
  }

  /**
   * @internal Called by the global outside-click listener for every open
   * popover. Hides this one when it opted into `closeOnOutsideClick` and the
   * pointerdown landed outside its panel, its anchor and its trigger (the
   * implicit anchor holder, which differs from the anchor while a
   * `CngxPopoverAnchor` holds the popover).
   */
  closeIfOutsidePointerDown(target: EventTarget | null): void {
    // Outside a sheet the presentation modifier owns the tap and routes it
    // through its close request; hiding here would bypass that policy.
    if (!this.closeOnOutsideClick() || !this.anchored()) {
      return;
    }
    const node = target as Node | null;
    const panel = this.popoverElement;
    const anchor = this.anchorElement();
    const trigger = this.anchorElementState();
    if (panel.contains(node) || anchor?.contains(node) || trigger?.contains(node)) {
      return;
    }
    this.hide();
  }

  /**
   * Shared fallback engine - offset middleware, scroll/resize re-run while
   * open, state-guarded writes. `null` when no fallback is provided.
   */
  private readonly floatingPositioner = this.floatingFallback
    ? createFloatingPositioner({
        fallback: this.floatingFallback,
        getAnchor: () => this.anchorElement(),
        getElement: () => this.popoverElement,
        getPlacement: () => FLOATING_PLACEMENT[this.floatingPlacement()],
        getOffset: () => this.offset(),
        // A position request in flight when the panel leaves the anchored
        // layout must not land on the sheet.
        isOpen: () => this.stateSignal() !== 'closed' && this.anchored(),
        onPositioned: () => this.updateArrowOffset(),
      })
    : null;

  /**
   * Apply Floating UI positioning when CSS Anchor is not supported
   * and the consumer has provided the fallback via `provideFloatingFallback()`.
   */
  private applyFloatingPosition(): void {
    if (SUPPORTS_ANCHOR || !this.floatingPositioner || !this.anchored()) {
      return;
    }
    if (!this.anchorElement()) {
      return;
    }
    if (
      typeof ngDevMode !== 'undefined' &&
      ngDevMode &&
      (this.floatingFallback?.middleware ?? []).length === 0
    ) {
      warnMissingFloatingMiddleware(this.popoverElement.ownerDocument);
    }
    this.floatingPositioner.start();
  }

  /**
   * Recompute the arrow's edge and inline offset from the live anchor and
   * panel rects. The resolved edge captures any browser-driven flip; the
   * offset is clamped inside the panel's rounded-corner bounds so the
   * arrow's base stays flush with the panel's straight edge even when the
   * anchor sits outside the panel's inline extent.
   */
  private updateArrowOffset(): void {
    if (!this.anchored()) {
      return;
    }
    const anchor = this.anchorElement();
    if (!anchor) {
      this._arrowOffset.set(null);
      this.resolvedEdgeSignal.set(null);
      return;
    }
    const panel = this.elRef.nativeElement;
    const panelRect = panel.getBoundingClientRect();
    if (panelRect.width === 0 || panelRect.height === 0) {
      this._arrowOffset.set(null);
      this.resolvedEdgeSignal.set(null);
      return;
    }
    const triggerRect = anchor.getBoundingClientRect();
    const edge = resolveActualEdge(triggerRect, panelRect, this.effectivePlacement());
    this.resolvedEdgeSignal.set(edge);
    const horizontal = edge === 'top' || edge === 'bottom';
    const triggerCentre = horizontal
      ? triggerRect.left + triggerRect.width / 2
      : triggerRect.top + triggerRect.height / 2;
    const panelStart = horizontal ? panelRect.left : panelRect.top;
    const panelDim = horizontal ? panelRect.width : panelRect.height;
    const radius = this.getArrowBounds()?.borderRadius ?? 12;
    const raw = triggerCentre - panelStart;
    const clamped = Math.max(radius, Math.min(raw, panelDim - radius));
    this._arrowOffset.set(`${clamped}px`);
  }

  private arrowFrame: number | null = null;

  // The floating fallback writes inline left/top, which beat any stylesheet;
  // a sheet opened after an anchored open must not inherit them.
  private clearFloatingPosition(): void {
    if (!this.floatingPositioner) {
      return;
    }
    this.popoverElement.style.removeProperty('left');
    this.popoverElement.style.removeProperty('top');
  }

  private cancelArrowFrame(): void {
    if (this.arrowFrame !== null) {
      cancelAnimationFrame(this.arrowFrame);
      this.arrowFrame = null;
    }
  }

  private get popoverElement(): HTMLElement {
    return this.elRef.nativeElement;
  }

  private startClosing(): void {
    // Cascade to open descendants: the ancestor's display: none would take
    // their panels down visually while state, ARIA, and the registry still
    // said open - and the next Escape would route to an invisible panel.
    const host = this.popoverElement;
    for (const other of [...openPopovers]) {
      if (other !== this && host.contains(other.popoverElement)) {
        other.hide();
      }
    }
    if (hasTransition(this.popoverElement)) {
      this.stateSignal.set('closing');
      // Restore focus while the panel is still live: the fade inert would
      // otherwise drop a focused descendant to body until finalize().
      untracked(() => this.closeListenerSlot.current()?.(this.focusOriginState()));
      this.claimFadeInert();
      this.pendingClose = onTransitionDone(this.popoverElement, () => this.finalize());
    } else {
      this.finalize();
    }
  }

  private claimFadeInert(): void {
    const el = this.popoverElement;
    if (el.hasAttribute('inert')) {
      return;
    }
    el.setAttribute('inert', '');
    this.ownsFadeInert = true;
  }

  private releaseFadeInert(): void {
    if (!this.ownsFadeInert) {
      return;
    }
    this.ownsFadeInert = false;
    this.popoverElement.removeAttribute('inert');
  }

  private finalize(emit = true): void {
    const wasClosed = this.stateSignal() === 'closed';
    // Disarm any pending close wait no matter which path got here - the
    // browser's own light dismiss routes through handleToggle straight to
    // finalize(), and a stale armed handle would force-close a reopened
    // panel when its fallback timer fires.
    this.pendingClose?.cancel();
    this.pendingClose = null;
    this.floatingPositioner?.stop();
    openPopovers.delete(this);
    this._arrowOffset.set(null);
    this.resolvedEdgeSignal.set(null);
    const origin = untracked(() => this.focusOriginState());
    this.focusOriginState.set(null);
    const el = this.popoverElement;
    // Move focus out of the panel BEFORE it flips to aria-hidden (state ->
    // 'closed'). Closing while a descendant (e.g. the close button, or a
    // control reached by keyboard) still holds focus would trap that focus
    // under aria-hidden - the browser blocks it and warns. Blurring here
    // relocates to the document synchronously, matching the eventual
    // display:none end state; the trigger's restore, by input or claim,
    // returns focus afterwards.
    const active = this.doc.activeElement as HTMLElement | null;
    if (active && el.contains(active) && typeof active.blur === 'function') {
      active.blur();
    }
    try {
      el.hidePopover();
    } catch {
      // Element may already be hidden or disconnected
    }
    this.stateSignal.set('closed');
    this.releaseFadeInert();
    untracked(() => this.closeListenerSlot.current()?.(origin));
    if (emit && !wasClosed) {
      this.closed.emit();
    }
  }
}
