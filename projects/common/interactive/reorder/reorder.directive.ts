import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  type Signal,
} from '@angular/core';
import { clamp, cngxDevWarn } from '@cngx/utils';
import { injectDirection, resolveInlineStep } from '@cngx/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent, map, merge, switchMap, takeUntil, tap } from 'rxjs';

/**
 * The item's `data-reorder-index` as a non-negative integer, or `-1`. The
 * gesture handlers and the [`CNGX1028`](/error-codes/cngx1028.md) check read indexes the same way.
 */
function parseReorderIndex(el: HTMLElement): number {
  const raw = el.dataset['reorderIndex'];
  if (raw == null) {
    return -1;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) {
    return -1;
  }
  return n;
}

/**
 * Dev only: after the first render, warns when elements match
 * `itemSelector` but carry no valid `data-reorder-index`. Registers its
 * own `afterNextRender`, so call it in the injection context. A module
 * function, not a method: a class keeps its methods in the bundle, and an
 * emptied method still pulls `cngxDevWarn` into the production build.
 */
function wireDevModeCheck(hostEl: HTMLElement, itemSelector: Signal<string>): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  afterNextRender(() => {
    const items = hostEl.querySelectorAll(itemSelector());
    if (items.length === 0) {
      // Not an error - an empty strip is a legitimate idle state.
      // Only warn when the consumer probably forgot to wire the attr.
      return;
    }
    let misconfigured = 0;
    items.forEach((el: Element) => {
      if (parseReorderIndex(el as HTMLElement) < 0) {
        misconfigured += 1;
      }
    });
    if (misconfigured > 0) {
      cngxDevWarn(
        'CNGX1028',
        `[cngxReorder] ${misconfigured} element(s) match itemSelector ` +
          `"${itemSelector()}" but carry no non-negative integer data-reorder-index. ` +
          'Pointer / keyboard moves targeting them will be ignored.',
      );
    }
  });
}

/**
 * Modifier key that arms the keyboard-reorder handler. Plain arrow keys
 * keep their default meaning (focus navigation) - only the configured
 * modifier + arrow produces a move.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/reorder.directive.ts
 * @since 0.3.0
 */
export type CngxReorderModifier = 'ctrl' | 'alt' | 'meta';

/**
 * Whether a keydown is the keyboard move gesture `CngxReorder` consumes: the
 * configured modifier together with an arrow key, Home or End. A host that
 * pairs `CngxReorder` with other keyboard handling (a chip strip inside a
 * select trigger) uses it to leave exactly that gesture to the reorder.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/reorder.directive.ts
 * @since 0.3.0
 * @relatedTo CngxReorder
 */
export function matchesReorderGesture(
  event: KeyboardEvent,
  modifier: CngxReorderModifier,
): boolean {
  return modifierDown(event, modifier) && isReorderKey(event.key);
}

function modifierDown(event: KeyboardEvent, modifier: CngxReorderModifier): boolean {
  switch (modifier) {
    case 'ctrl':
      return event.ctrlKey;
    case 'alt':
      return event.altKey;
    case 'meta':
      return event.metaKey;
  }
}

function isReorderKey(key: string): boolean {
  return (
    key === 'ArrowLeft' ||
    key === 'ArrowRight' ||
    key === 'ArrowUp' ||
    key === 'ArrowDown' ||
    key === 'Home' ||
    key === 'End'
  );
}

/**
 * Payload emitted by `(reordered)` whenever a pointer drag or a modifier +
 * arrow keyboard move settles on a new position.
 *
 * `next` is a fresh array - the source signal is never mutated in place,
 * so downstream `computed()` graphs see a new reference and re-evaluate.
 * Consumers own the write back to the source signal (directly, or via a
 * commit controller for optimistic / pessimistic policies).
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/reorder.directive.ts
 * @since 0.3.0
 */
export interface CngxReorderEvent<T> {
  readonly fromIndex: number;
  readonly toIndex: number;
  readonly next: readonly T[];
}

/** @internal */
interface ActiveDrag {
  readonly pointerId: number;
  readonly fromIndex: number;
  readonly currentIndex: number;
}

/**
 * Level-2 atom that turns any flat container into a reorderable list.
 *
 * **Pointer flow.** A `pointerdown` on a drag-handle (any element matching
 * `handleSelector`) inside an item (any element matching `itemSelector`)
 * starts a drag. Pointer capture stays on the host so the gesture keeps
 * tracking when the user drifts outside the container. The drop target is
 * resolved from `document.elementFromPoint` on every `pointermove`. The
 * drag ends on `pointerup`, `pointercancel`, or an `Escape` press - only
 * `pointerup` emits `reordered`; `pointercancel` and Escape cancel the
 * drag without a mutation. The cancelling Escape is consumed, so an
 * enclosing popover, dialog or drawer stays open.
 *
 * **Keyboard flow.** When the focused element is inside an item and the
 * configured modifier + `ArrowLeft` / `ArrowRight` / `ArrowUp` /
 * `ArrowDown` / `Home` / `End` is pressed, the directive emits
 * `reordered` with the new array and lets the consumer re-focus the
 * moved item (usually via `afterNextRender`). `ArrowUp` / `Home` move
 * toward the start, `ArrowDown` / `End` toward the end; `ArrowLeft` /
 * `ArrowRight` follow the inline direction from `injectDirection()`, so
 * under `rtl` `ArrowLeft` moves the item toward the end. A press at the
 * boundary is consumed without emission.
 *
 * **Forms / commit action agnostic.** The directive never writes to the
 * source signal; it only emits events. Composers (e.g.
 * `CngxReorderableMultiSelect`) route the emission through their commit
 * controller so optimistic / pessimistic behaviour stays owned by the
 * composing component, not by this atom.
 *
 * ### Basic chip-strip reorder
 * ```html
 * <span class="chip-strip" [cngxReorder]="values" (reordered)="apply($event)">
 *   @for (v of values(); track v; let i = $index) {
 *     <span class="chip" [attr.data-reorder-index]="i">
 *       <button cngxReorderHandle aria-label="Move item">⋮⋮</button>
 *       {{ v.label }}
 *     </span>
 *   }
 * </span>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/reorder.directive.ts
 * @since 0.3.0
 * @relatedTo CngxReorderableMultiSelect, CngxChipStripRovingController
 * <example-url>/#/common/interactive/reorder/pointer-and-keyboard</example-url>
 * <example-url>/#/forms/select/reorderable-multi-select/basic-drag-chips-via-mouse-touch</example-url>
 * <example-url>/#/forms/select/reorderable-multi-select/commit-action-optimistic-pessimistic-with-supersede</example-url>
 * <example-url>/#/forms/select/reorderable-multi-select/keyboard-reorder-alt-arrow-home-end</example-url>
 * <example-url>/#/forms/select/reorderable-multi-select/optional-drag-handle-glyph</example-url>
 * <example-url>/#/forms/select/reorderable-multi-select/pre-seeded-values-reorder-log</example-url>
 * @axis level atom
 */
@Directive({
  selector: '[cngxReorder]',
  exportAs: 'cngxReorder',
  standalone: true,
  host: {
    '[class.cngx-reorder-container]': 'true',
    '[class.cngx-reorder-dragging]': 'dragging()',
  },
})
export class CngxReorder<T = unknown> {
  /**
   * Signal describing the current, authoritative order. The directive
   * reads it lazily at drag-start and at keyboard-move time so drag
   * sessions always resolve against the freshest value - consumers that
   * mutate the source signal during a drag (rare) still get consistent
   * results.
   */
  readonly items = input.required<Signal<readonly T[]>>({ alias: 'cngxReorder' });

  /**
   * CSS selector matched against `pointerdown` targets (via
   * `Element.closest`) to decide whether the gesture starts. Defaults
   * cover both the convention-based attribute hook
   * `[data-reorder-handle]` and the explicit semantic selector
   * `[cngxReorderHandle]` so consumers can pick whichever reads better
   * in their template.
   */
  readonly handleSelector = input<string>('[cngxReorderHandle], [data-reorder-handle]');

  /**
   * CSS selector matched against every reorderable child (via
   * `Element.closest`). The matched element's `data-reorder-index`
   * attribute is parsed as the `fromIndex` / `toIndex` used in the
   * emission.
   */
  readonly itemSelector = input<string>('[data-reorder-index]');

  /**
   * Optional escape-hatch selector for drag targets. When set and the
   * `pointerdown` target matches `ignoreSelector` (via `closest`), the
   * gesture is dropped - useful when the whole item is draggable but
   * interactive children (close buttons, inline edit fields, menu
   * triggers) must keep their own click semantics. Applied after
   * `handleSelector`, so the two can overlap: e.g.
   * `handleSelector = '[data-reorder-index]'` +
   * `ignoreSelector = 'button, a, [contenteditable]'` yields
   * whole-row drag with interactive child exemptions.
   *
   * `null` (default) disables the filter - the `handleSelector` alone
   * decides whether a drag starts.
   */
  readonly ignoreSelector = input<string | null>(null);

  /** Modifier key required for keyboard-driven reorder. Defaults to `'alt'`. */
  readonly keyboardModifier = input<CngxReorderModifier>('alt');

  /** Disables both pointer and keyboard flows. */
  readonly disabled = input<boolean>(false);

  /** Emitted once a drag or keyboard move settles on a new position. */
  readonly reordered = output<CngxReorderEvent<T>>();

  /** Informational - index of the item picked up by pointer drag. */
  readonly dragStart = output<number>();

  /** Informational - fires after `reordered`, or alone when Escape or `pointercancel` cancelled the drag. */
  readonly dragEnd = output<void>();

  private readonly activeDrag = signal<ActiveDrag | null>(null);

  /** `true` while a pointer drag is in progress. */
  readonly dragging = computed(() => this.activeDrag() !== null);

  /**
   * Index of the item currently being dragged, or `null` when no drag
   * is active. Useful for applying a `.chip--dragging` class via
   * `@for` index comparison.
   */
  readonly dragFromIndex = computed(() => this.activeDrag()?.fromIndex ?? null);

  /**
   * Index of the item the pointer is currently hovering over during a
   * drag, or `null` when no drag is active. Drives ghost-placeholder
   * positioning in the host template.
   */
  readonly dragOverIndex = computed(() => this.activeDrag()?.currentIndex ?? null);

  private readonly hostEl = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private readonly doc = inject(DOCUMENT);
  private readonly direction = injectDirection();
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Cleanups of click suppressors whose window is still open. Routed
   * through ONE destroy hook (below) instead of a fresh
   * `DestroyRef.onDestroy` registration per completed drag - those
   * registrations were never released and accumulated over the
   * directive's lifetime.
   */
  private readonly pendingSuppressorCleanups = new Set<() => void>();

  constructor() {
    this.wirePointer();
    this.wireKeyboard();
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      wireDevModeCheck(this.hostEl, this.itemSelector);
    }
    this.destroyRef.onDestroy(() => {
      for (const cleanup of [...this.pendingSuppressorCleanups]) {
        cleanup();
      }
    });
  }

  private wirePointer(): void {
    const down$ = fromEvent<PointerEvent>(this.hostEl, 'pointerdown');
    const move$ = fromEvent<PointerEvent>(this.doc, 'pointermove');
    const up$ = fromEvent<PointerEvent>(this.doc, 'pointerup');
    const cancel$ = fromEvent<PointerEvent>(this.doc, 'pointercancel');
    // Window capture, not document: CngxPopover installs its document
    // bubble listener before any drag starts, and the document-capture
    // Escape listeners of the menu dismiss handler, the drawer and the
    // nav-rail tooltip would still run before a later document-capture
    // listener. Window capture precedes all of them, so the cancelling
    // Escape never also closes the surface around the list. Subscribed
    // only while a drag is active (inside the switchMap below).
    const escape$ = fromEvent<KeyboardEvent>(this.doc.defaultView ?? this.doc, 'keydown', {
      capture: true,
    }).pipe(
      filter((e) => e.key === 'Escape'),
      tap((e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      }),
    );

    interface PointerStart {
      readonly event: PointerEvent;
      readonly fromIndex: number;
    }

    down$
      .pipe(
        filter(() => !this.disabled()),
        filter(() => this.activeDrag() === null),
        filter((e) => e.button === 0),
        map((event): PointerStart | null => {
          const target = event.target as Element | null;
          // Escape hatch: interactive children of the item (close
          // buttons, menu triggers, inline edit fields) keep their own
          // click semantics even when the whole row is drag-enabled.
          const ignore = this.ignoreSelector();
          if (ignore && target?.closest(ignore)) {
            return null;
          }
          const handleEl = target?.closest(this.handleSelector()) ?? null;
          if (!handleEl) {
            return null;
          }
          const itemEl = target?.closest<HTMLElement>(this.itemSelector()) ?? null;
          if (!itemEl || !this.hostEl.contains(itemEl)) {
            return null;
          }
          const fromIndex = parseReorderIndex(itemEl);
          if (fromIndex < 0) {
            return null;
          }
          return { event, fromIndex };
        }),
        filter((start): start is PointerStart => start !== null),
        switchMap(({ event, fromIndex }) => {
          event.preventDefault();
          try {
            this.hostEl.setPointerCapture?.(event.pointerId);
          } catch {
            /* jsdom / older browsers */
          }
          this.activeDrag.set({
            pointerId: event.pointerId,
            fromIndex,
            currentIndex: fromIndex,
          });
          this.dragStart.emit(fromIndex);

          return move$.pipe(
            filter((m) => m.pointerId === event.pointerId),
            tap((m) => {
              const overEl = this.doc.elementFromPoint?.(m.clientX, m.clientY);
              if (!overEl) {
                return;
              }
              const itemEl = overEl.closest<HTMLElement>(this.itemSelector());
              if (!itemEl || !this.hostEl.contains(itemEl)) {
                return;
              }
              const overIndex = parseReorderIndex(itemEl);
              if (overIndex < 0) {
                return;
              }
              const active = this.activeDrag();
              if (active && overIndex !== active.currentIndex) {
                this.activeDrag.set({ ...active, currentIndex: overIndex });
              }
            }),
            takeUntil(
              merge(
                up$.pipe(
                  filter((u) => u.pointerId === event.pointerId),
                  map(() => 'commit' as const),
                ),
                cancel$.pipe(
                  filter((c) => c.pointerId === event.pointerId),
                  map(() => 'cancel' as const),
                ),
                escape$.pipe(map(() => 'cancel' as const)),
              ).pipe(
                tap((outcome) => {
                  try {
                    this.hostEl.releasePointerCapture?.(event.pointerId);
                  } catch {
                    /* capture may have auto-released */
                  }
                  const active = this.activeDrag();
                  this.activeDrag.set(null);
                  this.dragEnd.emit();
                  if (outcome === 'commit' && active) {
                    const { fromIndex: from, currentIndex: to } = active;
                    if (to !== from) {
                      this.emitMove(from, to);
                    }
                  }
                  // Swallow the `click` the browser synthesises from
                  // the mousedown → mouseup pair that framed this
                  // gesture. Without this, dragging a chip inside an
                  // outer listener (e.g. a combobox trigger's
                  // (click)="open()") would toggle the popover
                  // alongside the reorder, because the click's target
                  // is the common ancestor of mousedown/mouseup - not
                  // a descendant that any child-side `stopPropagation`
                  // could filter. One-shot, capture-phase, document-
                  // wide, removed after the first event.
                  this.installClickSuppressor();
                }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  private wireKeyboard(): void {
    fromEvent<KeyboardEvent>(this.hostEl, 'keydown')
      .pipe(
        filter(() => !this.disabled()),
        filter((e) => matchesReorderGesture(e, this.keyboardModifier())),
        tap((e) => {
          const target = e.target as Element | null;
          const itemEl = target?.closest<HTMLElement>(this.itemSelector());
          if (!itemEl || !this.hostEl.contains(itemEl)) {
            return;
          }
          const fromIndex = parseReorderIndex(itemEl);
          if (fromIndex < 0) {
            return;
          }
          const current = this.items()();
          const len = current.length;
          if (fromIndex >= len) {
            return;
          }
          let toIndex: number;
          switch (e.key) {
            case 'ArrowUp':
              toIndex = fromIndex - 1;
              break;
            case 'ArrowDown':
              toIndex = fromIndex + 1;
              break;
            case 'ArrowLeft':
            case 'ArrowRight': {
              // Inline axis: move-forward/back flips under rtl.
              const step = resolveInlineStep(e.key, this.direction());
              if (step === null) {
                return;
              }
              toIndex = fromIndex + step;
              break;
            }
            case 'Home':
              toIndex = 0;
              break;
            case 'End':
              toIndex = len - 1;
              break;
            default:
              return;
          }
          // A claimed press at the boundary is consumed too: Alt+ArrowLeft
          // must not navigate the browser back.
          e.preventDefault();
          if (toIndex < 0 || toIndex >= len || toIndex === fromIndex) {
            return;
          }
          this.emitMove(fromIndex, toIndex, current);
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  private emitMove(from: number, to: number, source?: readonly T[]): void {
    const current = source ?? this.items()();
    if (from < 0 || from >= current.length) {
      return;
    }
    const clampedTo = clamp(to, 0, current.length - 1);
    if (clampedTo === from) {
      return;
    }
    const next = this.moveItem(current, from, clampedTo);
    this.reordered.emit({ fromIndex: from, toIndex: clampedTo, next });
  }

  private moveItem(arr: readonly T[], from: number, to: number): readonly T[] {
    const copy = arr.slice();
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    return copy;
  }

  /**
   * Install a one-shot capture-phase listener that cancels the next
   * synthetic `click` (the one browsers derive from the mousedown →
   * mouseup pair that framed the drag gesture). The listener removes
   * itself after the first event, after a short watchdog timeout if
   * no click ever fires (browsers skip the click when mouse travel
   * exceeds the platform drag threshold), and on directive destroy
   * (via the routed `pendingSuppressorCleanups` set) so test fixtures
   * never leak a document-level handler across iterations.
   */
  private installClickSuppressor(): void {
    let cleaned = false;
    const handler = (event: Event): void => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      cleanup();
    };
    const cleanup = (): void => {
      if (cleaned) {
        return;
      }
      cleaned = true;
      this.pendingSuppressorCleanups.delete(cleanup);
      this.doc.removeEventListener('click', handler, true);
      clearTimeout(watchdog);
    };
    this.doc.addEventListener('click', handler, true);
    // Browsers dispatch the click synchronously after pointerup;
    // 50ms covers queuing quirks without lingering past the user's
    // next real click.
    const watchdog = setTimeout(cleanup, 50);
    this.pendingSuppressorCleanups.add(cleanup);
  }
}
