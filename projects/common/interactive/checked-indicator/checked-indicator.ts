import { afterRenderEffect, ElementRef, inject, Renderer2, type Signal } from '@angular/core';

import { createIconSvgElement } from '@cngx/common/display';
import type { CngxIconData } from '@cngx/utils';

/**
 * Class hooks of a host checked indicator: `className` on the `<span>`,
 * `svgClassName` on the `<svg>` inside it.
 *
 * @internal
 */
export interface CngxCheckedIndicatorClasses {
  readonly className: string;
  readonly svgClassName: string;
}

/**
 * Checked indicator for a directive on consumer-templated content: an
 * `aria-hidden` `<span><svg><path>` inserted as the host's first child while
 * `checked()` holds, removed when it clears. The owning skin sizes and paints
 * it by the two classes. The ARIA state of the host carries the state; the
 * indicator never joins the accessible name.
 *
 * Runs after render, so it never touches server-rendered DOM before
 * hydration. Call from an injection context.
 *
 * @internal
 */
export function injectCheckedIndicator(
  checked: Signal<boolean>,
  icon: CngxIconData,
  classes: CngxCheckedIndicatorClasses,
): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const renderer = inject(Renderer2);
  let indicator: HTMLElement | null = null;

  afterRenderEffect({
    write: () => {
      const isChecked = checked();
      if (!isChecked) {
        if (indicator) {
          renderer.removeChild(host, indicator);
          indicator = null;
        }
        return;
      }
      if (indicator) {
        return;
      }
      indicator = createIndicator(renderer, icon, classes);
      renderer.insertBefore(host, indicator, host.firstChild);
    },
  });
}

function createIndicator(
  renderer: Renderer2,
  icon: CngxIconData,
  classes: CngxCheckedIndicatorClasses,
): HTMLElement {
  const span = renderer.createElement('span') as HTMLElement;
  renderer.addClass(span, classes.className);
  renderer.setAttribute(span, 'aria-hidden', 'true');
  renderer.appendChild(span, createIconSvgElement(renderer, icon, classes.svgClassName).element);
  return span;
}
