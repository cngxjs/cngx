import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';

import { nextUid } from '@cngx/core/utils';
import { CNGX_ICON_CHECK, CNGX_ICON_X } from '@cngx/utils';

import { injectDisplayI18n } from '../i18n/display-i18n';
import { CngxIconSvg } from '../icon/icon-svg.component';
import { CNGX_CHIP_LEAF } from './chip-leaf.token';

const REMOVE_KEYSHORTCUTS = 'Delete Backspace';

/**
 * Chip / tag molecule - a small, self-contained pill rendering projected
 * content plus an optional close affordance.
 *
 * **Why this exists.**
 * Multi-value triggers (`CngxMultiSelect` today; `CngxMultiCombobox`,
 * `CngxTagInput`, toolbar filter-chips tomorrow) all want the same pill
 * surface and the same remove interaction. Inlining `<span>`/`<button>`
 * pairs per consumer (a) duplicates ARIA wiring and (b) defeats
 * atomic-decompose: ejecting a parent component drags a block of raw
 * markup into the consumer's source instead of a clean molecule.
 *
 * **Responsibilities (intentionally narrow).**
 * - Render projected `<ng-content>` as the chip label.
 * - Render a close button when `removable()` is true, emit `(remove)`
 *   on click.
 * - Provide a stable DOM id for ARIA wiring (auto-generated or
 *   consumer-supplied).
 * - Inside an interactive leaf (`cngxChipInteraction`, `cngxChipInGroup`)
 *   the close button is a pointer affordance: out of the tab order and
 *   hidden from AT, its click never reaches the leaf's toggle. Keyboard
 *   removal is the leaf's Delete / Backspace, announced through
 *   `aria-keyshortcuts` on the chip. While the leaf is disabled or
 *   readonly the button stays silent.
 * - Show a leading, `aria-hidden` check glyph while the host carries
 *   `aria-selected="true"` or `aria-checked="true"` (CSS only, the ARIA
 *   state is the single truth).
 *
 * **Non-responsibilities.**
 * - Selection state - parent tracks which value(s) are picked.
 * - Commit/async behaviour - remove simply fires an event; the parent
 *   decides whether to write state directly or route through a commit
 *   flow. This keeps the chip usable from any level of the stack.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/display/chip/chip.component.ts
 * @since 0.3.0
 * @relatedTo CngxTag, CngxTagGroup, CngxBadge
 * <example-url>/#/common/display/chip/basic</example-url>
 * <example-url>/#/common/display/chip/removable</example-url>
 * <example-url>/#/common/display/chip/color-palette</example-url>
 * <example-url>/#/common/display/chip/custom-close-icon</example-url>
 * <example-url>/#/common/interactive/chip/group/basic-pick-exactly-one-size</example-url>
 * <example-url>/#/common/interactive/chip/interaction/basic-toggle-on-click-space-or-enter</example-url>
 * <example-url>/#/common/interactive/chip/interaction/disabled-state</example-url>
 * <example-url>/#/common/interactive/chip/interaction/removable-with-removerequest-on-backspace-delete</example-url>
 * <example-url>/#/common/interactive/chip/multi-group/multi-select-chips-with-selection-count</example-url>
 * @axis level atom
 */
@Component({
  selector: 'cngx-chip',
  exportAs: 'cngxChip',
  standalone: true,
  imports: [CngxIconSvg],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrls: ['./chip.component.css'],
  host: {
    class: 'cngx-chip',
    '[attr.id]': 'resolvedId()',
    '[attr.aria-keyshortcuts]': 'removeKeys()',
  },
  template: `
    <svg class="cngx-chip__check" [cngxIconSvg]="checkIcon"></svg>
    <span class="cngx-chip__label" [attr.id]="labelId()">
      <ng-content />
    </span>
    @if (removable()) {
      <button
        type="button"
        class="cngx-chip__remove"
        [attr.aria-label]="resolvedRemoveAriaLabel()"
        [attr.tabindex]="leafHost ? -1 : null"
        [attr.aria-hidden]="leafHost ? 'true' : null"
        (mousedown)="handleRemoveMousedown($event)"
        (click)="handleRemoveClick($event)"
      >
        <!--
          Named content slot for the close glyph. Default renders the
          shared X icon - consumers project any icon component by tagging
          it with the attribute:

            <cngx-chip [removable]="true">
              Label
              <my-icon cngxChipClose name="cross" />
            </cngx-chip>

          Kept as an ng-content slot (not an input TemplateRef) so
          consumers can drop in their own component instances without
          the TemplateRef/outlet dance.
        -->
        <ng-content select="[cngxChipClose]">
          <svg class="cngx-chip__remove-icon" [cngxIconSvg]="removeIcon"></svg>
        </ng-content>
      </button>
    }
  `,
})
export class CngxChip {
  private readonly i18n = injectDisplayI18n();
  private readonly leaf = inject(CNGX_CHIP_LEAF, { self: true, optional: true });

  /** @internal - an interactive leaf sits on this chip: the close button is pointer-only. */
  protected readonly leafHost = this.leaf !== null;

  /**
   * Whether the close button is rendered. Typed as `boolean` - bind a
   * signal getter (`[removable]="!select.disabled()"`) if the flag
   * needs to react to upstream state.
   */
  readonly removable = input<boolean>(false);

  /**
   * Optional DOM id. When unset or empty, a stable auto-id (`cngx-chip-N`) is
   * applied so `aria-describedby` / `aria-labelledby` hooks from the
   * parent can reference the chip.
   */
  readonly id = input<string | null>(null);

  /**
   * A11y label for the close button. Unbound, it follows
   * `CNGX_DISPLAY_I18N.chipRemove` (English "Remove"); consumers with option
   * labels on hand should supply something more
   * specific (e.g. `"Remove Red"`) so screen readers know which chip
   * the button removes.
   */
  readonly removeAriaLabel = input<string | undefined>(undefined);
  protected readonly resolvedRemoveAriaLabel = computed(
    () => this.removeAriaLabel() ?? this.i18n().chipRemove,
  );

  /** @internal - leading check glyph of a selected chip, from the shared icon set. */
  protected readonly checkIcon = CNGX_ICON_CHECK;

  /** @internal - default X glyph of the close button, from the shared icon set. */
  protected readonly removeIcon = CNGX_ICON_X;

  /** Fires when the user clicks the close button. */
  readonly remove = output<MouseEvent>();

  private readonly autoId = nextUid('cngx-chip');

  /** @internal - resolved DOM id for host binding. */
  protected readonly resolvedId = computed<string>(() => {
    const bound = this.id();
    return bound === null || bound === '' ? this.autoId : bound;
  });

  /**
   * Id of the label span, so a leaf directive can name the chip by its label
   * without the disabled-reason span it appends to the host.
   */
  readonly labelId = computed<string>(() => `${this.resolvedId()}-label`);

  /** @internal - `Delete Backspace` while a leaf can remove this chip by keyboard, else `null`. */
  protected readonly removeKeys = computed<string | null>(() =>
    this.leaf !== null && this.removable() && !this.leaf.removeLocked()
      ? REMOVE_KEYSHORTCUTS
      : null,
  );

  /** @internal - keeps focus off the `aria-hidden` close button inside a leaf. */
  protected handleRemoveMousedown(event: MouseEvent): void {
    if (this.leafHost) {
      event.preventDefault();
    }
  }

  /**
   * @internal - inside a leaf, marks the click handled first so the leaf's
   * `(click)` skips its toggle, then stays silent while the leaf is locked.
   */
  protected handleRemoveClick(event: MouseEvent): void {
    if (this.leafHost) {
      event.preventDefault();
    }
    if (this.leaf?.removeLocked()) {
      return;
    }
    this.remove.emit(event);
  }
}
