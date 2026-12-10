# Checkbox

Behavioural atom that owns the click target, keyboard, and ARIA wiring for a single boolean choice with WAI-ARIA tristate semantics. The visual glyph is delegated to `CngxCheckboxIndicator` from `@cngx/common/display` per Pillar 3 (Komposition statt Konfiguration); this atom never re-draws what the indicator already paints. Drop it inside a `CngxCheckboxGroup` for multi-value selection, or hand it a Signal Forms `Field<boolean>` via `<cngx-form-field [field]="f.x">` for validation.

## Import

```ts
import { CngxCheckbox } from '@cngx/common/interactive';
```

## Quick start

Standalone, two-way bound:

```html
<cngx-checkbox [(value)]="acceptTerms">I accept the terms</cngx-checkbox>
```

Inside a `CngxCheckboxGroup` (projected leaves; the group owns membership):

```html
<cngx-checkbox-group label="Notifications" [allValues]="options" [(selectedValues)]="picked">
  @for (opt of options; track opt) {
    <cngx-checkbox [value]="picked().includes(opt)" (valueChange)="toggle(opt, $event)">
      {{ opt }}
    </cngx-checkbox>
  }
</cngx-checkbox-group>
```

With a Signal Forms field, no value binding (see [Binding an atom](../../../forms/field/README.md#binding-an-atom)):

```html
<cngx-form-field [field]="form.acceptTerms">
  <cngx-checkbox>I accept the terms</cngx-checkbox>
</cngx-form-field>
```

Tristate select-all driver (one click advances `mixed` to `true`, never back to `mixed`):

```html
<cngx-checkbox
  [value]="allChecked()"
  [indeterminate]="someChecked() && !allChecked()"
  (valueChange)="toggleAll($event)"
>Select all</cngx-checkbox>
```

## API

Selector: `cngx-checkbox, [cngxCheckbox]`.

| Input | Type | Default | Notes |
|-|-|-|-|
| `value` | `boolean` | `false` | `model()`, two-way bindable. Reflected as `aria-checked`. |
| `indeterminate` | `boolean` | `false` | `model()`. While true, `aria-checked="mixed"` and the dash glyph; activating sets `value` to `true` and clears it. |
| `disabled` | `boolean` | `false` | `model()`. ORed with the field's and the surrounding group's disabled state. Forwarded to `CngxRovingItem`, so arrow keys skip the checkbox. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; ORed with the field-host / aggregator error state for `aria-invalid`. |
| `errorMessageId` | `string \| null` | `null` | Emitted as `aria-errormessage` only while `aria-invalid` is set; falls back to the field's error id. |
| `disabledReason` | `string` | `''` | SR-only text, referenced by `aria-describedby` only while disabled and non-empty. |
| `checkGlyph` | `TemplateRef<void> \| null` | `null` | Replaces the indicator's check mark. |
| `dashGlyph` | `TemplateRef<void> \| null` | `null` | Replaces the indicator's dash while `indeterminate`. |

## Accessibility

Host carries `role="checkbox"` and `tabindex="0"`. Disabled renders as `aria-disabled` and an activation guard that swallows the click: with a `disabledReason` the checkbox stays a tab stop so the reason is reachable by keyboard, without one it drops to `tabindex="-1"` and leaves the tab order. `aria-checked` is a `computed()`: `indeterminate ? 'mixed' : value ? 'true' : 'false'`. Click, Space, and Enter all advance state. On a non-button host Space and Enter cancel the key's default, also while disabled, so the page does not scroll or submit; holding the key does not advance again, and a key from a focused element inside the label is left to that element. On a `<button cngxCheckbox>` host the native click is the only activation. Give a button host `type="button"`: inside a `<form>` an untyped button submits on that click. A `<button>` host also keeps the browser's button padding, border and background, which the checkbox does not reset; prefer a `<div>` or `<span>` host, or reset them in your own styles.

`aria-disabled`, `aria-invalid`, `aria-errormessage`, and `aria-describedby` are reactive attributes that toggle on/off as their predicates resolve. The `disabledReason` span is always in the DOM and flips `aria-hidden` based on whether a reason is present, so the description-id never dangles.

Labels are projected via `<ng-content>` and sit inside `.cngx-checkbox__label`. There is no native `<input>` underneath, so consumers do not need a `<label for="...">` wrapper. If you place the checkbox next to external text, point that text at the host with `aria-labelledby` instead.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/checkbox/) for the full signal surface.
- Stories: `examples/stories/common/interactive/checkbox/`.
- `CngxCheckboxGroup` for multi-value selection, `allValues` / `toggleAll`, and the select-all master pattern.
- `CngxCheckboxIndicator` (`@cngx/common/display`) for the visual atom this component composes.
