import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
  model,
} from '@angular/core';
import { CngxRovingTabindex } from '@cngx/common/a11y';
import { CNGX_FORM_FIELD_CONTROL, type CngxFormFieldControl } from '@cngx/core/tokens';
import { type CngxAsyncState } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { injectInteractiveGroupHost } from '../group-host/group-host';
import { CNGX_CHIP_GROUP_HOST, type CngxChipGroupHost } from './chip-group-host.token';

/**
 * Single-select chip group. Owns a `selected = model<T | undefined>`
 * (the canonical single-value source) and exposes the parent contract
 * via `CNGX_CHIP_GROUP_HOST`. Behaves as a `role="listbox"` with
 * `CngxRovingTabindex`-driven keyboard navigation; consumers project
 * `<cngx-chip cngxChipInGroup>` children that derive their own
 * `aria-selected` from this group's `isSelected(value)`.
 *
 * Mode is **static** per `feedback_select_family_split`: this is the
 * single-select half of a deliberate split. Consumers pick
 * `<cngx-chip-group>` for single-pick semantics or
 * `<cngx-multi-chip-group>` for multi-pick semantics - never a
 * runtime `[selectionMode]` flag.
 *
 * `value` is a structural alias of `selected` so the group satisfies
 * `CngxControlValue<T | undefined>` without owning two synchronised
 * models - both names point to the same `ModelSignal<T | undefined>`
 * instance. Mirrors `CngxCheckboxGroup`'s `selectedValues` / `value`
 * pairing.
 *
 * `[state]` accepts `CngxAsyncState<unknown>` for async-loaded chip
 * lists; reactively drives `aria-busy` so AT announces the busy
 * moment without consumer wiring. Slot directives for
 * skeleton/empty/error are deferred - the harmonized Phase 3-4 group
 * surface ships only the `aria-busy` projection of `[state]`, and
 * chip-group follows that precedent for cross-family consistency
 * (plan deviation 2026-05-01: skeleton/empty/error slot directives
 * declared in the plan body are dropped at execute time pending a
 * cross-family harmonization pass).
 *
 * Per Pillar 1 (Ableitung statt Verwaltung), `aria-busy` is a
 * `computed()` from `state.status()` - never a manual write. Per
 * Pillar 3 (Komposition statt Konfiguration), the group composes
 * `CngxRovingTabindex` and emits no implicit children - consumers
 * project chip rows themselves.
 *
 * ```html
 * <cngx-chip-group label="Size" [(selected)]="size">
 *   <cngx-chip cngxChipInGroup [value]="'sm'">Small</cngx-chip>
 *   <cngx-chip cngxChipInGroup [value]="'md'">Medium</cngx-chip>
 *   <cngx-chip cngxChipInGroup [value]="'lg'">Large</cngx-chip>
 * </cngx-chip-group>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/chip-group/chip-group.component.ts
 * @selector cngx-chip-group
 * @since 0.3.0
 * @relatedTo CngxMultiChipGroup, CngxChipInGroup, CngxChipInteraction, CngxRadioGroup
 * <example-url>/#/common/interactive/chip/group/basic-pick-exactly-one-size</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-chip-group, [cngxChipGroup]',
  exportAs: 'cngxChipGroup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: CngxRovingTabindex,
      inputs: ['orientation'],
    },
  ],
  host: {
    class: 'cngx-chip-group',
    role: 'listbox',
    '[attr.id]': 'id()',
    '[attr.aria-label]': 'label()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-disabled]': 'isDisabled() ? "true" : null',
    '[attr.aria-readonly]': 'isReadonly() ? "true" : null',
    '[attr.aria-required]': 'required() || groupHost.fieldRequired() ? "true" : null',
    '[attr.aria-invalid]': '(invalid() || errorState()) ? "true" : null',
    '[attr.aria-errormessage]': 'errorMessageId() ?? groupHost.fieldErrorMessage()',
    '[attr.aria-describedby]': 'groupHost.fieldDescribedBy()',
    '[attr.aria-busy]': 'ariaBusy() ? "true" : null',
    '[attr.aria-orientation]': 'orientation()',
    '[class.cngx-chip-group--horizontal]': 'orientation() === "horizontal"',
    '(focusin)': 'handleFocusIn()',
    '(focusout)': 'handleFocusOut()',
  },
  providers: [
    { provide: CNGX_CHIP_GROUP_HOST, useExisting: CngxChipGroup },
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxChipGroup },
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxChipGroup },
  ],
  template: `<ng-content />`,
  styleUrls: ['./chip-group.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class CngxChipGroup<T = unknown>
  implements CngxControlValue<T | undefined>, CngxChipGroupHost<T>, CngxFormFieldControl
{
  /**
   * The selected chip value, bound two-way as `[(selected)]`. `undefined`
   * means no chip is selected; clicking the selected chip again clears
   * it back to `undefined`. `value` is the same signal under the
   * form-control name.
   */
  readonly selected = model<T | undefined>(undefined);
  readonly value = this.selected;
  /**
   * Disables the whole group, bound two-way as `[(disabled)]`. Default
   * `false`. While `true` the host sets `aria-disabled="true"`, the
   * projected `cngxChipInGroup` chips inherit it, and `toggle()` and
   * `remove()` do nothing. A form bridge writes it for a disabled control.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Marks the group as required, bound two-way as `[(required)]`.
   * Default `false`. While `true` the host sets `aria-required="true"`;
   * it adds no validation and does not block clearing the selection.
   * Inside a `cngx-form-field` whose control the group is, a required
   * field sets the attribute too.
   */
  readonly required = model<boolean>(false);
  /**
   * Bridge-writable invalid state. `model<boolean>` mirrors `disabled`
   * so external integrations (RF/Signal-Forms bridges, custom validity
   * adapters) can drive it without a parallel API path - consumers
   * typically read only.
   */
  readonly invalid = model<boolean>(false);
  /**
   * Optional id of an external error message element. When set, the
   * host emits `aria-errormessage="<id>"`; consumers MUST render an
   * element with that id. Default `null` skips the attribute.
   * Note: WAI-ARIA dictates that AT ignores this attribute when
   * `aria-invalid` is absent or `"false"`, so a stable always-emitted
   * id is harmless when the field is valid. Unset inside a
   * `cngx-form-field` whose control the group is, the field's error
   * message id applies while the field shows its error.
   */
  readonly errorMessageId = input<string | null>(null);
  /**
   * Layout and arrow-key axis of the group: `'horizontal'` (default)
   * adds the `cngx-chip-group--horizontal` class, `'vertical'` omits it.
   * The value is reflected as `aria-orientation` and forwarded to the
   * host `CngxRovingTabindex`, which decides which arrow keys move focus
   * between chips.
   */
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  /**
   * Accessible name of the group, written to `aria-label` on the host.
   * Default `undefined` (no attribute). While set, the automatic
   * `aria-labelledby` reference to the surrounding form-field label is
   * dropped; an explicit `labelledBy` still takes precedence.
   */
  readonly label = input<string | undefined>(undefined);

  /**
   * Explicit `aria-labelledby` target id. Wins over the automatic
   * field-label reference applied inside a `cngx-form-field`.
   */
  readonly labelledBy = input<string | undefined>(undefined);
  /**
   * Optional async state driving `aria-busy`. An explicit binding wins;
   * when it is absent or `undefined`, an ancestor `CNGX_STATEFUL`
   * provider is discovered as fallback. A bare `state` attribute (empty
   * string) is treated as unset. `aria-busy` reflects
   * `status() === 'loading'`.
   */
  readonly state = input<
    CngxAsyncState<unknown> | undefined,
    CngxAsyncState<unknown> | '' | undefined
  >(undefined, { transform: (v) => (typeof v === 'string' ? undefined : v) });

  /**
   * CngxChipGroupHost - leaf-side cascade source: the group's own `disabled` OR the disabled
   * state of the field this group is the control of.
   */
  readonly isDisabled = computed(() => this.disabled() || this.groupHost.fieldDisabled());

  /** CngxChipGroupHost - the group is the control of a readonly field. */
  readonly isReadonly = computed(() => this.groupHost.fieldReadonly());

  protected readonly groupHost = injectInteractiveGroupHost({
    uidPrefix: 'cngx-chip-group-',
    control: this,
    invalid: this.invalid,
    state: this.state,
    label: this.label,
    labelledBy: this.labelledBy,
  });

  protected readonly ariaLabelledBy = this.groupHost.ariaLabelledBy;

  protected readonly ariaBusy = this.groupHost.ariaBusy;

  /**
   * Returns whether `value` is the current selection. Compares with
   * `Object.is`, so object values match by reference. Called by
   * `CngxChipInGroup` leaves through `CNGX_CHIP_GROUP_HOST` to derive
   * their `aria-selected`.
   */
  isSelected(value: T): boolean {
    return Object.is(this.selected(), value);
  }

  /**
   * Selects `value`, or clears the selection when `value` is already
   * the selected one. Does nothing while the group is disabled or readonly. Called
   * by `CngxChipInGroup` leaves on click, Space and Enter through
   * `CNGX_CHIP_GROUP_HOST`.
   */
  toggle(value: T): void {
    if (this.isDisabled() || this.isReadonly()) {
      return;
    }
    if (this.isSelected(value)) {
      this.selected.set(undefined);
      return;
    }
    this.selected.set(value);
  }

  /**
   * Clears the selection when `value` is the selected one; any other
   * value is left untouched. Does nothing while the group is disabled or readonly.
   * Called by `CngxChipInGroup` leaves on Delete and Backspace through
   * `CNGX_CHIP_GROUP_HOST`.
   */
  remove(value: T): void {
    if (this.isDisabled() || this.isReadonly()) {
      return;
    }
    if (this.isSelected(value)) {
      this.selected.set(undefined);
    }
  }

  readonly id = this.groupHost.id;

  readonly focused = this.groupHost.focused;

  /** Empty when no chip is selected. */
  readonly empty = computed(() => this.selected() == null);

  readonly errorState = this.groupHost.errorState;

  protected handleFocusIn(): void {
    this.groupHost.handleFocusIn();
  }

  protected handleFocusOut(): void {
    this.groupHost.handleFocusOut();
  }
}
