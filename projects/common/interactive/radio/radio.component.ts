import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
  model,
  type Signal,
  type TemplateRef,
} from '@angular/core';
import { CNGX_ROVING_ANCHOR, CngxRovingItem, type CngxRovingAnchor } from '@cngx/common/a11y';
import { CngxRadioIndicator, type CngxRadioSkin } from '@cngx/common/display';
import { injectActivationGuard, nextUid } from '@cngx/core/utils';

import { createActivationKeyHandler } from '../keyboard/activation-key';
import { CNGX_RADIO_GROUP, type CngxRadioGroupContract } from './radio-group.token';

/**
 * Single radio leaf. Injects the parent group via `CNGX_RADIO_GROUP`
 * (token, never the concrete `CngxRadioGroup` class) and writes
 * `group.value.set(this.value())` when the user picks it. The leaf
 * does not own a value of its own - `value` is a required `input<T>`
 * supplied by the consumer; checked-ness is derived from
 * `group.value() === this.value()`.
 *
 * Composes `CngxRovingItem` as a host directive with input
 * forwarding (`'cngxRovingItemDisabled: disabled'`) so the
 * consumer's `[disabled]` binding flows into both the radio's
 * own `disabled` model AND the roving directive's skip-test -
 * arrow-key navigation in the parent group (driven by
 * `CngxRovingTabindex`) skips per-radio-disabled leaves
 * automatically. Group-level `[disabled]` is a separate cascade
 * via `radioDisabled = computed(() => group.isDisabled() ||
 * disabled())`; it blocks click + Space/Enter + auto-select
 * (`consumePendingArrowSelect` returns false when the group is
 * disabled) but is NOT forwarded to roving - a fully-disabled
 * group lets focus transit visually while every selection
 * pathway short-circuits. While `radioDisabled()` is true,
 * `injectActivationGuard` also swallows the click, so a consumer
 * `(click)` on the leaf does not run (same rule as `CngxCheckbox`,
 * `CngxToggle` and `CngxButtonToggle`).
 *
 * Selection on click, Space, or Enter (auto-select also fires
 * on arrow nav via `consumePendingArrowSelect`); Tab and
 * programmatic focus do not select on focus alone (W3C APG
 * variant - the parent group's keyboard contract makes this
 * explicit). Space and Enter run through
 * `createActivationKeyHandler`: on a non-button leaf they cancel
 * the key's default (also while disabled) and select once per
 * press; on a native `<button cngxRadio>` leaf the click the
 * browser synthesizes is the only activation; give it
 * `type="button"`, or inside a `<form>` that click submits. A
 * `<button>` leaf also keeps the browser's button padding, border and
 * background, which the radio does not reset: prefer a `<div>` or
 * `<span>` leaf, or reset them in your own styles.
 *
 * The `[attr.name]` host binding is **cosmetic** (parity with
 * native `<input type="radio" name="…">` markup expectations);
 * the `<div role="radio">` host does not participate in HTML
 * form submission, so the attribute carries no functional
 * weight.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/radio/radio.component.ts
 * @selector cngx-radio
 * @since 0.3.0
 * @relatedTo CngxRadioGroup, CngxButtonToggle, CngxChipInGroup
 * <example-url>/#/common/interactive/radio/basic-vertical-group</example-url>
 * <example-url>/#/common/interactive/radio/custom-dot-glyph</example-url>
 * <example-url>/#/common/interactive/radio/disabled-group-cascades-per-radio-overrides</example-url>
 * <example-url>/#/common/interactive/radio/group-skin</example-url>
 * <example-url>/#/common/interactive/radio/orientation-horizontal</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-radio, [cngxRadio]',
  exportAs: 'cngxRadio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: CngxRovingItem,
      inputs: ['cngxRovingItemDisabled: disabled'],
    },
  ],
  providers: [{ provide: CNGX_ROVING_ANCHOR, useExisting: CngxRadio }],
  imports: [CngxRadioIndicator],
  host: {
    class: 'cngx-radio',
    role: 'radio',
    '[attr.aria-checked]': 'ariaCheckedAttr()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-describedby]': 'describedById()',
    '[attr.name]': 'group.name()',
    '[class.cngx-radio--checked]': 'radioChecked()',
    '[class.cngx-radio--disabled]': 'radioDisabled()',
    '(focus)': 'handleFocus()',
    '(click)': 'handleSelect()',
    '(keydown.space)': 'handleActivationKey($event)',
    '(keydown.enter)': 'handleActivationKey($event)',
  },
  template: `
    <cngx-radio-indicator
      [checked]="radioChecked()"
      [disabled]="radioDisabled()"
      [dotGlyph]="dotGlyph()"
      [skin]="indicatorSkin()"
    />
    <span class="cngx-radio__label">
      <ng-content />
    </span>
    <span
      [id]="describedId"
      class="cngx-radio__sr-only"
      [attr.aria-hidden]="radioDisabled() && disabledReason() ? null : 'true'"
      >{{ disabledReason() }}</span
    >
  `,
  styleUrls: ['./radio.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class CngxRadio<T = unknown> implements CngxRovingAnchor {
  protected readonly group = inject<CngxRadioGroupContract<T>>(CNGX_RADIO_GROUP);

  /**
   * Value this radio represents (required). The radio is checked while the group's
   * `value` is strictly equal to it, and choosing the radio writes it to the group.
   */
  readonly value = input.required<T>();
  /**
   * Disables this radio. The radio also counts as disabled while its group is disabled;
   * that effective state sets `aria-disabled="true"`, an activation guard swallows the
   * click (consumer `(click)` listeners included), and Space and Enter change nothing.
   * Also forwarded to the host `CngxRovingItem`, so arrow-key navigation skips it.
   * Default `false`.
   */
  readonly disabled = model<boolean>(false);
  /**
   * Free text that explains why the radio is disabled, rendered in a screen-reader-only
   * span. The host references it through `aria-describedby` only while the radio is
   * effectively disabled (own flag or group) and the text is non-empty. Default `''`
   * (no text).
   */
  readonly disabledReason = input<string>('');
  /**
   * Template that replaces the built-in dot in the indicator while the radio is
   * checked. Default `null` keeps the built-in dot.
   */
  readonly dotGlyph = input<TemplateRef<void> | null>(null);
  /**
   * Indicator skin for this radio. Wins over the group's `[skin]`;
   * `undefined` (default) falls back to it, then to the
   * `CNGX_RADIO_CONFIG` cascade.
   */
  readonly skin = input<CngxRadioSkin | undefined>(undefined);

  protected readonly describedId = nextUid('cngx-radio-desc');

  protected readonly radioChecked = computed(() => this.group.value() === this.value());

  /** @internal Implements CngxRovingAnchor for the composed CngxRovingItem. */
  readonly rovingAnchor: Signal<boolean> = this.radioChecked;

  protected readonly radioDisabled = computed(() => this.group.isDisabled() || this.disabled());

  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `radioChecked` walks its producer list.
  protected readonly ariaCheckedAttr = computed<'true' | 'false'>(() =>
    this.radioChecked() ? 'true' : 'false',
  );
  // Same reason for `radioDisabled`.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.radioDisabled() ? 'true' : null,
  );

  /** Disabled, or the group is the control of a readonly field: no value write, focus stays. */
  private readonly interactionLocked = computed(
    () => this.radioDisabled() || this.group.isReadonly(),
  );

  protected readonly indicatorSkin = computed(() => this.skin() ?? this.group.skin());

  /**
   * `aria-describedby` reference to the reason span, gated on
   * `radioDisabled() && disabledReason()` - the effective disabled state
   * (`aria-disabled` reflects the same signal), so a reason set on an
   * enabled leaf announces nothing while a group-disabled leaf still
   * surfaces its reason. Gating on the per-leaf `disabled()` alone would
   * drop the announcement when the parent group disables the leaf. accname
   * 1.2 §2A traverses a directly-referenced hidden node, so the span's
   * `aria-hidden` tracks the same condition.
   */
  protected readonly describedById = computed(() =>
    this.radioDisabled() && this.disabledReason() ? this.describedId : null,
  );

  constructor() {
    injectActivationGuard(() => this.radioDisabled());
  }

  // A group-disabled radio is focusable, so it still consumes the roving flag; the group
  // refuses the selection. Returning early here would leave the flag set for the next,
  // unrelated focus.
  protected handleFocus(): void {
    this.group.consumePendingArrowSelect(this.value(), this.radioDisabled());
  }

  protected handleSelect(): void {
    if (this.interactionLocked()) {
      return;
    }
    this.group.value.set(this.value());
  }

  protected readonly handleActivationKey = createActivationKeyHandler(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
    () => this.handleSelect(),
  );
}
