import { computed, Directive, ElementRef, inject, input, output } from '@angular/core';
import { CngxHoverable } from '@cngx/common';
import type { CngxTreetableFlatNode } from './models';

/**
 * Row directive applied to every rendered table row in `CngxTreetable`.
 * Handles depth-based CSS indentation, hover highlight, selection styling,
 * and the APG treegrid row semantics (`aria-level`, `aria-posinset`,
 * `aria-setsize`, `aria-expanded`, `aria-selected`).
 *
 * Sets the `--cngx-row-depth` CSS custom property on the host element so that
 * cell padding can drive indentation via `calc()` in component stylesheets.
 * ```html
 * <div cngxTreetableRow [node]="node" [highlight]="highlight"></div>
 * ```
 * @typeParam T - The data type of the tree nodes.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/data-display/treetable/treetable-row.directive.ts
 * @since 0.3.0
 * @relatedTo CngxTreetable, CngxHoverable
 */
@Directive({
  selector: '[cngxTreetableRow]',
  standalone: true,
  hostDirectives: [CngxHoverable],
  host: {
    '[style.--cngx-row-depth]': 'rowDepth()',
    '[class.cngx-treetable__row--highlighted]': 'highlighted()',
    '[class.cngx-treetable__row--selected]': 'selected()',
    '[attr.aria-level]': 'node().depth + 1',
    '[attr.aria-posinset]': 'node().posinset',
    '[attr.aria-setsize]': 'node().setsize',
    '[attr.aria-expanded]': 'expanded()',
    '[attr.aria-selected]': 'ariaSelected()',
    '(focusin)': 'focused.emit()',
  },
})
export class CngxTreetableRow<T = unknown> {
  /** The flat node this row represents. Required. */
  readonly node = input.required<CngxTreetableFlatNode<T>>();
  /**
   * When `true`, the row is highlighted while hovered.
   * Typically driven by `resolvedOptions().highlightRowOnHover`.
   * @defaultValue `false`
   */
  readonly highlight = input(false);
  /**
   * When `true`, applies the `cngx-treetable__row--selected` CSS class.
   * Driven by the selection model in {@link CngxTreetable}.
   * @defaultValue `false`
   */
  readonly selected = input(false);
  /**
   * Expansion state announced via `aria-expanded`. `true` / `false` for
   * parent rows; `null` (the default) for leaves, which suppresses the
   * attribute entirely - APG treegrid leaves carry no `aria-expanded`.
   * @defaultValue `null`
   */
  readonly expanded = input<boolean | null>(null);
  /**
   * Gates the `aria-selected` binding. When `false` (the default) the
   * attribute is suppressed; when `true` it reflects `selected()`. Emit
   * the state only when selection applies - a non-selectable grid must
   * not announce every row as "not selected".
   * @defaultValue `false`
   */
  readonly selectionEnabled = input(false);

  /**
   * Fires when DOM focus lands inside the row (Tab, click, or programmatic
   * focus). {@link CngxTreetable} binds this to keep its logical focus row
   * in sync with the real focus position.
   */
  readonly focused = output<void>();

  private readonly hoverable = inject(CngxHoverable, { host: true });
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /** `true` when both `highlight` is enabled and the row is currently hovered. */
  readonly highlighted = computed(() => this.highlight() && this.hoverable.hovered());

  // One read per signal per host block: rows of a `@for` share one consumer,
  // and a second, non-adjacent read of `node` walks its producer list.
  protected readonly rowDepth = computed(() => this.node().depth);
  // Same reason for `selected`, which the selected class reads as well.
  protected readonly ariaSelected = computed(() =>
    this.selectionEnabled() ? this.selected() : null,
  );

  /** Moves DOM focus onto the row's host element (the roving tab stop). */
  focus(): void {
    this.elementRef.nativeElement.focus();
  }
}
