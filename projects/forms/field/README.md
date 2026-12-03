# @cngx/forms/field

Deterministic ARIA coordination, error gating, and three zero-wrapper field skins (`outline`, `fill`, `bare`) for Signal Forms and `adaptFormControl`-backed Reactive Forms.

## Import

```typescript
import {
  adaptFormControl,
  CngxBindField,
  CngxFieldBox,
  CngxFieldErrors,
  CngxFormErrors,
  CngxFormField,
  CngxHint,
  CngxLabel,
  CngxPrefix,
  CngxRequired,
  CngxSuffix,
  focusFirstError,
  provideFormField,
  withConstraintHints,
  withErrorMessages,
  withFieldSkin,
  withRequiredMarker,
} from '@cngx/forms/field';
```

## Surface overview

| Category | Exports |
|-|-|
| Components | `CngxFormField`, `CngxFieldErrors`, `CngxFormErrors`, `CngxRequired` |
| Field & box directives | `CngxFormFieldPresenter`, `CngxLabel`, `CngxHint`, `CngxError`, `CngxFieldBox`, `CngxFieldSkinHost`, `CngxPrefix` (`cngxPrefixInteractive`), `CngxSuffix` (`cngxSuffixInteractive`) |
| Bridges | `CngxBindField`, `CngxListboxFieldBridge`, `CngxSliderFieldBridge`, `CngxRangeSliderFieldBridge`, `CngxErrorScopeFieldBridge` |
| Providers & features | `provideFormField` (`At`), `provideErrorMessages`, `withErrorMessages`, `withConstraintHints`, `withRequiredMarker`, `withErrorStrategy`, `withFieldSkin`, `withAutocompleteMappings`, `withNoSpellcheck` |
| Utilities & tokens | `focusFirstError`, `adaptFormControl`, `createFieldControlAria`, `createFieldSync`, `CNGX_FORM_FIELD_CONTROL`, `CNGX_FORM_FIELD_HOST`, `CNGX_ERROR_MESSAGES`, `CNGX_FORM_FIELD_CONFIG`, `CNGX_FIELD_BOX`, `CNGX_VALUE_TRANSFORMER` |

## Quick start

```typescript
provideFormField(
  withErrorMessages({
    required: () => 'This field is required.',
    email: () => 'Invalid email address.',
  }),
  withConstraintHints(),
  withRequiredMarker(),
);
```

```html
<cngx-form-field [field]="emailField">
  <label cngxLabel>Email</label>
  <input cngxInput [formField]="emailField" placeholder="ada@example.com" />
  <span cngxHint>Work address</span>
  <cngx-field-errors />
</cngx-form-field>
```

`cngx-form-field` defaults to `display: contents` and switches to a flex column stack (`--cngx-field-label-gap`, `--cngx-field-hint-gap`) once a direct-child `label[cngxLabel]` is present. State classes (`cngx-field--error`, `--touched`, `--dirty`, `--disabled`, `--required`, `--pending`, `--readonly`, `--hidden`, `--valid`) update reactively from `CngxFormFieldPresenter`.

## Skins and `CngxFieldBox`

`CngxFieldSkinHost` resolves a control's look via `own [skin] / [cngxFieldSkin] -> enclosing cngx-form-field [skin] -> withFieldSkin(...) -> 'outline'`:

| Skin | Visual behaviour | Typical surface |
|-|-|-|
| `outline` | 1px border on all four sides with outer focus ring (WCAG 2.4.13 AAA perimeter). | Standard forms (default). |
| `fill` | Tinted surface with bottom underline (2px focus / error underline; WCAG AA). | Dense forms, Material-aligned layouts. |
| `bare` | Borderless at rest, inset focus/error ring, `100%` inline width (`td:has([data-skin='bare']) { padding: 0; }`). | Table filter rows, inline cell editors, toolbars. |

All three skins share identical box geometry (42px comfortable, 34px compact, 50px spacious; floored at 44px on coarse pointers), so switching skins never shifts layout.

### Grouping affixes and inner labels with `[cngxFieldBox]`

Wrap a main control and its `[cngxPrefix]` / `[cngxSuffix]` affixes in `<span cngxFieldBox>` so the box owns the border, focus ring, and padding click-forwarding:

```html
<cngx-form-field [field]="f.reference" skin="fill">
  <span cngxFieldBox>
    <label cngxLabel>Order reference</label>
    <span cngxPrefix>#</span>
    <input cngxInput [formField]="f.reference" />
    <button type="button" cngxSuffix cngxSuffixInteractive [cngxInputClear]="refInput">Clear</button>
  </span>
  <cngx-field-errors />
</cngx-form-field>
```

- **Direct-child contract:** Direct-child controls inside `cngxFieldBox` automatically resolve to `bare`. One non-affix main control is allowed per box (extra controls warn [`CNGX2020`](../../../core-concepts/error-codes/cngx2020.md); missing direct-child controls warn [`CNGX2021`](../../../core-concepts/error-codes/cngx2021.md)). Multi-part organisms like `<cngx-phone-input>` or `<cngx-select>` are already boxes; place them directly in `<cngx-form-field>`.
- **Inner vs outer label:** Placing `<label cngxLabel>` inside `cngxFieldBox` stacks it above the value line inside the box (56px comfortable, 48px compact, 64px spacious); placing it outside stacks it above the box. cngx never floats labels.
- **Affix accessibility:** `[cngxPrefix]` and `[cngxSuffix]` default to `aria-hidden="true"`. Add `cngxPrefixInteractive` / `cngxSuffixInteractive` on button or link affixes so they stay focusable and accessible. When embedding an auxiliary `<cngx-select>` affix inside another control's box, provide `{ provide: CngxFormFieldPresenter, useValue: null }` on that select so it does not register as the outer field's control.
- **Standalone value inputs:** `CngxInput` hosts `CngxFieldSkinHost` automatically. Lone inputs without `cngxInput` (such as `<input cngxNumericInput cngxFieldSkin="bare" aria-labelledby="col-price" />`) opt in via `cngxFieldSkin`.

## Bridging controls and atoms

### Binding an atom

Interactive atoms from `@cngx/common/interactive` (checkboxes, toggles, interactive chips, and radio / checkbox / button-toggle / chip groups) discover `<cngx-form-field>` automatically and sync their `value` model without an explicit value binding:

```html
<cngx-form-field [field]="f.terms">
  <cngx-checkbox>I accept the terms</cngx-checkbox>
</cngx-form-field>
```

Adding a redundant `[(value)]="f.terms().value"` keeps the field pristine and warns [`CNGX2032`](../../../core-concepts/error-codes/cngx2032.md) in dev mode. A disabled field disables the atom; a readonly field locks mutations while keeping focus and `aria-readonly`.

### Bridges for sliders, listboxes, and foreign controls

- **Sliders & listboxes:** Add `cngxSliderFieldBridge`, `cngxRangeSliderFieldBridge`, or `cngxListboxFieldBridge` on the host element.
- **Foreign / CVA controls:** Add `[cngxBindField]` to project field IDs, ARIA, and focus/blur tracking onto native inputs without `cngxInput`, `<mat-select>`, or third-party CVA widgets while value flow stays on `[formField]` or `[formControl]`.
- **Custom signal controls:** Call `createFieldControlAria(presenter)` and `createFieldSync(options)` in your component's injection context.

## Theming

Spacing tokens (`--cngx-field-padding-block`, `--cngx-field-padding-inline`, `--cngx-field-affix-gap`, `--cngx-field-label-gap`, `--cngx-field-hint-gap`) resolve from `--cngx-space-*` directly on `.cngx-field-box`, the skinned control, or `cngx-form-field` so `[data-density]` scales them; scope custom overrides to those selectors rather than `:root`. Under Angular Material, `@use '@cngx/themes/material/field-theme' as form-field; @include form-field.theme($theme);` bridges `--mat-sys-*` onto `--cngx-field-*`.

<details class="cc-details">
<summary>CSS custom properties (24 tokens)</summary>
<div class="cc-details-body">

| Token | Purpose |
|-|-|
| `--cngx-field-fill-bg` / `--cngx-field-fill-bg-hover` | `fill` surface at rest and on hover |
| `--cngx-field-underline-color` / `-focus-color` / `-size` | `fill` bottom underline colours and active thickness (`2px`) |
| `--cngx-field-outline-color` / `--cngx-field-border-width` | `outline` border colour and shared box border width (`1px`) |
| `--cngx-field-disabled-color` | Disabled value text colour |
| `--cngx-field-bare-inline-size` | Width of `bare` controls (`100%` default) |
| `--cngx-field-ring-width` / `-ring-color` / `-ring-offset` | Focus ring geometry and colour (`outline`, `bare`, and select triggers) |
| `--cngx-field-affix-color` / `--cngx-field-affix-divider` | Decorative affix colour and optional separator width (`0px`) |
| `--cngx-field-placeholder-color` | Native control placeholder colour |
| `--cngx-field-label-font-size` / `-weight` / `-color` / `-inner-label-line` | Label typography and inner-box label line height |
| `--cngx-field-hint-font-size` / `-hint-color` | Hint and error list text size and hint colour |
| `--cngx-field-label-gap` / `--cngx-field-hint-gap` | Vertical gaps inside the field stack (`--cngx-space-xs`) |
| `--cngx-field-error-color` | Error text, error label, and `bare` error ring colour |

</div>
</details>

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/field/)
- Guides: [Forms & Inputs](../../../core-concepts/forms-and-inputs.md) and [Forms Integration](../../../core-concepts/forms-integration.md).
- Stories: `examples/stories/forms/field/`.
