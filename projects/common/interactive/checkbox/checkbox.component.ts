import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
  model,
  type TemplateRef,
} from '@angular/core';
import { CngxRovingItem, CngxRovingTabindex } from '@cngx/common/a11y';
import { CngxCheckboxIndicator } from '@cngx/common/display';
import { CNGX_FORM_FIELD_CONTROL, type CngxFormFieldControl } from '@cngx/core/tokens';
import { injectActivationGuard, nextUid } from '@cngx/core/utils';

import { CNGX_CHECKBOX_GROUP } from '../checkbox-group/checkbox-group.token';
import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { injectInteractiveGroupHost } from '../group-host/group-host';
import { createActivationKeyHandler } from '../keyboard/activation-key';

/**
 * Single-value boolean checkbox with indeterminate support and W3C
 * `role="checkbox"` semantics. Click, Space, and Enter all advance
 * `value`; an indeterminate checkbox advances to `value=true`,
 * `indeterminate=false` in a single step (per WAI-ARIA tristate
 * semantics - there is no path that lands the checkbox back in
 * `'mixed'` from a user click).
 *
 * Space and Enter run through `createActivationKeyHandler`: on a
 * non-button host they cancel the key's default (also while disabled,
 * so Space does not scroll) and advance once per press, a key from a
 * focused element inside the label is left to it, and on a native
 * `<button cngxCheckbox>` host the click the browser synthesizes is the
 * only activation; give it `type="button"`, or inside a `<form>` that
 * click submits. A `<button>` host also keeps the browser's button
 * padding, border and background, which the checkbox does not reset:
 * prefer a `<div>` or `<span>` host, or reset them in your own styles.
 *
 * `value` and `indeterminate` are both `ModelSignal<boolean>` so
 * consumers can two-way-bind both: `[(value)]` for the canonical
 * checked/unchecked state, `[(indeterminate)]` for the tri-state
 * marker most often driven by a parent group's "some-but-not-all"
 * computation. `disabled` is also a `ModelSignal<boolean>` to keep
 * the `CngxFormBridge`'s `setDisabledState` write path consistent
 * across the family.
 *
 * Visual indicator state is delegated to `<cngx-checkbox-indicator>`
 * from `@cngx/common/display`; this interactive molecule owns role,
 * keyboard, and ARIA wiring and composes the display atom. Per
 * Pillar 3, the visual atom is
 * reused - never re-drawn here.
 *
 * `aria-checked` is a reactive computed: `indeterminate() ? 'mixed' :
 * value() ? 'true' : 'false'`. The description span for
 * `disabledReason` follows the same rule as `CngxToggle`: always in the
 * DOM, but both its `aria-hidden` and the host's `aria-describedby`
 * reference are gated on `effectiveDisabled() && disabledReason()`, so a reason
 * set on an enabled checkbox announces nothing and stays out of reading
 * order. Disabled renders as `aria-disabled` plus `injectActivationGuard`,
 * never the native attribute: with a `disabledReason` a standalone
 * checkbox stays a tab stop so the reason is reachable by keyboard,
 * without one it leaves the tab order. Click, Space and Enter change
 * nothing in both cases; roving still skips a leaf disabled by its own
 * input.
 *
 * ```html
 * <cngx-checkbox [(value)]="acceptTerms">I accept the terms</cngx-checkbox>
 *
 * <cngx-checkbox
 *   [value]="allSelected()"
 *   [indeterminate]="someSelected() && !allSelected()"
 *   (valueChange)="toggleAll($event)"
 * >Select all</cngx-checkbox>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/checkbox/checkbox.component.ts
 * @selector cngx-checkbox
 * @since 0.3.0
 * @relatedTo CngxCheckboxGroup, CngxCheckboxIndicator, CngxToggle, CngxRadio
 * <example-url>/#/common/interactive/checkbox/group/basic-select-all-master-projected-leaves</example-url>
 * <example-url>/#/common/interactive/checkbox/group/disabled-cascade</example-url>
 * <example-url>/#/common/interactive/checkbox/base/basic-two-way-binding</example-url>
 * <example-url>/#/common/interactive/checkbox/base/custom-check-dash-glyphs</example-url>
 * <example-url>/#/common/interactive/checkbox/base/disabled</example-url>
 * <example-url>/#/common/interactive/checkbox/base/tri-state-select-all-pattern</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-checkbox, [cngxCheckbox]',
  exportAs: 'cngxCheckbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: CngxRovingItem,
      inputs: ['cngxRovingItemDisabled: disabled'],
    },
  ],
  imports: [CngxCheckboxIndicator],
  host: {
    class: 'cngx-checkbox',
    role: 'checkbox',
    '[attr.id]': 'id()',
    '[attr.aria-checked]': 'ariaChecked()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-readonly]': 'readonlyLocked() ? "true" : null',
    '[attr.aria-invalid]': 'ariaInvalid() ? "true" : null',
    '[attr.aria-errormessage]': 'ariaInvalid() ? (errorMessageId() ?? fieldErrorMessage()) : null',
    '[attr.aria-describedby]': 'ariaDescribedBy()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-required]': 'groupHost.fieldRequired() ? "true" : null',
    '[attr.tabindex]': 'hostTabindex()',
    '[class.cngx-checkbox--checked]': 'value()',
    '[class.cngx-checkbox--indeterminate]': 'indeterminate()',
    '[class.cngx-checkbox--disabled]': 'effectiveDisabled()',
    '(click)': 'handleClick()',
    '(keydown.space)': 'handleActivationKey($event)',
    '(keydown.enter)': 'handleActivationKey($event)',
    '(focusin)': 'handleFocusIn()',
    '(focusout)': 'handleFocusOut()',
  },
  providers: [
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxCheckbox },
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxCheckbox },
  ],
  template: `
    <cngx-checkbox-indicator
      variant="checkbox"
      [checked]="value()"
      [indeterminate]="indeterminate()"
      [disabled]="effectiveDisabled()"
      [checkGlyph]="checkGlyph()"
      [dashGlyph]="dashGlyph()"
    />
    <span class="cngx-checkbox__label" [id]="labelId">
      <ng-content />
    </span>
    <span
      [id]="describedId"
      class="cngx-checkbox__sr-only"
      [attr.aria-hidden]="effectiveDisabled() && disabledReason() ? null : 'true'"
      >{{ disabledReason() }}</span
    >
  `,
  styleUrls: ['./checkbox.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class CngxCheckbox implements CngxControlValue<boolean>, CngxFormFieldControl {
  /**
   * Checked state of the checkbox. Two-way bindable with `[(value)]`; click, Space and
   * Enter flip it while the checkbox is enabled. Reflected as `aria-checked` (`'mixed'`
   * while `indeterminate`). Default `false`.
   */
  readonly value = model<boolean>(false);
  /**
   * Tri-state flag. While true, `aria-checked` is `'mixed'` and the indicator shows the
   * dash glyph instead of the check. Activating an indeterminate checkbox sets `value`
   * to `true` and clears the flag. Default `false`.
   */
  readonly indeterminate = model<boolean>(false);
  /**
   * Disables the checkbox: the host sets `aria-disabled="true"`, an activation guard
   * swallows the click, and Space and Enter change nothing. With a `disabledReason`
   * a standalone checkbox stays focusable and the reason is announced on focus;
   * without one it leaves the tab order (`tabindex="-1"`). It is also forwarded to
   * the host `CngxRovingItem`, so arrow-key navigation in a roving group skips the
   * checkbox. Default `false`.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Bridge-writable invalid state. `model<boolean>` mirrors `disabled`
   * so external integrations (RF/Signal-Forms bridges, custom validity
   * adapters) can drive it without a parallel API path - consumers
   * typically read only.
   */
  readonly invalid = model<boolean>(false);
  /**
   * Optional id of an external error message element (e.g. a sibling
   * rendered by `<cngx-form-field>` or a consumer-owned `<span>`).
   * The host emits `aria-errormessage="<id>"` only when
   * `aria-invalid="true"` - symmetric with the sibling `aria-invalid`
   * host binding (both gate on `invalid() || errorState()`). Consumers
   * MUST render an element with the supplied id; passing an id without
   * a matching element produces a dangling AT reference. Default
   * `null` skips the attribute entirely.
   */
  readonly errorMessageId = input<string | null>(null);
  /**
   * Free text that explains why the checkbox is disabled, rendered in a
   * screen-reader-only span. The host references it through `aria-describedby` only
   * while `disabled` is true and the text is non-empty. Default `''` (no text).
   */
  readonly disabledReason = input<string>('');
  /**
   * Template that replaces the built-in check mark in the indicator while the checkbox
   * is checked. Default `null` keeps the built-in glyph.
   */
  readonly checkGlyph = input<TemplateRef<void> | null>(null);
  /**
   * Template that replaces the built-in dash in the indicator while `indeterminate` is
   * true. Default `null` keeps the built-in glyph.
   */
  readonly dashGlyph = input<TemplateRef<void> | null>(null);

  protected readonly describedId = nextUid('cngx-checkbox-desc');

  /**
   * `aria-describedby` reference, gated on `disabled() && disabledReason()`
   * (Toggle/Radio convergence): accname 1.2 §2A traverses a directly
   * referenced hidden node, so the id must only be emitted while the
   * description applies.
   */
  protected readonly describedById = computed<string | null>(() =>
    this.effectiveDisabled() && this.disabledReason() ? this.describedId : null,
  );

  private readonly rovingParent = inject(CngxRovingTabindex, {
    optional: true,
    skipSelf: true,
  });

  private readonly group = inject(CNGX_CHECKBOX_GROUP, { optional: true });

  /**
   * Disabled without a `disabledReason`: nothing to announce on focus, so the
   * standalone host leaves the tab order. With a reason it stays a tab stop.
   */
  private readonly leavesTabOrder = computed(
    () => this.effectiveDisabled() && !this.disabledReason(),
  );

  /**
   * When inside a `CngxRovingTabindex` parent (typically `CngxCheckboxGroup`),
   * yields `null` so the roving controller owns the `tabindex` attribute
   * uncontested. Standalone, `0`, or `-1` only while disabled without a
   * `disabledReason`. Mirrors `CngxCard.hostTabindex`.
   */
  protected readonly hostTabindex = computed<number | null>(() => {
    if (this.rovingParent) {
      return null;
    }
    return this.leavesTabOrder() ? -1 : 0;
  });

  protected readonly ariaChecked = computed<'true' | 'false' | 'mixed'>(() =>
    this.indeterminate() ? 'mixed' : this.value() ? 'true' : 'false',
  );

  protected readonly groupHost = injectInteractiveGroupHost({
    uidPrefix: 'cngx-checkbox-',
    invalid: this.invalid,
    control: this,
  });

  protected readonly labelId = nextUid('cngx-checkbox-label');

  /**
   * The consumer `disabled` OR the disabled state of the field this checkbox is the control of
   * OR the disabled state of the surrounding `CngxCheckboxGroup`.
   */
  protected readonly effectiveDisabled = computed(
    () => this.disabled() || this.groupHost.fieldDisabled() || this.group?.isDisabled() === true,
  );
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `effectiveDisabled` walks its producer list.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.effectiveDisabled() ? 'true' : null,
  );

  /** The control of a readonly field, or a leaf of a group that is: `aria-readonly`, no flip. */
  protected readonly readonlyLocked = computed(
    () => this.groupHost.fieldReadonly() || this.group?.isReadonly() === true,
  );

  /** Disabled or readonly-locked: the value stays, focus stays reachable. */
  protected readonly interactionLocked = computed(
    () => this.effectiveDisabled() || this.readonlyLocked(),
  );

  /** @internal */
  protected readonly fieldErrorMessage = this.groupHost.fieldErrorMessage;

  /**
   * Inside a field whose control this checkbox is: the field label, then the
   * checkbox's own text. The field label alone would drop "I agree" from the
   * name. `null` otherwise, the name comes from the content.
   */
  protected readonly ariaLabelledBy = computed(() => {
    const field = this.groupHost.fieldLabelledBy();
    return field ? `${field} ${this.labelId}` : null;
  });

  /** Field description ids, then the gated disabled reason. */
  protected readonly ariaDescribedBy = computed(
    () =>
      [this.groupHost.fieldDescribedBy(), this.describedById()].filter(Boolean).join(' ') || null,
  );

  readonly id = this.groupHost.id;

  readonly focused = this.groupHost.focused;

  /**
   * Empty when value is `false` AND not in tri-state intermediate. An
   * indeterminate checkbox carries user-visible state, so it does not
   * count as empty for forms purposes.
   */
  readonly empty = computed(() => !this.value() && !this.indeterminate());

  readonly errorState = this.groupHost.errorState;

  protected readonly ariaInvalid = this.groupHost.ariaInvalid;

  constructor() {
    injectActivationGuard(() => this.effectiveDisabled());
  }

  protected handleClick(): void {
    this.advance();
  }

  protected readonly handleActivationKey = createActivationKeyHandler(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
    () => this.advance(),
  );

  protected handleFocusIn(): void {
    this.groupHost.handleFocusIn();
  }

  protected handleFocusOut(): void {
    this.groupHost.handleFocusOut();
  }

  private advance(): void {
    if (this.interactionLocked()) {
      return;
    }
    if (this.indeterminate()) {
      this.value.set(true);
      this.indeterminate.set(false);
      return;
    }
    this.value.update((v) => !v);
  }
}
