import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';

import { CngxIconSvg } from '@cngx/common/display';
import { CngxListbox, CngxListboxTrigger, CngxOption } from '@cngx/common/interactive';
import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';
import { injectLocale, nextUid, numberFormatterFor } from '@cngx/core/utils';
import { CNGX_ICON_CARET_DOWN } from '@cngx/utils';

import { injectPaginatorAriaLabels, injectPaginatorConfig } from '../paginator-config';
import { injectPaginatorHost } from '../paginator-host.token';

/**
 * Items-per-page segment. A `CngxListbox` dropdown (never a native `<select>`,
 * never the forms select family - keeps `@cngx/ui/paginator` free of a
 * `@cngx/forms` dependency). `[options]` is data, not a feature toggle.
 * Picking a size routes through `host.setPageSize`, which resets to
 * page 0 (brain semantics). The selected size is derived from `host.pageSize()`,
 * so the panel selection and the trigger label never drift (Pillar 1).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/ui/paginator/segments/paginator-page-size.component.ts
 * @since 0.3.0
 * <example-url>/#/ui/paginator/paginator-parts/page-size/dropdown</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-pgn-page-size',
  exportAs: 'cngxPgnPageSize',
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
      [attr.aria-label]="ariaLabels().itemsPerPage"
      [disabled]="host.isBusy()"
      (click)="pop.toggle()"
    >
      <span class="cngx-paginator__select-label">{{ numbers().format(host.pageSize()) }}</span>
      <span class="cngx-paginator__select-caret" aria-hidden="true">
        <svg [cngxIconSvg]="caretIcon"></svg>
      </span>
    </button>
    <div cngxPopover #pop="cngxPopover" [closeOnOutsideClick]="true">
      <ul
        cngxListbox
        class="cngx-paginator__select-panel"
        [id]="listboxId"
        tabindex="0"
        [label]="ariaLabels().itemsPerPage"
        [value]="host.pageSize()"
        (activated)="onSelect($event, pop, trigger)"
        #lb="cngxListbox"
      >
        @for (option of resolvedOptions(); track option) {
          <li cngxOption class="cngx-paginator__option" [value]="option">{{ numbers().format(option) }}</li>
        }
      </ul>
    </div>
  `,
  host: { class: 'cngx-paginator__segment' },
})
export class CngxPaginatorPageSize {
  protected readonly host = injectPaginatorHost('cngx-pgn-page-size');
  private readonly config = injectPaginatorConfig();
  protected readonly ariaLabels = injectPaginatorAriaLabels();
  private readonly locale = injectLocale();
  /** Visible page numbers and sizes, formatted for the locale (`1.000` in German). */
  protected readonly numbers = computed(() => numberFormatterFor(this.locale(), {}));
  protected readonly caretIcon = CNGX_ICON_CARET_DOWN;
  /** Id of the `role="listbox"` element, named by the trigger's `aria-controls`. */
  protected readonly listboxId = nextUid('cngx-pgn-page-size-listbox');

  /**
   * Selectable page sizes. Pure data - the segment is content-agnostic. Leave
   * unbound (or empty) to fall back to the cascade default
   * (`CNGX_PAGINATOR_CONFIG.pageSizeOptions`, set app-wide via
   * `withPaginatorPageSizeOptions`); a non-empty binding wins over it.
   */
  readonly options = input<readonly number[]>([]);

  /**
   * The sizes actually rendered: the per-instance `[options]` when non-empty,
   * otherwise the config cascade default. A pure derivation - no synced state
   * (Pillar 1).
   */
  protected readonly resolvedOptions = computed(() => {
    const instance = this.options();
    return instance.length > 0 ? instance : this.config.pageSizeOptions;
  });

  /**
   * Apply the picked page size and close the dropdown. Bound to the listbox's
   * `activated` output, not `valueChange`: activation fires on every pick, so
   * re-picking the CURRENT size still closes the panel (with `valueChange`
   * the unchanged model stays silent and the popover hangs open). Focus
   * returns to the trigger *before* `hide()` so the panel is never
   * `aria-hidden` while it still owns focus.
   */
  protected onSelect(value: unknown, popover: { hide(): void }, trigger: HTMLElement): void {
    if (typeof value === 'number') {
      this.host.setPageSize(value);
    }
    trigger.focus();
    popover.hide();
  }
}
