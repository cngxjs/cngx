import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
  type TemplateRef,
} from '@angular/core';
import { CNGX_FORM_FIELD_CONTROL, type CngxFormFieldControl } from '@cngx/core/tokens';
import { injectActivationGuard, nextUid } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE, type CngxControlValue } from '../control-value/control-value.token';
import { injectInteractiveGroupHost } from '../group-host/group-host';
import { createActivationKeyHandler } from '../keyboard/activation-key';

/**
 * Single-value boolean switch with W3C `role="switch"` semantics. Click,
 * Space, and Enter all flip `value`. Both selectors render the same track,
 * thumb and label template and accept label content via `<ng-content>`:
 * the element form (`<cngx-toggle>`) stands on its own, the attribute form
 * (`[cngxToggle]`) puts the switch on an element you choose, such as a
 * `div` in a settings row.
 *
 * `value` is a `ModelSignal<boolean>` - consumers two-way-bind via
 * `[(value)]` and the directive emits `valueChange` on every flip.
 * `disabled` is also a `ModelSignal<boolean>` so the
 * `CngxFormBridge` can drive it via `setDisabledState`
 * without a separate write path; consumers usually only read or set
 * one direction.
 *
 * `disabledReason` is consumer-supplied free text (no library default).
 * Per Pillar 2 the description span is
 * always in the DOM, but both its `aria-hidden` and the host's
 * `aria-describedby` reference are gated on `disabled() && disabledReason()`,
 * so a reason set on an enabled control announces nothing and stays out of
 * reading order. Gating the reference alone is not enough: accname 1.2 §2A
 * traverses a directly-referenced hidden node, so the span's visibility must
 * track the same condition as the reference.
 *
 * Space and Enter flip a non-button host and cancel the key's default
 * (also while disabled, so Space does not scroll); holding the key flips
 * once, and a key from a focused element inside the label is left to it.
 * On a native `<button cngxToggle>` host the click the browser synthesizes
 * for Space and Enter is the only activation; give it `type="button"`,
 * or inside a `<form>` that click submits. A `<button>` host also keeps
 * the browser's button padding, border and background, which the toggle
 * does not reset: prefer a `<div>` or `<span>` host, or reset them in
 * your own styles.
 *
 * ```html
 * <cngx-toggle [(value)]="emailNotifications">
 *   Receive e-mails
 * </cngx-toggle>
 *
 * <div
 *   cngxToggle
 *   [(value)]="dark"
 *   [disabled]="systemPreferenceLocked()"
 *   disabledReason="Locked by your OS preference"
 * >Dark mode</div>
 * ```
 *
 * ```html
 * <ng-template #icon><span aria-hidden="true">★</span></ng-template>
 * <cngx-toggle [(value)]="featured" [thumbGlyph]="icon">Featured</cngx-toggle>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/toggle/toggle.component.ts
 * @selector cngx-toggle
 * @since 0.3.0
 * @relatedTo CngxCheckbox, CngxButtonToggle, CngxRadio
 * <example-url>/#/common/interactive/toggle/basic-two-way-binding</example-url>
 * <example-url>/#/common/interactive/toggle/custom-thumb-glyph</example-url>
 * <example-url>/#/common/interactive/toggle/disabled-with-reason</example-url>
 * <example-url>/#/common/interactive/toggle/label-position</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level atom
 */
@Component({
  selector: '[cngxToggle], cngx-toggle',
  exportAs: 'cngxToggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'cngx-toggle',
    role: 'switch',
    '[attr.id]': 'id()',
    '[attr.aria-checked]': 'ariaCheckedAttr()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-readonly]': 'groupHost.fieldReadonly() ? "true" : null',
    '[attr.aria-invalid]': '(invalid() || errorState()) ? "true" : null',
    '[attr.aria-errormessage]': 'errorMessageId() ?? groupHost.fieldErrorMessage()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-describedby]': 'ariaDescribedBy()',
    '[attr.aria-required]': 'groupHost.fieldRequired() ? "true" : null',
    '[attr.tabindex]': 'leavesTabOrder() ? -1 : 0',
    '[class.cngx-toggle--checked]': 'value()',
    '[class.cngx-toggle--disabled]': 'effectiveDisabled()',
    '[class.cngx-toggle--label-before]': 'labelPosition() === "before"',
    '(click)': 'handleClick()',
    '(keydown.space)': 'handleActivationKey($event)',
    '(keydown.enter)': 'handleActivationKey($event)',
    '(focusin)': 'handleFocusIn()',
    '(focusout)': 'handleFocusOut()',
  },
  providers: [
    { provide: CNGX_CONTROL_VALUE, useExisting: CngxToggle },
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxToggle },
  ],
  imports: [NgTemplateOutlet],
  template: `
    <span class="cngx-toggle__track" aria-hidden="true">
      <span class="cngx-toggle__thumb">
        @if (thumbGlyph(); as glyph) {
          <ng-container *ngTemplateOutlet="glyph" />
        }
      </span>
    </span>
    <span #label class="cngx-toggle__label" [id]="labelId">
      <ng-content />
    </span>
    <span
      [id]="describedId"
      class="cngx-toggle__sr-only"
      [attr.aria-hidden]="effectiveDisabled() && disabledReason() ? null : 'true'"
      >{{ disabledReason() }}</span
    >
  `,
  styleUrls: ['./toggle.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class CngxToggle implements CngxControlValue<boolean>, CngxFormFieldControl {
  /**
   * On/off state of the switch, reflected as `aria-checked` on the host. Two-way
   * bindable with `[(value)]`; click, Space and Enter flip it while the toggle is
   * enabled. Default `false`.
   */
  readonly value = model<boolean>(false);
  /**
   * Disables the switch: the host sets `aria-disabled="true"`, an activation guard
   * swallows the click, and Space and Enter change nothing. With a `disabledReason`
   * the switch stays focusable and the reason is announced on focus; without one it
   * sets `tabindex="-1"`. Two-way bindable so a forms bridge can write it. Default
   * `false`.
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
   * id is harmless when the field is valid.
   */
  readonly errorMessageId = input<string | null>(null);
  /**
   * Free text that explains why the switch is disabled, rendered in a
   * screen-reader-only span. The host references it through `aria-describedby` only
   * while `disabled` is true and the text is non-empty. Default `''` (no text).
   */
  readonly disabledReason = input<string>('');
  /**
   * Places the projected label before or after the track. `'before'` adds the
   * `cngx-toggle--label-before` class, which reverses the row. Default `'after'`.
   */
  readonly labelPosition = input<'before' | 'after'>('after');
  /**
   * Template rendered inside the thumb, for example an icon. Default `null` renders
   * nothing in the thumb.
   */
  readonly thumbGlyph = input<TemplateRef<void> | null>(null);

  protected readonly describedId = nextUid('cngx-toggle-desc');
  protected readonly labelId = nextUid('cngx-toggle-label');

  protected readonly describedById = computed(() =>
    this.effectiveDisabled() && this.disabledReason() ? this.describedId : null,
  );

  private readonly labelRef = viewChild<ElementRef<HTMLElement>>('label');
  private readonly hasProjectedLabelState = signal(false);
  /**
   * True when static content is projected into the label span. Gates
   * `aria-labelledby`: Chrome's name-from-contents for `role="switch"`
   * does not recurse into the nested `.cngx-toggle__label`, so a
   * projected label would otherwise yield an empty accessible name
   * (Pillar 2). Emitting `aria-labelledby` only when a label is present
   * leaves an icon-only toggle's consumer `aria-label` in force -
   * pointing labelledby at an empty span would blank the name instead.
   */
  protected readonly hasProjectedLabel = this.hasProjectedLabelState.asReadonly();

  constructor() {
    injectActivationGuard(() => this.effectiveDisabled());
    // One-shot post-render read of the projected content (static-label
    // case, the switch-label norm). afterNextRender runs after `<ng-content>`
    // resolves and is outside the reactive graph; on SSR it no-ops and
    // hydrates true on the client (attribute-only, hydration-safe). A
    // late-changing projected label (empty->filled after first render) is
    // intentionally not tracked here.
    afterNextRender(() => {
      this.hasProjectedLabelState.set(
        !!this.labelRef()?.nativeElement.textContent?.trim(),
      );
    });
  }

  protected readonly groupHost = injectInteractiveGroupHost({
    uidPrefix: 'cngx-toggle-',
    invalid: this.invalid,
    control: this,
  });

  /** The consumer `disabled` OR the disabled state of the field this toggle is the control of. */
  protected readonly effectiveDisabled = computed(
    () => this.disabled() || this.groupHost.fieldDisabled(),
  );
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `effectiveDisabled` walks its producer list.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.effectiveDisabled() ? 'true' : null,
  );
  // Same reason for `value`.
  protected readonly ariaCheckedAttr = computed<'true' | 'false'>(() =>
    this.value() ? 'true' : 'false',
  );

  /** Disabled without a `disabledReason`: nothing to announce on focus, so the host leaves the tab order. */
  protected readonly leavesTabOrder = computed(
    () => this.effectiveDisabled() && !this.disabledReason(),
  );

  /** Disabled, or the control of a readonly field: the value stays, focus stays reachable. */
  protected readonly interactionLocked = computed(
    () => this.effectiveDisabled() || this.groupHost.fieldReadonly(),
  );

  /**
   * The field label first while this toggle is the field's control, then
   * the projected label when there is one.
   */
  protected readonly ariaLabelledBy = computed(
    () =>
      [this.groupHost.fieldLabelledBy(), this.hasProjectedLabel() ? this.labelId : null]
        .filter(Boolean)
        .join(' ') || null,
  );

  /** Field description ids, then the gated disabled reason. */
  protected readonly ariaDescribedBy = computed(
    () =>
      [this.groupHost.fieldDescribedBy(), this.describedById()].filter(Boolean).join(' ') || null,
  );

  /** Stable per-instance id used for `<label for>` wiring. */
  readonly id = this.groupHost.id;

  /** Whether the host element currently has DOM focus. */
  readonly focused = this.groupHost.focused;

  /** True when the toggle is `false` (off) - boolean atom semantics. */
  readonly empty = computed(() => !this.value());

  /**
   * Field-host→aggregator cascade. Inside `<cngx-form-field>` the
   * presenter governs visibility (touched / strategy / scope). Outside
   * form-field but inside `<cngxErrorAggregator>` the aggregator's
   * `shouldShow` (reveal-aware) wins. Outside both contexts the atom
   * paints no error skin.
   */
  readonly errorState = this.groupHost.errorState;

  protected handleClick(): void {
    if (this.interactionLocked()) {
      return;
    }
    this.value.update((v) => !v);
  }

  protected readonly handleActivationKey = createActivationKeyHandler(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
    () => this.handleClick(),
  );

  protected handleFocusIn(): void {
    this.groupHost.handleFocusIn();
  }

  protected handleFocusOut(): void {
    this.groupHost.handleFocusOut();
  }
}
