import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  Renderer2,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
} from '@angular/core';
import { CNGX_CHIP_LEAF, CngxChip, type CngxChipLeaf } from '@cngx/common/display';
import { CNGX_FORM_FIELD_CONTROL, type CngxFormFieldControl } from '@cngx/core/tokens';
import { nextUid } from '@cngx/core/utils';
import { CngxRuntimeError } from '@cngx/utils';

import { CNGX_CHIP_GROUP_HOST } from '../chip-group/chip-group-host.token';
import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { injectInteractiveGroupHost } from '../group-host/group-host';
import { createActivationKeyHandler } from '../keyboard/activation-key';

/**
 * Standalone interactive chip - applies onto `<cngx-chip>` from
 * `@cngx/common/display` and wires `role="checkbox"` selection
 * semantics with a local-owned form-bound boolean. Provides
 * `CNGX_CONTROL_VALUE` so `CngxFormBridge` can adapt it
 * to Reactive Forms and `<cngx-form-field [field]>` paths can drive
 * it through Signal Forms.
 *
 * **Use this when** the chip stands alone (e.g. a removable filter
 * tag, a single suggestion chip outside any chip-group). For chips
 * inside a `<cngx-chip-group>` / `<cngx-multi-chip-group>`, use
 * `[cngxChipInGroup]` instead - that variant derives `selected`
 * from the parent's selection controller as a `computed()`,
 * eliminating the dual-source-of-truth a local model would create.
 * A dev-mode guard (via `afterNextRender`) throws if a standalone
 * chip is mistakenly nested inside a group.
 *
 * **Naming note.** The `CngxControlValue<boolean>` contract requires
 * a `value: ModelSignal<boolean>` field; the public API
 * uses `[(selected)]` for the form state and `[value]` for the
 * chip's payload. Double aliasing reconciles both: the form-bound
 * `value` field is aliased to template binding `[(selected)]`, and
 * the payload `chipValue` field is aliased to template binding
 * `[value]`. Consumers write
 * `<cngx-chip cngxChipInteraction [value]="x" [(selected)]="b">`
 * unchanged.
 *
 * **A11y.** `role="checkbox"` + reactive `aria-checked`,
 * `aria-disabled`, and `tabindex` (-1 when disabled, 0 otherwise);
 * `aria-readonly="true"` while the chip is the control of a readonly
 * field. Click, Space and Enter toggle. Space and Enter go through
 * `createActivationKeyHandler`: the key's default is cancelled also
 * while the chip is disabled, a held key toggles once, and a key from a
 * focused descendant is left to that descendant. On a native
 * `<button cngxChipInteraction>` the browser's click is the only
 * activation. Backspace and Delete fire `removeRequest`, only when the
 * chip itself has focus - an output, NOT a state mutation. The consumer
 * decides whether removing the chip means dropping it from a list,
 * deselecting, or something else.
 *
 * **Remove button.** Inside this directive the display chip's remove
 * button is pointer-only (`tabindex="-1"`, `aria-hidden="true"`);
 * keyboard removal is Backspace / Delete. The chip marks a click on
 * that button handled, so `handleClick` does not toggle alongside the
 * chip's `(remove)` output, and keeps it silent while the chip is
 * disabled or the control of a readonly field.
 *
 * **Disabled "why".** The directive appends a hidden span to the host
 * via `Renderer2` (always in the DOM, so the id stays stable
 * across renders). Both the span's `aria-hidden` and the host's
 * `aria-describedby` reference are gated on `disabled() &&
 * disabledReason()` (Toggle/Radio convergence): a reason set on an
 * enabled chip announces nothing and stays out of reading order.
 * Outside that state, consumers may still pass a custom id via
 * `cngxDescribedBy` and the `aria-describedby` host binding routes to
 * that. The two paths are mutually exclusive: the active
 * disabled-reason wins.
 *
 * ```html
 * <cngx-chip cngxChipInteraction [value]="'red'" [(selected)]="redOn">
 *   Red
 * </cngx-chip>
 *
 * <span id="chip-locked-reason" hidden>Tag is locked by your role</span>
 * <cngx-chip
 *   cngxChipInteraction
 *   [value]="tag"
 *   [(selected)]="picked"
 *   [removable]="true"
 *   (removeRequest)="onRemoveTag(tag)"
 *   [disabled]="locked()"
 *   cngxDescribedBy="chip-locked-reason"
 * >{{ tag }}</cngx-chip>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/chip-interaction/chip-interaction.directive.ts
 * @since 0.3.0
 * @relatedTo CngxChipInGroup, CngxChipGroup, CngxMultiChipGroup, CngxChipInput
 * <example-url>/#/common/interactive/chip/interaction/basic-toggle-on-click-space-or-enter</example-url>
 * <example-url>/#/common/interactive/chip/interaction/disabled-state</example-url>
 * <example-url>/#/common/interactive/chip/interaction/removable-with-removerequest-on-backspace-delete</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxChipInteraction]',
  exportAs: 'cngxChipInteraction',
  standalone: true,
  host: {
    class: 'cngx-chip-interaction',
    role: 'checkbox',
    '[attr.id]': 'id()',
    '[attr.aria-checked]': 'ariaCheckedAttr()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-readonly]': 'groupHost.fieldReadonly() ? "true" : null',
    '[attr.aria-invalid]': '(invalid() || errorState()) ? "true" : null',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-required]': 'groupHost.fieldRequired() ? "true" : null',
    '[attr.aria-errormessage]': 'errorMessageId() ?? groupHost.fieldErrorMessage()',
    '[attr.aria-describedby]': 'ariaDescribedBy()',
    '[attr.tabindex]': 'hostTabindex()',
    '[class.cngx-chip-interaction--selected]': 'value()',
    '[class.cngx-chip-interaction--disabled]': 'effectiveDisabled()',
    '(click)': 'handleClick($event)',
    '(keydown.space)': 'handleActivationKey($event)',
    '(keydown.enter)': 'handleActivationKey($event)',
    '(keydown.delete)': 'handleRemoveKeydown($event)',
    '(keydown.backspace)': 'handleRemoveKeydown($event)',
    '(focusin)': 'handleFocusIn()',
    '(focusout)': 'handleFocusOut()',
  },
  providers: [
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxChipInteraction },
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxChipInteraction },
    { provide: CNGX_CHIP_LEAF, useExisting: CngxChipInteraction },
  ],
})
export class CngxChipInteraction<T = unknown>
  implements CngxControlValue<boolean>, CngxFormFieldControl, CngxChipLeaf
{
  /**
   * Chip payload - required identifier the consumer associates with
   * this chip (e.g. a tag string, filter id, entity reference). The
   * directive does not read it, and `(removeRequest)` carries no
   * payload: consumers close over the value in their handler, e.g.
   * `(removeRequest)="drop(tag)"`. Aliased so consumers write
   * `[value]="x"` - see naming note in the class JSDoc.
   */
  readonly chipValue = input.required<T>({ alias: 'value' });

  /**
   * Form-bound selection state. Aliased so consumers write
   * `[(selected)]="b"`; the field name is `value` to satisfy the
   * `CngxControlValue<boolean>` contract used by `CngxFormBridge`.
   * See class JSDoc.
   */
  readonly value = model<boolean>(false, { alias: 'selected' });

  /**
   * Disables the chip, bound two-way as `[(disabled)]`. Default `false`.
   * While `true` the host sets `aria-disabled="true"` and `tabindex="-1"`,
   * and click, Space, Enter, Delete and Backspace do nothing. A form
   * bridge writes it for a disabled control.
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
   * When set, the host emits `aria-errormessage="<id>"` so AT can
   * locate the message; consumers MUST render an element with that id
   * - passing an id without a matching element produces a dangling
   * AT reference. Default `null` skips the attribute entirely.
   * Note: WAI-ARIA dictates that AT ignores this attribute when
   * `aria-invalid` is absent or `"false"`, so a stable always-emitted
   * id is harmless when the field is valid. When unset and the chip is
   * the control of a `cngx-form-field`, the field's error id applies
   * while the field shows its error.
   */
  readonly errorMessageId = input<string | null>(null);
  /**
   * Text that explains why the chip is disabled, default `''`. It is
   * placed in a visually hidden span inside the host and referenced by
   * `aria-describedby`, only while the chip is disabled and the text is
   * non-empty; it takes precedence over `cngxDescribedBy` in that state.
   */
  readonly disabledReason = input<string>('');

  /**
   * Optional consumer-supplied id of an external description element
   * (e.g. a sibling sr-only `<span>`). Consumers bind via
   * `[cngxDescribedBy]="someId"`. Field name `describedBy` matches
   * sibling atoms (`CngxChipInGroup`, `CngxButtonToggle`); the alias
   * preserves the consumer-facing template attribute. Resolved into
   * `aria-describedby` via `resolvedDescribedBy`, which prefers the
   * internal disabled-reason id when `disabledReason` is set.
   */
  readonly describedBy = input<string | null>(null, {
    alias: 'cngxDescribedBy',
  });

  /** Fires on Backspace/Delete keydown - consumer owns the removal. */
  readonly removeRequest = output<void>();

  private readonly describedId = nextUid('cngx-chip-desc');

  protected readonly resolvedDescribedBy = computed<string | null>(() => {
    // Gate on the effective disabled state, not the reason text alone
    // (Toggle/Radio convergence): accname 1.2 §2A traverses a directly
    // referenced hidden node, so the id must only be emitted while the
    // description applies.
    if (this.effectiveDisabled() && this.disabledReason()) {
      return this.describedId;
    }
    return this.describedBy();
  });

  private readonly injector = inject(Injector);

  // Resolved lazily: CngxChip injects this directive through CNGX_CHIP_LEAF
  // while it is constructed, a constructor inject would cycle.
  private readonly chip = computed(() => this.injector.get(CngxChip, null, { self: true }));

  /**
   * Inside a field whose control this chip is: the field label, then the
   * chip's label span (not the host, which also holds the disabled reason).
   * `null` otherwise, the name comes from the content.
   */
  protected readonly ariaLabelledBy = computed(() => {
    const field = this.groupHost.fieldLabelledBy();
    return field ? `${field} ${this.chip()?.labelId() ?? this.id()}` : null;
  });

  /** Field description ids, then the gated disabled reason or `cngxDescribedBy`. */
  protected readonly ariaDescribedBy = computed(
    () =>
      [this.groupHost.fieldDescribedBy(), this.resolvedDescribedBy()].filter(Boolean).join(' ') ||
      null,
  );

  protected readonly groupHost = injectInteractiveGroupHost({
    uidPrefix: 'cngx-chip-',
    invalid: this.invalid,
    control: this,
  });

  /** The consumer `disabled` OR the disabled state of the field this chip is the control of. */
  protected readonly effectiveDisabled = computed(
    () => this.disabled() || this.groupHost.fieldDisabled(),
  );

  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `effectiveDisabled` walks its producer list.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.effectiveDisabled() ? 'true' : null,
  );
  protected readonly hostTabindex = computed<number>(() => (this.effectiveDisabled() ? -1 : 0));
  // Same reason for `value`.
  protected readonly ariaCheckedAttr = computed<'true' | 'false'>(() =>
    this.value() ? 'true' : 'false',
  );

  /** Disabled, or the control of a readonly field: the value stays, focus stays reachable. */
  private readonly interactionLocked = computed(
    () => this.effectiveDisabled() || this.groupHost.fieldReadonly(),
  );

  /** @internal - read by `CngxChip` to silence its remove button. */
  readonly removeLocked = this.interactionLocked;

  /**
   * Element id of the chip, from a static `id` attribute or an `[id]`
   * binding. Written to the host and read by a surrounding
   * `<cngx-form-field>`; unset, `null` or empty falls back to the generated
   * `cngx-chip-` id.
   */
  readonly idInput = input<string | null | undefined>(null, { alias: 'id' });

  /** Resolved element id: the consumer id, else the generated one. */
  readonly id = computed(() => {
    const bound = this.idInput();
    return bound === null || bound === undefined || bound === '' ? this.groupHost.id() : bound;
  });

  readonly focused = this.groupHost.focused;

  /** Empty when the chip is unselected - boolean atom semantics. */
  readonly empty = computed(() => !this.value());

  readonly errorState = this.groupHost.errorState;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly handleActivationKey = createActivationKeyHandler(this.host, () =>
    this.toggleUnlessLocked(),
  );

  constructor() {
    const renderer = inject(Renderer2);
    const span = renderer.createElement('span') as HTMLSpanElement;
    renderer.setAttribute(span, 'id', this.describedId);
    renderer.setAttribute(span, 'aria-hidden', 'true');
    // sr-only via inline styles - directive runs in arbitrary markup, can't
    // require a consumer stylesheet. Every value reads `--cngx-sr-only-*`
    // first so consumers can still override (structural/thematic split).
    renderer.setStyle(span, 'position', 'var(--cngx-sr-only-position, absolute)');
    renderer.setStyle(span, 'width', 'var(--cngx-sr-only-size, 1px)');
    renderer.setStyle(span, 'height', 'var(--cngx-sr-only-size, 1px)');
    renderer.setStyle(span, 'overflow', 'var(--cngx-sr-only-overflow, hidden)');
    renderer.setStyle(span, 'clip', 'var(--cngx-sr-only-clip, rect(0, 0, 0, 0))');
    renderer.setStyle(span, 'white-space', 'var(--cngx-sr-only-white-space, nowrap)');
    renderer.appendChild(this.host, span);

    // Host may outlive the directive (structural re-projection, sibling
    // clear) - without explicit removal the span leaks and the next
    // instance collides on `describedId`.
    inject(DestroyRef).onDestroy(() => {
      // Host may already be detached by a parent structural directive at
      // the same destroy tick; removeChild on a stale parent throws.
      if (span.parentNode === this.host) {
        renderer.removeChild(this.host, span);
      }
    });

    effect(() => {
      const reason = this.effectiveDisabled() && this.disabledReason() ? this.disabledReason() : '';
      untracked(() => {
        if (reason) {
          renderer.removeAttribute(span, 'aria-hidden');
          span.textContent = reason;
        } else {
          renderer.setAttribute(span, 'aria-hidden', 'true');
          span.textContent = '';
        }
      });
    });

    if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
      return;
    }
    const ancestor = inject(CNGX_CHIP_GROUP_HOST, {
      optional: true,
      skipSelf: true,
    });
    afterNextRender(() => {
      if (ancestor !== null) {
        throw new CngxRuntimeError(
          'CNGX1044',
          '[cngxChipInteraction] must not be used inside <cngx-chip-group> / <cngx-multi-chip-group>; use [cngxChipInGroup] instead.',
        );
      }
    });
  }

  protected handleClick(event: MouseEvent): void {
    // CngxChip marks a click on its remove button handled.
    if (event.defaultPrevented) {
      return;
    }
    this.toggleUnlessLocked();
  }

  protected handleRemoveKeydown(event: Event): void {
    if (event.target !== null && event.target !== this.host) {
      return;
    }
    if (this.effectiveDisabled()) {
      return;
    }
    event.preventDefault();
    if (this.interactionLocked()) {
      return;
    }
    this.removeRequest.emit();
  }

  protected handleFocusIn(): void {
    this.groupHost.handleFocusIn();
  }

  protected handleFocusOut(): void {
    this.groupHost.handleFocusOut();
  }

  private toggleUnlessLocked(): void {
    if (this.interactionLocked()) {
      return;
    }
    this.value.update((v) => !v);
  }
}
