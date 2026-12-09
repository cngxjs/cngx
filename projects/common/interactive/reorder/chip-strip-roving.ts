import { InjectionToken, linkedSignal, type Signal } from '@angular/core';
import {
  injectDirection,
  resolveInlineStep,
  resolveStepFrom,
  type CngxDirection,
} from '@cngx/core';
import { clamp } from '@cngx/utils';

/**
 * Configuration for {@link createChipStripRoving}.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/chip-strip-roving.ts
 * @since 0.3.0
 */
export interface CngxChipStripRovingOptions {
  /**
   * Reactive length of the chip list. The active index is derived
   * from it: when the count shrinks below `activeIndex`, the index is
   * clamped so focus never dangles at a removed position.
   */
  readonly count: Signal<number>;
  /**
   * Element hosting the chip wrappers. Read lazily at `focusAt()` time
   * so the controller doesn't depend on view-init timing. `null` is a
   * legitimate idle state - the controller becomes a no-op focuser.
   */
  readonly container: Signal<HTMLElement | null | undefined>;
  /**
   * Document writing direction. Omit to read the ambient
   * {@link injectDirection} signal (the common case); pass an explicit
   * signal to force a direction for this strip. Mirrors the `direction`
   * option the tab / stepper / slider keyboard factories take, so under
   * `rtl` plain ArrowLeft roves forward and ArrowRight back on the inline axis.
   */
  readonly direction?: Signal<CngxDirection>;
  /**
   * Attribute name used to identify each chip wrapper. Combined with
   * the active index into a `[attr="index"]` query. Defaults to
   * `'data-reorder-index'` (matches {@link CngxReorder}'s own item
   * contract, so a single DOM hook covers both the reorder directive
   * and this roving controller).
   */
  readonly indexAttr?: string;
}

/**
 * Controller produced by {@link createChipStripRoving}. Exposes an
 * `activeIndex` signal the consumer binds into
 * `[attr.tabindex]="i === roving.activeIndex() ? 0 : -1"`, plus a
 * keyboard handler and imperative focus helpers.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/chip-strip-roving.ts
 * @since 0.3.0
 */
export interface CngxChipStripRovingController {
  /**
   * Current roving position. Clamped to `[0, count - 1]`; resets to
   * `0` when `count` drops to `0`.
   */
  readonly activeIndex: Signal<number>;
  /**
   * Announce that a chip at `index` received focus - typically wired
   * on the chip wrapper's `(focus)`. Idempotent; keeps the active
   * index in sync with whatever the user's focus sequence did (mouse
   * click, Tab into the strip, etc.).
   */
  markFocused(index: number): void;
  /**
   * Keyboard handler for the chip-strip container. Handles plain
   * `ArrowLeft` / `ArrowRight` / `ArrowUp` / `ArrowDown` / `Home` /
   * `End` - moves `activeIndex` and focuses the chip at the new
   * position. Events carrying any of `Ctrl` / `Alt` / `Meta` are
   * ignored (modifier-gated keys belong to the paired
   * {@link CngxReorder} directive).
   */
  handleKeydown(event: KeyboardEvent): void;
  /**
   * Imperatively set the active index (clamped to `[0, count - 1]`) and
   * focus the chip node currently at that index. Runs synchronously, so
   * after a reorder the consumer calls {@link setActive} at once and
   * `focusAt` in `afterNextRender`, once the DOM shows the new order.
   */
  focusAt(index: number): void;
  /**
   * Imperatively set the active index (clamped to `[0, count - 1]`)
   * without moving focus. Useful
   * during a reorder's transient pre-render phase where the DOM has
   * not yet re-ordered the chips.
   */
  setActive(index: number): void;
}

/**
 * Signature of the factory behind {@link CNGX_CHIP_STRIP_ROVING_FACTORY}.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/chip-strip-roving.ts
 * @since 0.3.0
 */
export type CngxChipStripRovingFactory = (
  opts: CngxChipStripRovingOptions,
) => CngxChipStripRovingController;

/**
 * Plain factory for the chip-strip roving-tabindex controller shared by
 * {@link CngxReorderableMultiSelect} today and by any future
 * reorder-aware chip trigger (e.g. a tag-input with user-defined
 * ordering). Extracted from the component so the same focus-state
 * machine doesn't reappear inline in every variant.
 *
 * **Why not `CngxRovingTabindex`.** That directive finds its items
 * through `contentChildren(CngxRovingItem)`, which cannot see chips a
 * component renders in its own view template; this controller locates
 * each chip by its `data-reorder-index` attribute at focus time. Its
 * arrows always clamp at the ends, where the directive wraps by default
 * (`loop`). Modifier-pressed
 * events are skipped, so the paired {@link CngxReorder} owns that
 * gesture.
 *
 * **Injection context.** Must be called in an injection context
 * (component constructor / field init) when `direction` is omitted,
 * because it then reads {@link injectDirection}.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/chip-strip-roving.ts
 * @since 0.3.0
 * <example-url>/#/common/interactive/reorder/with-chip-strip-roving</example-url>
 */
export function createChipStripRoving(
  opts: CngxChipStripRovingOptions,
): CngxChipStripRovingController {
  const attr = opts.indexAttr ?? 'data-reorder-index';
  const direction = opts.direction ?? injectDirection();

  // A removed-last-chip or clear-all must not leave `activeIndex` past the
  // end. Linked, not computed: once the count grows again the index stays
  // where it was clamped instead of jumping back to a stale raw value.
  // With `len === 0` the bounds invert and `clamp` returns `0`.
  const activeIndexState = linkedSignal<number, number>({
    source: opts.count,
    computation: (len, prev) => clamp(prev?.value ?? 0, 0, len - 1),
  });

  function focusAt(index: number): void {
    const target = clamp(index, 0, opts.count() - 1);
    activeIndexState.set(target);
    const root = opts.container();
    if (!root) {
      return;
    }
    const el = root.querySelector<HTMLElement>(`[${attr}="${target}"]`);
    el?.focus();
  }

  function setActive(index: number): void {
    activeIndexState.set(clamp(index, 0, opts.count() - 1));
  }

  function markFocused(index: number): void {
    activeIndexState.set(clamp(index, 0, opts.count() - 1));
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    const count = opts.count();
    if (count === 0) {
      return;
    }
    const current = activeIndexState();
    let nextIdx: number;
    switch (event.key) {
      case 'ArrowUp':
        // Clamp semantics: a boundary step keeps the current index. The
        // derived clamp keeps `current` inside [0, count), so `?? current`
        // is exactly the previous Math.max/Math.min clamp.
        nextIdx = resolveStepFrom(current, -1, { count }) ?? current;
        break;
      case 'ArrowDown':
        nextIdx = resolveStepFrom(current, 1, { count }) ?? current;
        break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        // Inline axis: rove-forward/back flips under rtl.
        const step = resolveInlineStep(event.key, direction());
        if (step === null) {
          return;
        }
        nextIdx = resolveStepFrom(current, step, { count }) ?? current;
        break;
      }
      case 'Home':
        nextIdx = 0;
        break;
      case 'End':
        nextIdx = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (nextIdx === current) {
      return;
    }
    focusAt(nextIdx);
  }

  return {
    activeIndex: activeIndexState.asReadonly(),
    markFocused,
    handleKeydown,
    focusAt,
    setActive,
  };
}

/**
 * DI token resolving the factory used to instantiate a
 * {@link CngxChipStripRovingController}. Defaults to
 * {@link createChipStripRoving}; override via
 * `providers: [{ provide: CNGX_CHIP_STRIP_ROVING_FACTORY, useValue: customFactory }]`
 * or per-component via `viewProviders` to install telemetry wrappers,
 * a controlled-from-outside focus mode, or a custom keyboard policy
 * without forking the reorderable component.
 *
 * Symmetrical to {@link CNGX_TREE_CONTROLLER_FACTORY} /
 * `CNGX_SELECTION_CONTROLLER_FACTORY`.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/reorder/chip-strip-roving.ts
 * @since 0.3.0
 */
export const CNGX_CHIP_STRIP_ROVING_FACTORY = new InjectionToken<CngxChipStripRovingFactory>(
  'CngxChipStripRovingFactory',
  {
    providedIn: 'root',
    factory: () => createChipStripRoving,
  },
);
