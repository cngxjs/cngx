import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  DestroyRef,
  HostAttributeToken,
  inject,
  input,
  model,
} from '@angular/core';
import { CngxRovingTabindex } from '@cngx/common/a11y';
import { CNGX_FORM_FIELD_CONTROL, type CngxFormFieldControl } from '@cngx/core/tokens';
import {
  CNGX_SELECTION_CONTROLLER_FACTORY,
  type CngxAsyncState,
  type SelectionController,
} from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { injectInteractiveGroupHost } from '../group-host/group-host';
import { CNGX_CHECKBOX_GROUP } from './checkbox-group.token';

/**
 * Multi-value checkbox-group molecule. Owns a `selectedValues` model
 * (the canonical multi-value source) and exposes membership
 * derivations (`allSelected`, `someSelected`, `noneSelected`,
 * `selectedCount`) plus the toggle-all triad (`toggleAll`, `select`,
 * `deselect`) every consumer needs to wire a "select all" master
 * checkbox to the group.
 *
 * Internals lean on `createSelectionController` from `@cngx/core/utils`
 * for membership tracking - the controller's structural-equality
 * `selected` snapshot prevents downstream computed cascades from
 * thrashing when a re-emission produces the same logical contents
 * with a different array reference.
 *
 * `value` is a structural alias of `selectedValues` so the group
 * satisfies `CngxControlValue<T[]>` without owning two synchronised
 * models - both names point to the same `ModelSignal<T[]>` instance.
 *
 * Per Pillar 1 (derive, don't manage), every derived flag is a
 * `computed()` - there is no manual sync between membership and the
 * exposed flags. Per Pillar 3 (composition over configuration), the
 * group composes `CngxRovingTabindex` as a host directive and emits
 * no implicit children - consumers project `<cngx-checkbox>` instances
 * (or any other CNGX_CONTROL_VALUE-bearing leaf) and bind each leaf's
 * value-tracking themselves.
 *
 * `[allValues]` is optional; when supplied, `allSelected` reflects
 * "every option ticked" rather than the vacuous "every selected value
 * is still selected" default. Consumers that wire a master checkbox
 * pass the full option pool here so `toggleAll()` can
 * select-or-clear-all per the user's mental model.
 *
 * `[keyFn]` lets consumers with object-typed values map each value
 * to a stable membership key (typically `(v) => v.id`). Without it,
 * membership uses identity / primitive equality - which silently
 * breaks across re-emissions when the consumer refetches array
 * elements with the same id but new references.
 *
 * `[state]` is an optional `CngxAsyncState<unknown>` input; when bound,
 * `aria-busy` reflects `state.status() === 'loading'` reactively so AT
 * announces the busy moment without the consumer wiring the attribute
 * by hand. Without an explicit binding the group discovers an ancestor
 * `CNGX_STATEFUL` provider as fallback - the input always wins when
 * both are present.
 *
 * The example below uses string options, so `includes()` membership is
 * exact. With object values, bind `[keyFn]` and compare by key instead.
 *
 * ```html
 * <cngx-checkbox-group
 *   label="Notifications"
 *   [allValues]="options"
 *   [(selectedValues)]="picked"
 *   #g="cngxCheckboxGroup"
 * >
 *   @for (opt of options; track opt) {
 *     <cngx-checkbox
 *       [value]="g.selectedValues().includes(opt)"
 *       (valueChange)="$event ? g.select(opt) : g.deselect(opt)"
 *     >{{ opt }}</cngx-checkbox>
 *   }
 * </cngx-checkbox-group>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/checkbox-group/checkbox-group.component.ts
 * @selector cngx-checkbox-group
 * @since 0.3.0
 * @relatedTo CngxCheckbox, CngxRovingTabindex, CngxRadioGroup
 * <example-url>/#/common/interactive/checkbox/group/basic-select-all-master-projected-leaves</example-url>
 * <example-url>/#/common/interactive/checkbox/group/disabled-cascade</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-checkbox-group, [cngxCheckboxGroup]',
  exportAs: 'cngxCheckboxGroup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: CngxRovingTabindex,
      inputs: ['orientation'],
    },
  ],
  host: {
    class: 'cngx-checkbox-group',
    role: 'group',
    '[attr.id]': 'id()',
    '[attr.aria-label]': 'label()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-disabled]': 'isDisabled() ? "true" : null',
    '[attr.aria-required]': 'required() || groupHost.fieldRequired() ? "true" : null',
    '[attr.aria-invalid]': 'ariaInvalid() ? "true" : null',
    '[attr.aria-errormessage]':
      'ariaInvalid() ? (errorMessageId() ?? groupHost.fieldErrorMessage()) : null',
    '[attr.aria-describedby]': 'groupHost.fieldDescribedBy()',
    '[attr.aria-busy]': 'ariaBusy() ? "true" : null',
    '[class.cngx-checkbox-group--horizontal]': 'orientation() === "horizontal"',
    '(focusin)': 'handleFocusIn()',
    '(focusout)': 'handleFocusOut()',
  },
  providers: [
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxCheckboxGroup },
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxCheckboxGroup },
    { provide: CNGX_CHECKBOX_GROUP, useExisting: CngxCheckboxGroup },
  ],
  template: `<ng-content />`,
  styleUrls: ['./checkbox-group.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class CngxCheckboxGroup<T = unknown> implements CngxControlValue<T[]>, CngxFormFieldControl {
  /**
   * Values currently selected in the group, compared by `keyFn`. Two-way bindable with
   * `[(selectedValues)]`; `value` is an alias of the same model. Default `[]`.
   */
  readonly selectedValues = model<T[]>([]);
  readonly value = this.selectedValues;
  /**
   * Disables the group: `select`, `deselect` and `toggleAll` become no-ops and the host
   * sets `aria-disabled="true"`. Projected checkboxes take the group's disabled state
   * (`aria-disabled`, no flip), like radios in a radio group. Default `false`.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Sets `aria-required="true"` on the host while true. The group performs no
   * validation itself. Default `false`.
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
   * Optional id of an external error message element. The host emits
   * `aria-errormessage="<id>"` only when `aria-invalid="true"` -
   * symmetric with the sibling `aria-invalid` host binding (both gate
   * on `invalid() || errorState()`). Consumers MUST render an element
   * with the supplied id. Default `null` skips the attribute.
   */
  readonly errorMessageId = input<string | null>(null);
  /**
   * Layout direction of the group and the arrow-key axis of the host `CngxRovingTabindex`.
   * `'horizontal'` adds the `cngx-checkbox-group--horizontal` class and moves focus with
   * ArrowLeft/ArrowRight; `'vertical'` moves it with ArrowUp/ArrowDown. Unset, layout and axis
   * are both vertical; a static `orientation="..."` attribute and an `[orientation]` binding
   * both set layout and axis together. Default `'vertical'`.
   */
  readonly orientation = input<'horizontal' | 'vertical'>('vertical');
  /**
   * Accessible name of the group, emitted as `aria-label`. A non-empty label also stops
   * the group from referencing the surrounding `cngx-form-field` label through
   * `aria-labelledby`. Default `undefined`.
   */
  readonly label = input<string | undefined>(undefined);

  /**
   * Explicit `aria-labelledby` target id. Wins over the automatic
   * field-label reference applied inside a `cngx-form-field`.
   */
  readonly labelledBy = input<string | undefined>(undefined);
  /**
   * Full option pool behind a select-all control. When set, `allSelected` is true only
   * if every pool value is selected, and `toggleAll` selects the missing pool values or
   * clears them all. When unset, `allSelected` is true for any non-empty selection and
   * `toggleAll` only clears. Default `undefined`.
   */
  readonly allValues = input<readonly T[] | undefined>(undefined);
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
   * Maps a value to the key used for membership checks, for example `(v) => v.id` for
   * object values so re-fetched instances with the same id still match. Default is the
   * identity function.
   */
  readonly keyFn = input<(value: T) => unknown>((v) => v);

  private readonly controller: SelectionController<T> = inject(
    CNGX_SELECTION_CONTROLLER_FACTORY,
  )<T>(this.selectedValues, {
    keyFn: (v) => this.keyFn()(v),
  });

  private readonly roving = inject(CngxRovingTabindex, { host: true });

  constructor() {
    // A static orientation attribute already reached the roving directive (host directives get
    // their attribute inputs before this constructor runs) while this.orientation() still holds
    // the default, so only the attribute-less case is seeded. A [orientation] property binding
    // lands in the update pass and overwrites the seed.
    const staticOrientation = inject(new HostAttributeToken('orientation'), { optional: true });
    if (staticOrientation === null) {
      this.roving.orientation.set(this.orientation());
    }
    inject(DestroyRef).onDestroy(() => this.controller.destroy());
  }

  readonly selectedCount = this.controller.selectedCount;

  readonly noneSelected = computed(() => this.selectedCount() === 0);

  readonly allSelected = computed(() => {
    const pool = this.allValues();
    if (pool === undefined) {
      return this.selectedCount() > 0;
    }
    if (pool.length === 0) {
      return false;
    }
    for (const v of pool) {
      if (!this.controller.isSelected(v)()) {
        return false;
      }
    }
    return true;
  });

  /**
   * True while some but not all `[allValues]` members are selected; values outside the
   * pool do not count. Always `false` without `[allValues]`.
   */
  readonly someSelected = computed(() => {
    const pool = this.allValues();
    if (pool === undefined) {
      return false;
    }
    return !this.allSelected() && pool.some((v) => this.controller.isSelected(v)());
  });

  protected readonly groupHost = injectInteractiveGroupHost({
    uidPrefix: 'cngx-checkbox-group-',
    control: this,
    invalid: this.invalid,
    state: this.state,
    label: this.label,
    labelledBy: this.labelledBy,
  });

  /**
   * The group's own `disabled` OR the disabled state of the field this group is the control of.
   * Projected checkboxes take it into their own disabled state.
   *
   * @since 0.4.0
   */
  readonly isDisabled = computed(() => this.disabled() || this.groupHost.fieldDisabled());

  /**
   * The group is the control of a readonly field; projected checkboxes keep focus and skip
   * their value write.
   *
   * @since 0.4.0
   */
  readonly isReadonly = computed(() => this.groupHost.fieldReadonly());

  /** Disabled, or the control of a readonly field: `select`, `deselect` and `toggleAll` do nothing. */
  protected readonly interactionLocked = computed(() => this.isDisabled() || this.isReadonly());

  protected readonly ariaLabelledBy = this.groupHost.ariaLabelledBy;

  protected readonly ariaBusy = this.groupHost.ariaBusy;

  /**
   * Selects or clears the whole group. With `allValues` set it selects every missing
   * pool value, or removes the pool values when all are already selected; without
   * `allValues` it clears a non-empty selection. No-op while disabled or readonly.
   */
  toggleAll(): void {
    if (this.interactionLocked()) {
      return;
    }
    const pool = this.allValues();
    if (pool !== undefined) {
      this.controller.toggleAll(pool);
      return;
    }
    if (this.selectedCount() > 0) {
      this.controller.clear();
    }
  }

  /**
   * Adds `value` to `selectedValues` unless a value with the same `keyFn` key is
   * already selected. No-op while disabled or readonly.
   */
  select(value: T): void {
    if (this.interactionLocked()) {
      return;
    }
    this.controller.select(value);
  }

  /**
   * Removes the value with the same `keyFn` key as `value` from `selectedValues`. No-op
   * while disabled or readonly or when the value is not selected.
   */
  deselect(value: T): void {
    if (this.interactionLocked()) {
      return;
    }
    this.controller.deselect(value);
  }

  readonly id = this.groupHost.id;

  readonly focused = this.groupHost.focused;

  /** Empty when no values selected. */
  readonly empty = this.controller.isEmpty;

  readonly errorState = this.groupHost.errorState;

  protected readonly ariaInvalid = this.groupHost.ariaInvalid;

  protected handleFocusIn(): void {
    this.groupHost.handleFocusIn();
  }

  protected handleFocusOut(): void {
    this.groupHost.handleFocusOut();
  }
}
