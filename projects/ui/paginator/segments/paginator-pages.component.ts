import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  ViewEncapsulation,
} from '@angular/core';

import { CngxRovingItem, CngxRovingTabindex } from '@cngx/common/a11y';
import { CngxIconSvg } from '@cngx/common/display';
import { CngxListbox, CngxListboxTrigger, CngxOption } from '@cngx/common/interactive';
import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';
import { injectLocale, nextUid, numberFormatterFor } from '@cngx/core/utils';
import { CNGX_ICON_MORE_HORIZONTAL } from '@cngx/utils';

import { injectPaginatorAriaLabels } from '../paginator-config';
import { injectPaginatorHost } from '../paginator-host.token';
import { pageWindowEqual, type PageWindow } from './page-model';
import { CNGX_PAGINATOR_PAGE_WINDOW_FACTORY } from './paginator-page-window.token';

/**
 * The numbered page row. One tab stop via `CngxRovingTabindex` (arrows / Home /
 * End move the active page button); the current page carries `aria-current`.
 * A truncation run collapses into an ellipsis button that opens a `CngxListbox`
 * grid of the hidden pages (same select-and-jump model as `cngx-pgn-page-of-pages`,
 * so focus moves into the panel on open).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/ui/paginator/segments/paginator-pages.component.ts
 * @since 0.3.0
 * <example-url>/#/ui/paginator/paginator-parts/pages/number-row</example-url>
 * @axis level atom
 */
@Component({
  selector: 'cngx-pgn-pages',
  exportAs: 'cngxPgnPages',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    CngxIconSvg,
    CngxRovingTabindex,
    CngxRovingItem,
    CngxListbox,
    CngxListboxTrigger,
    CngxOption,
    CngxPopover,
    CngxPopoverTrigger,
  ],
  template: `
    <div class="cngx-paginator__pages" cngxRovingTabindex [(activeIndex)]="rovingIndex">
      @for (item of model().pages; track $index) {
        @if (item.kind === 'page') {
          <button
            type="button"
            cngxRovingItem
            class="cngx-paginator__button cngx-paginator__page"
            [class.cngx-paginator__page--current]="isCurrent(item.index)"
            [attr.aria-current]="isCurrent(item.index) ? 'page' : null"
            [attr.aria-label]="ariaLabels().page(item.index + 1)"
            [attr.aria-disabled]="host.isBusy() ? 'true' : null"
            (click)="goto(item.index)"
          >
            {{ numbers().format(item.index + 1) }}
          </button>
        } @else {
          <button
            type="button"
            cngxRovingItem
            #moreBtn
            role="combobox"
            class="cngx-paginator__button cngx-paginator__more"
            [cngxListboxTrigger]="moreList"
            [cngxPopoverTrigger]="morePopover"
            [haspopup]="'listbox'"
            [controls]="overflowIdBase + '-' + $index"
            [popover]="morePopover"
            [closeOnSelect]="false"
            [attr.aria-label]="ariaLabels().morePages"
            (click)="openOverflow(morePopover, moreUl)"
          >
            <svg [cngxIconSvg]="moreIcon"></svg>
          </button>
          <div
            cngxPopover
            #morePopover="cngxPopover"
            [closeOnOutsideClick]="true"
            (toggle)="onOverflowToggle($event, moreBtn)"
          >
            <ul
              cngxListbox
              #moreList="cngxListbox"
              #moreUl
              tabindex="0"
              class="cngx-paginator__overflow-panel"
              [id]="overflowIdBase + '-' + $index"
              [label]="ariaLabels().morePages"
              [value]="null"
              (valueChange)="onSelectOverflow($event, morePopover)"
            >
              @for (hidden of item.hidden; track hidden) {
                <li cngxOption class="cngx-paginator__option" [value]="hidden">{{ numbers().format(hidden + 1) }}</li>
              }
            </ul>
          </div>
        }
      }
    </div>
  `,
  host: { class: 'cngx-paginator__segment' },
})
export class CngxPaginatorPages {
  protected readonly host = injectPaginatorHost('cngx-pgn-pages');
  protected readonly ariaLabels = injectPaginatorAriaLabels();
  private readonly locale = injectLocale();
  /** Visible page numbers and sizes, formatted for the locale (`1.000` in German). */
  protected readonly numbers = computed(() => numberFormatterFor(this.locale(), {}));
  protected readonly moreIcon = CNGX_ICON_MORE_HORIZONTAL;
  /** Id prefix of the gap listboxes; the gap's `$index` makes each id unique when two gaps render. */
  protected readonly overflowIdBase = nextUid('cngx-pgn-pages-overflow');
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /**
   * `true` from an overflow selection until the popover's close toggle is
   * delivered. The selection closes the gap popover, whose toggle handler
   * would otherwise bounce focus onto the (possibly reused) trigger and undo
   * the current-page restore. Consumed by the toggle handler itself - the
   * popover close event is a queued task that can outrun OR trail the render,
   * so a render-tied reset would race it. If the close event is lost entirely
   * (the re-render destroyed the popover view before delivery), the next
   * popover OPEN clears the stale flag.
   */
  private selectionInFlight = false;

  /** Pages flanking the current page on each side. Defaults to the v1 window. */
  readonly siblingCount = input<number>(1);
  /** Pages pinned at each end. Defaults to the v1 window. */
  readonly boundaryCount = input<number>(1);

  /** The page-window computation, swappable enterprise-wide via the DI token. */
  private readonly pageWindowFn = inject(CNGX_PAGINATOR_PAGE_WINDOW_FACTORY)();

  /**
   * The rendered page window. Structural `equal` keeps the reference stable
   * across recomputes that yield an identical window, so the `@for` does not
   * churn (signal-equality rule).
   */
  protected readonly model = computed<PageWindow>(
    () =>
      this.pageWindowFn(
        this.host.pageIndex(),
        this.host.totalPages(),
        this.siblingCount(),
        this.boundaryCount(),
      ),
    { equal: pageWindowEqual },
  );

  /** Position of the active page within the rendered window (gaps counted). */
  private readonly activeWindowIndex = computed<number>(() => {
    const current = this.host.pageIndex();
    const idx = this.model().pages.findIndex(
      (item) => item.kind === 'page' && item.index === current,
    );
    return idx === -1 ? 0 : idx;
  });

  /**
   * Roving focus cursor for the page row. A `linkedSignal` so the row's single
   * tab stop tracks the active page (Tab lands on `aria-current`) yet still
   * moves freely under the arrow keys between selections: arrow navigation
   * writes the cursor locally, and it re-syncs to the active page whenever the
   * page changes by any path (click / prev / next / Enter). Focus is not
   * selection - the user arrows to a page and Enter commits it.
   */
  protected readonly rovingIndex = linkedSignal<number>(() => this.activeWindowIndex());

  protected isCurrent(index: number): boolean {
    return index === this.host.pageIndex();
  }

  protected goto(index: number): void {
    this.host.setPage(index);
  }

  /**
   * Open the overflow popover and move focus into the listbox panel, so a
   * keyboard user lands in the grid (the trigger is a roving page-row item, so
   * the listbox trigger's own focus-move does not fire). `Enter`/`Space` on the
   * button dispatch a native click, so this covers mouse and keyboard alike.
   */
  protected openOverflow(
    popover: { toggle(): void; isVisible(): boolean },
    panel: HTMLElement,
  ): void {
    popover.toggle();
    if (popover.isVisible()) {
      queueMicrotask(() => panel.focus());
    }
  }

  /**
   * Restore focus to the ellipsis trigger when the panel closes without a
   * selection (Escape / outside click), so a keyboard user is not dropped to
   * the page body. A selection-driven close is handled by
   * {@link onSelectOverflow} instead - the re-render replaces the window, so
   * the trigger is (or is about to be) gone and the now-current page button is
   * the correct focus target.
   */
  protected onOverflowToggle(event: Event, trigger: HTMLElement): void {
    if ((event as ToggleEvent).newState !== 'closed') {
      // A fresh open supersedes any selection whose close event was lost with
      // its destroyed popover view - clear the stale flag so this panel's own
      // Escape/outside-click close restores the trigger normally.
      this.selectionInFlight = false;
      return;
    }
    if (this.selectionInFlight) {
      // Selection-driven close: the focus restore is owned by the
      // afterNextRender in onSelectOverflow - consuming the flag here (in the
      // toggle task itself) is what makes the hand-off race-free.
      this.selectionInFlight = false;
      return;
    }
    if (trigger.isConnected) {
      trigger.focus();
    }
  }

  /**
   * Jump to the selected hidden page, close the gap popover, and focus the
   * now-current page button once the window has re-rendered - the popover
   * (where focus lives) does not survive the selection, and without an
   * explicit restore focus drops to the page body.
   */
  protected onSelectOverflow(
    value: number | null | undefined,
    popover: { hide(): void },
  ): void {
    if (typeof value !== 'number') {
      return;
    }
    this.selectionInFlight = true;
    this.host.setPage(value);
    popover.hide();
    afterNextRender(
      () => {
        const current = this.elementRef.nativeElement.querySelector<HTMLElement>(
          '.cngx-paginator__page[aria-current="page"]',
        );
        current?.focus();
      },
      { injector: this.injector },
    );
  }
}
