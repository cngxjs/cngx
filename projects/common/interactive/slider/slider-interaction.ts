import type { Signal } from '@angular/core';
import { resolveInlineStep, type CngxDirection } from '@cngx/core';

import type { CngxSliderCore } from './slider-core';

/**
 * Maps a pointer position to a `0..1` track fraction against `el`'s geometry.
 * Vertical sliders measure bottom-up (fraction 0 at the lower edge) to match the
 * skin's bottom-anchored fill. The horizontal fraction runs from the element's
 * resolved inline start (the right edge under `:dir(rtl)`), the same predicate
 * the skin's rtl rules use. Shared by the single slider and the range host so
 * the geometry math lives in exactly one place.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider-interaction.ts
 * @since 0.3.0
 * @internal
 */
export function pointerFraction(
  el: HTMLElement,
  orientation: 'horizontal' | 'vertical',
  clientX: number,
  clientY: number,
): number {
  const rect = el.getBoundingClientRect();
  if (orientation === 'vertical') {
    if (rect.height <= 0) {
      return 0;
    }
    return clampFraction((rect.bottom - clientY) / rect.height);
  }
  if (rect.width <= 0) {
    return 0;
  }
  const raw = (clientX - rect.left) / rect.width;
  return clampFraction(isRtlElement(el) ? 1 - raw : raw);
}

function clampFraction(fraction: number): number {
  return Math.min(1, Math.max(0, fraction));
}

function isRtlElement(el: HTMLElement): boolean {
  try {
    return el.matches(':dir(rtl)');
  } catch {
    // An engine without `:dir()` throws a SyntaxError on the selector.
    return false;
  }
}

/**
 * Options for {@link createSliderInteraction}.
 * @internal
 */
export interface CngxSliderInteractionOptions {
  /** The value core the handlers drive. */
  readonly core: CngxSliderCore;
  /** The focusable host element (pointer-capture target). */
  readonly el: HTMLElement;
  /**
   * Whether keyboard and pointer input are blocked: a disabled slider, or one
   * a readonly field holds. Focus is not the factory's concern.
   */
  locked(): boolean;
  /** Page-key jump size (absolute). */
  pageStep(): number;
  /** Map a pointer position to a `0..1` track fraction. */
  fractionFromPointer(clientX: number, clientY: number): number;
  /**
   * Document writing direction. Flips the inline-axis arrows (increase /
   * decrease) under `rtl` per the APG slider pattern; the block axis
   * (`ArrowUp`/`ArrowDown`) and `Page`/`Home`/`End` stay invariant.
   */
  readonly direction: Signal<CngxDirection>;
}

/**
 * APG keyboard + pointer-drag handlers produced by {@link createSliderInteraction}.
 * @internal
 */
export interface CngxSliderInteraction {
  handleKeydown(event: KeyboardEvent): void;
  handlePointerDown(event: PointerEvent): void;
  handlePointerMove(event: PointerEvent): void;
  handlePointerUp(event: PointerEvent): void;
}

/**
 * Pure factory for a slider's keyboard + pointer-drag behaviour - the shared
 * interaction brain for both {@link CngxSlider} (single) and each
 * {@link CngxSliderThumb} (range). Arrow / Page / Home / End map onto the core's
 * step helpers; pointer-down captures the pointer and drags via the supplied
 * `fractionFromPointer`. Keeping this in one factory means the track and the
 * thumb cannot drift apart.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/slider/slider-interaction.ts
 * @since 0.3.0
 * @relatedTo createSliderCore, CngxSlider, CngxSliderThumb
 * @internal
 */
export function createSliderInteraction(
  options: CngxSliderInteractionOptions,
): CngxSliderInteraction {
  const { core, el } = options;
  let dragging = false;

  const updateFromPointer = (event: PointerEvent): void => {
    core.setFromFraction(options.fractionFromPointer(event.clientX, event.clientY));
  };

  return {
    handleKeydown(event: KeyboardEvent): void {
      if (options.locked()) {
        return;
      }
      // Alt / Ctrl / Meta chords belong to the browser and assistive
      // technology, and an upstream handler that already took the key wins.
      // Shift stays: Shift+Arrow is a plain step.
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      const big = options.pageStep();
      switch (event.key) {
        case 'ArrowUp':
          core.stepBy(1);
          break;
        case 'ArrowDown':
          core.stepBy(-1);
          break;
        case 'ArrowRight':
        case 'ArrowLeft': {
          // Inline axis: increase/decrease meaning flips under rtl.
          const step = resolveInlineStep(event.key, options.direction());
          if (step === null) {
            return;
          }
          core.stepBy(step);
          break;
        }
        case 'PageUp':
          core.setValue(core.clampedValue() + big);
          break;
        case 'PageDown':
          core.setValue(core.clampedValue() - big);
          break;
        case 'Home':
          core.stepToMin();
          break;
        case 'End':
          core.stepToMax();
          break;
        default:
          return;
      }
      event.preventDefault();
    },

    handlePointerDown(event: PointerEvent): void {
      if (options.locked()) {
        return;
      }
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // setPointerCapture throws on an invalid pointerId (synthetic events in
        // some test envs) - the drag still works without capture.
      }
      dragging = true;
      el.focus();
      updateFromPointer(event);
      event.preventDefault();
    },

    handlePointerMove(event: PointerEvent): void {
      if (!dragging) {
        return;
      }
      updateFromPointer(event);
    },

    handlePointerUp(event: PointerEvent): void {
      if (!dragging) {
        return;
      }
      dragging = false;
      try {
        el.releasePointerCapture(event.pointerId);
      } catch {
        // Already released by the browser (e.g. on pointercancel) - ignore.
      }
    },
  };
}
