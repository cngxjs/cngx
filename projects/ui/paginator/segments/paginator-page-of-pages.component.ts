import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ViewEncapsulation,
} from '@angular/core';

import { CngxIconSvg } from '@cngx/common/display';
import { CngxListbox, CngxListboxTrigger, CngxOption } from '@cngx/common/interactive';
import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';
import { injectLocale, nextUid, numberFormatterFor } from '@cngx/core/utils';
import { CNGX_ICON_CARET_DOWN } from '@cngx/utils';

import { injectPaginatorAriaLabels, injectPaginatorFormats } from '../paginator-config';
import { injectPaginatorHost } from '../paginator-host.token';

/**
 * Page-of-pages segment. A `CngxListbox` dropdown of `1..totalPages`; picking
 * page `n` routes through `host.setPage(n - 1)`. The option list is derived
 * from `host.totalPages()` and the selected entry from `host.pageIndex()`, so
 * both track the brain with zero local state (Pillar 1). Like the page-size
 * segment it avoids native `<select>` and the forms family, keeping the entry
 * `@cngx/forms`-free.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/ui/paginator/segments/paginator-page-of-pages.component.ts
 * @since 0.3.0
 * <example-url>/#/ui/paginator/paginator-parts/page-of-pages/trigger</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-pgn-page-of-pages',
  exportAs: 'cngxPgnPageOfPages',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    CngxIconSvg,
    CngxListbox,
    CngxListboxTrigger,
    CngxOption,
    CngxPopover,
    CngxPopoverTrigger,
  ],
  template: `
    <button
      #trigger
      type="button"
      role="combobox"
      class="cngx-paginator__button cngx-paginator__select"
      [cngxListboxTrigger]="lb"
      [cngxPopoverTrigger]="pop"
      [haspopup]="'listbox'"
      [controls]="listboxId"
      [popover]="pop"
      [closeOnSelect]="false"
      [attr.aria-label]="ariaLabels().pageOfPages"
      [disabled]="host.isBusy()"
      (click)="pop.toggle()"
    >
      <span class="cngx-paginator__select-label" [innerHTML]="readout()"></span>
      <span class="cngx-paginator__select-caret" aria-hidden="true">
        <svg [cngxIconSvg]="caretIcon"></svg>
      </span>
    </button>
    <div cngxPopover #pop="cngxPopover" [closeOnOutsideClick]="true">
      <ul
        cngxListbox
        class="cngx-paginator__overflow-panel"
        tabindex="0"
        [id]="listboxId"
        [label]="ariaLabels().pageOfPages"
        [value]="host.pageIndex() + 1"
        (activated)="onSelect($event, pop, trigger)"
        #lb="cngxListbox"
      >
        @for (page of pages(); track page) {
          <li cngxOption class="cngx-paginator__option" [value]="page">{{ numbers().format(page) }}</li>
        }
      </ul>
    </div>
  `,
  host: { class: 'cngx-paginator__segment' },
})
export class CngxPaginatorPageOfPages {
  protected readonly host = injectPaginatorHost('cngx-pgn-page-of-pages');
  protected readonly ariaLabels = injectPaginatorAriaLabels();
  private readonly locale = injectLocale();
  /** Visible page numbers and sizes, formatted for the locale (`1.000` in German). */
  protected readonly numbers = computed(() => numberFormatterFor(this.locale(), {}));
  private readonly formats = injectPaginatorFormats();
  protected readonly caretIcon = CNGX_ICON_CARET_DOWN;
  /** Id of the `role="listbox"` element, named by the trigger's `aria-controls`. */
  protected readonly listboxId = nextUid('cngx-pgn-page-of-pages-listbox');

  /**
   * Trigger readout from the config formatter (EN default `<b>page</b> / total`),
   * rendered as sanitised HTML like the range segment.
   */
  protected readonly readout = computed(() =>
    this.formats().pageOfPagesReadout(this.host.pageIndex() + 1, this.host.totalPages()),
  );

  /**
   * The 1-based page numbers `1..totalPages`. Length-keyed `equal` keeps the
   * reference stable while the count is unchanged - the contents are fully
   * determined by the length, so the `@for` never churns (signal-equality rule).
   */
  protected readonly pages = computed<number[]>(
    () => Array.from({ length: this.host.totalPages() }, (_, i) => i + 1),
    { equal: (a, b) => a.length === b.length },
  );

  /**
   * Jump to the picked page and close the dropdown. Bound to the listbox's
   * `activated` output, not `valueChange`: activation fires on every pick,
   * so re-picking the CURRENT page still closes the panel (with `valueChange`
   * the unchanged model stays silent and the popover hangs open). Focus
   * returns to the trigger *before* `hide()` so the panel is never
   * `aria-hidden` while it still owns focus (the trigger survives the
   * selection, unlike the overflow gap in {@link CngxPaginatorPages}).
   */
  protected onSelect(value: unknown, popover: { hide(): void }, trigger: HTMLElement): void {
    if (typeof value === 'number') {
      this.host.setPage(value - 1);
    }
    trigger.focus();
    popover.hide();
  }
}
