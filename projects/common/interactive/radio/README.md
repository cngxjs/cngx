# Radio

Single-select radio group plus its leaves. `CngxRadioGroup` owns the canonical `value` and provides the parent contract through `CNGX_RADIO_GROUP`; `CngxRadio` injects that token, never the concrete group class. The pair is a coordinated molecule: the group hosts `CngxRovingTabindex` for arrow-key focus movement, the leaves render through `CngxRadioIndicator` from `@cngx/common/display`, and checked-ness is derived per leaf from `group.value() === radio.value()` rather than stored.

## Import

```ts
import { CngxRadioGroup, CngxRadio } from '@cngx/common/interactive';
```

## Quick start

```html
<!-- Basic two-way binding -->
<cngx-radio-group [(value)]="payment" name="payment-method">
  <cngx-radio value="card">Credit card</cngx-radio>
  <cngx-radio value="cash">Cash on delivery</cngx-radio>
  <cngx-radio value="invoice">Invoice</cngx-radio>
</cngx-radio-group>
```

```ts
protected readonly payment = signal<'card' | 'cash' | 'invoice' | undefined>(undefined);
```

Drop the same atom into a Signal Forms field, no value binding (see [Binding an atom](../../../forms/field/README.md#binding-an-atom)):

```html
<cngx-form-field [field]="form.payment">
  <cngx-radio-group>
    <cngx-radio value="card">Credit card</cngx-radio>
    <cngx-radio value="cash">Cash on delivery</cngx-radio>
    <cngx-radio value="invoice">Invoice</cngx-radio>
  </cngx-radio-group>
</cngx-form-field>
```

## `CngxRadioGroup` API

Selector: `cngx-radio-group, [cngxRadioGroup]`. `exportAs: 'cngxRadioGroup'`. Generic over `T`.

| Input | Type | Default | Notes |
|-|-|-|-|
| `value` | `T \| undefined` | `undefined` | `model()`, two-way bindable. Canonical source of truth. |
| `disabled` | `boolean` | `false` | `model()`. Cascades to every leaf. |
| `required` | `boolean` | `false` | `model()`. Sets `aria-required="true"`. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; sets `aria-invalid="true"`. |
| `errorMessageId` | `string \| null` | `null` | Forwarded to `aria-errormessage` when set. |
| `orientation` | `'horizontal' \| 'vertical'` | `'vertical'` | Emitted as `aria-orientation` and drives the layout. The arrow-key axis of the host `CngxRovingTabindex` is fixed to `'both'`. |
| `label` | `string \| undefined` | `undefined` | Forwarded to `aria-label`. |
| `labelledBy` | `string \| undefined` | `undefined` | Emitted as `aria-labelledby`. Wins over the automatic `cngx-form-field` label reference. |
| `state` | `CngxAsyncState<unknown> \| undefined` | `undefined` | Drives `aria-busy` when status is `'loading'`. |
| `name` (`nameInput`) | `string \| undefined` | auto `nextUid('cngx-radio-group')` | HTML-style `name` applied per radio. |
| `skin` | `CngxRadioSkin \| undefined` | `undefined` | Indicator skin for every leaf (`default`, `check`, `tinted`). A leaf's own `skin` wins. |

Read-only signals: `name`, `id`, `focused`, `empty`, `errorState`.

Group provides itself for three tokens: `CNGX_RADIO_GROUP`, `CNGX_CONTROL_VALUE`, `CNGX_FORM_FIELD_CONTROL`.

## `CngxRadio` API

Selector: `cngx-radio, [cngxRadio]`. `exportAs: 'cngxRadio'`. Generic over `T`. Composes `CngxRovingItem` as a host directive with `cngxRovingItemDisabled: disabled` forwarded.

| Input | Type | Default | Notes |
|-|-|-|-|
| `value` | `T` | required | The leaf's identity. Checked when it equals `group.value()`. |
| `disabled` | `boolean` | `false` | `model()`. ORed with the group's `disabled()`. |
| `disabledReason` | `string` | `''` | Rendered into an SR-only span and wired through `aria-describedby` only while the radio is disabled and the reason is non-empty. |
| `dotGlyph` | `TemplateRef<void> \| null` | `null` | Forwarded to `<cngx-radio-indicator>` to replace the default dot. |
| `skin` | `CngxRadioSkin \| undefined` | `undefined` | Indicator skin; falls back to the group's `skin`. |

The radio is not a self-owned input. It writes through the group on click, Space, Enter, or auto-select-on-arrow; checked state is recomputed, never stored.

## Skins

The indicator skin resolves per leaf: the radio's `skin`, then the group's `skin`, then `CNGX_RADIO_CONFIG` from `@cngx/common/display`, then `default`. Set it app-wide or per sub-tree without touching the template:

```ts
bootstrapApplication(App, { providers: [provideRadioConfig(withRadioSkin('check'))] });
```

```html
<cngx-radio-group [(value)]="plan" skin="tinted">
  <cngx-radio value="team">Team</cngx-radio>
  <cngx-radio value="business" skin="check">Business</cngx-radio>
</cngx-radio-group>
```

The skins themselves are documented on `CngxRadioIndicator`.

## `CNGX_RADIO_GROUP` DI contract

The leaf injects `CNGX_RADIO_GROUP` and gets a `CngxRadioGroupContract<T>`. Decompose-ready: replace the group with any implementation of this contract and the leaf keeps working.

```ts
export interface CngxRadioGroupContract<T = unknown> {
  readonly value: ModelSignal<T | undefined>;
  readonly isDisabled: Signal<boolean>;
  readonly isReadonly: Signal<boolean>;
  readonly name: Signal<string>;
  readonly skin: Signal<CngxRadioSkin | undefined>;
  consumePendingArrowSelect(value: T, leafDisabled?: boolean): boolean;
}
```

`value` is a `ModelSignal` because the leaf has to write to it on selection. `consumePendingArrowSelect` implements the W3C auto-select-on-arrow variant: the host `CngxRovingTabindex` raises its navigation-key intent before it moves focus, the newly-focused leaf reads `roving.consumeNavigationKey()` from its `(focus)` handler, and the one-shot hook is cleared so Tab-into-group does not auto-select. Reading an already-set fact (instead of a group-owned `keydown` flag) is what makes the first arrow press select rather than drop.

## Accessibility

| Concern | How it is wired |
|-|-|
| Role | Host renders `role="radiogroup"` on the group and `role="radio"` on each leaf. |
| Orientation | `[orientation]` is emitted as `aria-orientation` and drives the layout only; the host `CngxRovingTabindex` axis is fixed to `'both'`, so all four arrow keys navigate in either layout. |
| Focus traversal | `Tab` enters the group on the checked radio, else on the active one: each leaf marks itself as the `CNGX_ROVING_ANCHOR` while checked, and `CngxRovingTabindex` puts `tabindex="0"` on it while focus is outside the group, `-1` on the rest. A disabled checked radio is skipped. |
| Arrow keys | `ArrowDown` / `ArrowRight` advance focus, `ArrowUp` / `ArrowLeft` retreat, `Home` / `End` jump to first / last. Movement also selects (W3C auto-select variant). |
| Space / Enter | Select the focused leaf. Idempotent on the active one. On a non-button leaf the key's default is cancelled, also while disabled, and holding the key does not select again; on a `<button cngxRadio>` leaf the native click is the only activation; give it `type="button"`, or inside a `<form>` that click submits. A `<button>` leaf also keeps the browser's button padding, border and background, which the radio does not reset; prefer a `<div>` or `<span>` leaf, or reset them in your own styles. |
| Per-leaf disabled | `aria-disabled` is `"true"` on the leaf, and the input is forwarded to `CngxRovingItem`, so disabled leaves are skipped by arrow navigation. |
| Group disabled | `aria-disabled` is `"true"` on the group (also when the field is disabled) and on every leaf. Cascades through `radioDisabled = computed(() => group.isDisabled() \|\| disabled())`. Blocks click, Space, Enter, and auto-select; the activation guard swallows the click on a disabled leaf (per-leaf or group), so consumer `(click)` listeners do not run either. Focus may still transit visually so consumers can read the options. |
| Labelling | `[label]` -> `aria-label` on the group. `[labelledBy]` -> `aria-labelledby`; without it and without a `label`, the group references the surrounding `cngx-form-field` label. Each leaf projects its label via `<ng-content>`; click anywhere on the leaf selects it. |
| `aria-checked` | Emitted as `"true"` / `"false"` on every leaf (never absent). |
| `aria-required`, `aria-invalid`, `aria-busy` | Derived from `required()` or the field's required state, `invalid() \|\| errorState()`, and `state()?.status() === 'loading'` (or an ancestor `CNGX_STATEFUL` when `state` is unbound). |
| `aria-readonly` | Set on the group while it is the control of a readonly field; leaves keep focus and do not select. |
| `aria-errormessage` | Emitted from `errorMessageId`, else from the field's error id. Consumers render the matching element. |
| `aria-describedby` | On the group: the field's description ids. On a leaf: only while it is disabled and `disabledReason` is non-empty; the reason is rendered into an SR-only span on the same leaf. |
| Touched | The group calls `fieldHost?.markAsTouched()` on `focusout`, so Signal Forms / RF bridges see the field as touched once the user leaves the group. |

The `[attr.name]` on each leaf mirrors the group's `name()` for parity with `<input type="radio" name="...">` markup expectations. The `<div role="radio">` host does not participate in HTML form submission, so the attribute is cosmetic.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/radio/) for full input/output reference.
- Stories: `examples/stories/common/interactive/radio/`.
- `CngxRadioIndicator` (`@cngx/common/display`) is the visual glyph the leaf renders; swap its dot with `[dotGlyph]`.
