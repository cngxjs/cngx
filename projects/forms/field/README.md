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

Selected exports; the full list is on compodocx.

| Category | Exports |
|-|-|
| Components | `CngxFormField`, `CngxLabel`, `CngxFieldErrors`, `CngxFormErrors`, `CngxRequired` |
| Field & box directives | `CngxFormFieldPresenter`, `CngxHint`, `CngxError`, `CngxFieldBox`, `CngxFieldSkinHost`, `CngxPrefix`, `CngxSuffix` (input aliases `cngxPrefixInteractive` / `cngxSuffixInteractive`) |
| Bridges | `CngxBindField`, `CngxListboxFieldBridge`, `CngxSliderFieldBridge`, `CngxRangeSliderFieldBridge`, `CngxErrorScopeFieldBridge` |
| Providers & features | `provideFormField`, `provideFormFieldAt`, `provideErrorMessages`, `withErrorMessages`, `withConstraintHints`, `withRequiredMarker`, `withErrorStrategy`, `withFieldSkin`, `withAutocompleteMappings`, `withNoSpellcheck`, `injectFormFieldConfig` |
| i18n | `provideFormFieldI18n`, `withFormFieldI18nLabels`, `injectFormFieldI18n`, `CNGX_FORM_FIELD_I18N` |
| Utilities & tokens | `focusFirstError`, `adaptFormControl`, `createFieldControlAria`, `createFieldSync`, `CNGX_FORM_FIELD_CONTROL`, `CNGX_FORM_FIELD_HOST`, `CNGX_FORM_FIELD_REVEAL`, `CNGX_ERROR_MESSAGES`, `CNGX_FORM_FIELD_CONFIG`, `CNGX_FIELD_BOX`, `CNGX_VALUE_TRANSFORMER` |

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

`cngx-form-field` defaults to `display: contents` and switches to a flex column stack (`--cngx-field-label-gap`, `--cngx-field-hint-gap`) once a direct-child `label[cngxLabel]` is present. State classes (`cngx-field--error`, `--touched`, `--dirty`, `--disabled`, `--required`, `--pending`, `--readonly`, `--hidden`, `--valid`, `--focused`, `--empty`) update reactively from `CngxFormFieldPresenter`; its signals (`required()`, `touched()`, `fieldOrControlError()`, `controlFocused()`, `errorId()`, ...) are the contract custom parts read.

- **Label:** `CngxLabel` adds `cngx-label--required`, `cngx-label--error`, `cngx-label--disabled`; `[showRequired]="false"` hides the marker on one label.
- **Required marker:** `<cngx-required>` renders only while the field is required; `marker` sets the text (default `*`), a child `<ng-template>` replaces it.
- **Manual errors:** `[cngxError]` stays in the DOM as `role="status" aria-live="polite"`; gate its content on `#err="cngxError"` / `err.visible()`. Do not combine it with `<cngx-field-errors>` in one field, both take the field's `errorId`.
- **Error list context:** `<cngx-field-errors>` templates receive `$implicit`, `message`, `kind`, `error`, `index`, `first`, `last`.
- **Form summary:** `<cngx-form-errors [fields]="[...]" [show]="submitted()">` lists errors across fields; its template gets `{ errors, count }`.
- **Placement:** label, hint, error, required marker and error list throw [`CNGX2017`](../../../core-concepts/error-codes/cngx2017.md) outside `<cngx-form-field>` (or `[cngxFormFieldPresenter]`).

## Skins and `CngxFieldBox`

`CngxFieldSkinHost` resolves a control's look via `own [skin] / [cngxFieldSkin] -> enclosing cngx-form-field [skin] -> withFieldSkin(...) -> 'outline'`:

| Skin | Visual behaviour | Typical surface |
|-|-|-|
| `outline` | 1px border on all four sides with outer focus ring (WCAG 2.4.13 AAA perimeter). | Standard forms (default). |
| `fill` | Tinted surface with bottom underline (2px focus / error underline; WCAG AA). | Dense forms, Material-aligned layouts. |
| `bare` | Borderless at rest, inset focus/error ring, `100%` inline width. | Table filter rows, inline cell editors, toolbars. |

All three skins share identical box geometry (42px comfortable, 34px compact, 50px spacious; floored at 44px on coarse pointers), so switching skins never shifts layout.

- **Bare in a cell:** the package ships no cell rule; add `td:has([data-skin='bare']) { padding: 0; }` in app CSS so the whole cell is the hit area without a shift. Give a label-less `bare` input `aria-labelledby` pointing at the column header id; outside a field nothing names it.
- **Fill focus:** the `fill` underline meets WCAG 2.4.7 and 2.4.11 but deliberately not 2.4.13 (AAA); under `forced-colors: active` the reset outline returns.
- **Setting the skin:** use `[skin]` on `<cngx-form-field>`; `[cngxFieldSkin]` there does nothing. Never add `cngxFieldSkin` to an element that already hosts the skin (`cngxInput`, `cngxFieldBox`, a select trigger): a second skin host throws `NG0309`.

### Grouping affixes and inner labels with `[cngxFieldBox]`

Wrap a main control and its `[cngxPrefix]` / `[cngxSuffix]` affixes in `<span cngxFieldBox>` so the box owns the border, focus ring, and padding click-forwarding:

```html
<cngx-form-field [field]="f.reference" skin="fill">
  <span cngxFieldBox>
    <label cngxLabel>Order reference</label>
    <span cngxPrefix>#</span>
    <input cngxInput #refInput [formField]="f.reference" />
    <button type="button" cngxSuffix cngxSuffixInteractive [cngxInputClear]="refInput">Clear</button>
  </span>
  <cngx-field-errors />
</cngx-form-field>
```

- **Direct-child contract:** Direct-child controls inside `cngxFieldBox` resolve to `bare`. One non-affix main control is allowed per box. In dev mode the box checks once after first render: more than one main control warns [`CNGX2020`](../../../core-concepts/error-codes/cngx2020.md); otherwise, no direct main control but a nested one behind a wrapper warns [`CNGX2021`](../../../core-concepts/error-codes/cngx2021.md). Multi-part organisms like `<cngx-phone-input>` or `<cngx-select>` are already boxes; place them directly in `<cngx-form-field>`.
- **Inner vs outer label:** Placing `<label cngxLabel>` inside `cngxFieldBox` stacks it above the value line inside the box (56px comfortable, 48px compact, 64px spacious); placing it outside stacks it above the box. cngx never floats labels.
- **Affix accessibility:** `[cngxPrefix]` and `[cngxSuffix]` default to `aria-hidden="true"`. Add `cngxPrefixInteractive` / `cngxSuffixInteractive` on button or link affixes so they stay focusable and accessible.
- **Select as affix:** a select that is the field's value goes directly in `<cngx-form-field>`. An auxiliary picker (a currency select before an amount) goes in the box as `cngxPrefix` / `cngxSuffix`: an affix control is not chosen as the main control while a non-affix control exists, though it stays registered. Add the detach directive below on it as well, so the inner select does not inject the outer presenter and sync its error/ARIA state and value.

  ```ts
  @Directive({ selector: '[appAffixDetach]', providers: [{ provide: CngxFormFieldPresenter, useValue: null }] })
  export class AffixDetach {}
  ```

- **Standalone value inputs:** `CngxInput` hosts `CngxFieldSkinHost`. Lone inputs without `cngxInput` (such as `<input cngxNumericInput cngxFieldSkin="bare" aria-labelledby="col-price" />`) opt in via `cngxFieldSkin`.

## Bridging controls and atoms

### Binding an atom

Interactive atoms from `@cngx/common/interactive` (checkboxes, toggles, interactive chips, and radio / checkbox / button-toggle / chip groups) discover `<cngx-form-field>` and sync their `value` model without an explicit value binding:

```html
<cngx-form-field [field]="f.terms">
  <cngx-checkbox>I accept the terms</cngx-checkbox>
</cngx-form-field>
```

Adding a redundant `[(value)]="f.terms().value"` keeps the field pristine and warns [`CNGX2032`](../../../core-concepts/error-codes/cngx2032.md) in dev mode. A disabled field disables the atom; a readonly field locks mutations, keeps focus, and sets `aria-readonly` where the ARIA role allows it.

### Bridges for sliders, listboxes, and foreign controls

- **Sliders & listboxes:** Add `cngxSliderFieldBridge`, `cngxRangeSliderFieldBridge`, or `cngxListboxFieldBridge` on the host element.
- **Foreign / CVA controls:** Add the bare attribute `cngxBindField` (no input, no brackets) to project field IDs, ARIA, and focus/blur tracking onto native inputs without `cngxInput`, `<mat-select>`, or third-party CVA widgets while value flow stays on `[formField]` or `[formControl]`.
- **Custom signal controls:** Call `createFieldSync(options)` in your component's injection context; `createFieldControlAria(presenter)` needs none, you pass the optional presenter.

## Theming

Spacing tokens (`--cngx-field-padding-block`, `--cngx-field-padding-inline`, `--cngx-field-affix-gap`, `--cngx-field-affix-pad`, `--cngx-field-label-gap`, `--cngx-field-hint-gap`) are set from `--cngx-space-*` directly on `.cngx-field-box`, the skinned control, or `cngx-form-field` so `[data-density]` scales them. A `:root` value loses to those element-level declarations, and `--cngx-field-affix-gap` is registered `inherits: false`, so it never reaches the box from an ancestor; override on those selectors. A fixed value there turns density off for that token. Under Angular Material, `@use '@cngx/themes/material/field-theme' as form-field; @include form-field.theme($theme);` bridges `--mat-sys-*` onto `--cngx-field-*`.

<details class="cc-details">
<summary>CSS custom properties (34 tokens)</summary>
<div class="cc-details-body">

| Token | Purpose |
|-|-|
| `--cngx-field-fill-bg`, `--cngx-field-fill-bg-hover` | `fill` surface at rest and on hover |
| `--cngx-field-underline-color`, `--cngx-field-underline-focus-color`, `--cngx-field-underline-size` | `fill` bottom underline colours and active thickness (`2px`) |
| `--cngx-field-outline-color` | `outline` border colour |
| `--cngx-field-border-width` | Box border width in every skin (`1px`) |
| `--cngx-field-disabled-color` | Value text colour of an `outline` box whose main control is disabled (`[data-disabled]` or a disabled direct-child `input` / `textarea` / `select`) |
| `--cngx-field-bare-inline-size` | Width of `bare` controls (`100%` default) |
| `--cngx-field-bare-error-text-color` | Value text colour of an invalid `bare` control |
| `--cngx-field-ring-width`, `--cngx-field-ring-color`, `--cngx-field-ring-offset` | Focus ring geometry and colour (`outline`, `bare`, and select triggers) |
| `--cngx-field-padding-block`, `--cngx-field-padding-inline` | Box padding (`--cngx-space-sm`, `--cngx-space-md`) |
| `--cngx-field-affix-gap` | Gap between prefix, control and suffix (`--cngx-space-sm`) |
| `--cngx-field-affix-pad`, `--cngx-field-affix-target` | Inline padding (`--cngx-space-xs`) and minimum hit size (`2rem`, floored at `--cngx-target-min`) of an interactive affix |
| `--cngx-field-affix-icon-size` | `cngx-icon` size in an affix (`1.25em`) |
| `--cngx-field-affix-color` | Decorative affix text and icon colour |
| `--cngx-field-affix-divider` | Optional separator width between affix and control (`0px`) |
| `--cngx-field-placeholder-color` | Native control placeholder colour |
| `--cngx-field-label-font-size`, `--cngx-field-label-weight`, `--cngx-field-label-color` | Label typography |
| `--cngx-field-inner-label-line` | Line height of a label inside a `cngxFieldBox` |
| `--cngx-field-hint-font-size`, `--cngx-field-hint-color` | Hint and error list text size and hint colour |
| `--cngx-field-label-gap`, `--cngx-field-hint-gap` | Vertical gaps inside the field stack (`--cngx-space-xs`) |
| `--cngx-field-error-color` | Error text, error label, invalid `outline` border, `fill` error underline, `bare` error ring; fallback for the required marker and form summary |
| `--cngx-field-required-color` | Required marker on `CngxLabel` and `<cngx-required>` (falls back to `--cngx-field-error-color`) |
| `--cngx-form-errors-font-size`, `--cngx-form-errors-color` | `<cngx-form-errors>` text size and colour (fall back to `--cngx-field-hint-font-size`, `--cngx-field-error-color`) |

</div>
</details>

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/field/)
- Guides: [Forms & Inputs](../../../core-concepts/forms-and-inputs.md) and [Forms Integration](../../../core-concepts/forms-integration.md).
- Stories: `examples/stories/forms/field/`.
