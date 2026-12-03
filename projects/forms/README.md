# @cngx/forms

Signal Forms-first form infrastructure for Angular: deterministic ARIA field coordination, skinned field boxes (`outline` / `fill` / `bare`), masked and numeric inputs, nine select composites, a recursive filter builder, and Reactive Forms boundary adapters.

## Entry points

The primary `@cngx/forms` entry exports only `VERSION`; import from the secondary entry that owns the surface you need:

| Entry point | What it ships |
|-|-|
| [`@cngx/forms/field`](./field/README.md) | `<cngx-form-field>`, `[cngxLabel]`, `[cngxFieldBox]`, `[skin]` (`outline` / `fill` / `bare`), affixes, `<cngx-field-errors>`, `focusFirstError`, `adaptFormControl`, and field bridges. |
| [`@cngx/forms/input`](./input/README.md) | `CngxInput`, masks, locale numbers (`withCurrency`), format/trim/filter/paste directives, password/OTP/sensitive-value security, `CngxPhoneInput`, `CngxRating`, `CngxCharCount`, `CngxAutosize`, and `CngxFileDrop`. |
| [`@cngx/forms/select`](./select/README.md) | Nine dropdown composites (`CngxSelect`, `CngxMultiSelect`, `CngxCombobox`, `CngxTypeahead`, `CngxTreeSelect`, `CngxReorderableMultiSelect`, `CngxActionSelect`, `CngxActionMultiSelect`, `CngxSelectShell`) and `provideCngxSelect`. |
| [`@cngx/forms/filter-builder`](./filter-builder/README.md) | `<cngx-filter-builder>` recursive `and` / `or` / `xor` query tree, `<cngx-filter-row>`, `toFilterPredicate`, and `CNGX_FILTER_EDITORS`. |
| [`@cngx/forms/controls`](./controls/README.md) | `CngxFormBridge` (single `ControlValueAccessor` selector bridge for 15 interactive atoms and value inputs) and `CngxTypedControl`. |
| [`@cngx/forms/validators`](./validators/README.md) | Signal Forms `time` schema rule and Reactive Forms `timeRange`, `patternMatch`, and `requiredTrue` validators. |

## Quick start

Peer dependencies: `@angular/core`, `@angular/common` and `@angular/forms` `>=21.1.0 <23.0.0`.

### Signal Forms (primary path)

```typescript
import { Component, signal } from '@angular/core';
import { email, form, FormField, required, schema } from '@angular/forms/signals';
import { CngxFieldErrors, CngxFormField, CngxHint, CngxLabel } from '@cngx/forms/field';
import { CngxInput } from '@cngx/forms/input';

@Component({
  selector: 'app-contact-field',
  imports: [FormField, CngxFormField, CngxLabel, CngxInput, CngxHint, CngxFieldErrors],
  template: `
    <cngx-form-field [field]="contactForm.email">
      <label cngxLabel>Email</label>
      <input cngxInput [formField]="contactForm.email" placeholder="ada@example.com" />
      <span cngxHint>Work address</span>
      <cngx-field-errors />
    </cngx-form-field>
  `,
})
export class ContactField {
  protected readonly model = signal({ email: '' });
  protected readonly contactForm = form(
    this.model,
    schema((root) => {
      required(root.email);
      email(root.email);
    }),
  );
}
```

### Reactive Forms boundary

No cngx control authors its own `ControlValueAccessor`. Existing Reactive Forms screens connect through two adapters:

- **Field coordination:** Wrap an `AbstractControl` with `adaptFormControl(ctrl, 'email', inject(DestroyRef))` from `@cngx/forms/field` and pass it to `<cngx-form-field [field]="...">`.
- **Atom & value-input binding:** Import `CngxFormBridge` from `@cngx/forms/controls` so `[formControl]` and `formControlName` attach automatically on checkboxes, radios, toggles, sliders, masks, numeric inputs, and `cngx-phone-input`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/)
- Guides: [Forms & Inputs](../../core-concepts/forms-and-inputs.md) and [Forms Integration](../../core-concepts/forms-integration.md).
- Optional Material M3 token bridges: `@cngx/themes/material/field-theme`, `select-theme`, and `filter-builder-theme` (see [Theming & Preferences](../../core-concepts/theming.md)).
