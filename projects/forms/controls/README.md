# @cngx/forms/controls

Reactive Forms helpers for cngx interactive atoms and value inputs. Keeps `@cngx/common/interactive` free of `@angular/forms` imports while making `[formControl]` and `formControlName` work on them.

## Import

```typescript
import { CngxFormBridge, CngxTypedControl } from '@cngx/forms/controls';
```

| Export | Role |
|-|-|
| `CngxFormBridge` | Single `ControlValueAccessor` bridge (`exportAs: 'cngxFormBridge'`) that attaches automatically whenever `[formControl]` or `formControlName` is bound on a supported cngx host. |
| `CngxTypedControl` | Helper directive (`exportAs: 'cngxTypedControl'`) resolving a typed `AbstractControl<T>` from the enclosing `[formGroup]` by name. |

## `CngxFormBridge`

`CngxFormBridge` is the only directive in cngx that implements `ControlValueAccessor` for cngx controls, talking to every value-bearing atom through `CNGX_CONTROL_VALUE`.

### Supported host shapes (15)

| Host | Selector(s) | Control value shape |
|-|-|-|
| `CngxToggle` | `cngx-toggle`, `[cngxToggle]` | `boolean` |
| `CngxCheckbox` | `cngx-checkbox`, `[cngxCheckbox]` | `boolean` |
| `CngxChipInteraction` | `[cngxChipInteraction]` | `boolean` (`[(selected)]`) |
| `CngxRadioGroup` | `cngx-radio-group`, `[cngxRadioGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxButtonToggleGroup` | `cngx-button-toggle-group`, `[cngxButtonToggleGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxChipGroup` | `cngx-chip-group`, `[cngxChipGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxCheckboxGroup` | `cngx-checkbox-group`, `[cngxCheckboxGroup]` | `T[]` |
| `CngxButtonMultiToggleGroup` | `cngx-button-multi-toggle-group`, `[cngxButtonMultiToggleGroup]` | `T[]` |
| `CngxMultiChipGroup` | `cngx-multi-chip-group`, `[cngxMultiChipGroup]` | `T[]` |
| `CngxSlider` / `CngxSliderTrack` | `cngx-slider`, `[cngxSliderTrack]` | `number` |
| `CngxRangeSlider` / `CngxRangeSliderTrack` | `cngx-range-slider`, `[cngxRangeSliderTrack]` | `[number, number]` (`null` resets to `[min, max]`) |
| `CngxInputMask` | `input[cngxInputMask]` | `string` (raw value without literals) |
| `CngxNumericInput` | `input[cngxNumericInput]` | `number \| null` |
| `CngxInputFormat` | `input[cngxInputFormat]` | `string` (raw value, never formatted text) |
| `CngxPhoneInput` | `cngx-phone-input` | `string` (dial-code-prefixed digits, `''` when empty) |

`CngxChipInput` is excluded intentionally because it emits discrete `tokenCreated` events rather than owning a scalar/array `value` model. Template-driven `[(ngModel)]` is out of scope.

Signal Forms (`<cngx-form-field [field]>` / `[formField]`) and the select composites bypass the bridge: atoms and selects connect through `CNGX_FORM_FIELD_CONTROL`, value directives bind `[formField]` to their `value` model.

### Usage

```typescript
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CngxChip } from '@cngx/common/display';
import {
  CngxChipInGroup,
  CngxMultiChipGroup,
  CngxRadio,
  CngxRadioGroup,
  CngxToggle,
} from '@cngx/common/interactive';
import { CngxFormBridge } from '@cngx/forms/controls';

@Component({
  selector: 'app-settings',
  imports: [
    ReactiveFormsModule,
    CngxFormBridge,
    CngxToggle,
    CngxRadioGroup,
    CngxRadio,
    CngxMultiChipGroup,
    CngxChipInGroup,
    CngxChip,
  ],
  template: `
    <form [formGroup]="form">
      <cngx-toggle formControlName="notifications">Notifications</cngx-toggle>

      <cngx-radio-group formControlName="payment" name="payment">
        <cngx-radio value="card">Card</cngx-radio>
        <cngx-radio value="cash">Cash</cngx-radio>
      </cngx-radio-group>

      <cngx-multi-chip-group formControlName="tags">
        @for (t of pool; track t) {
          <cngx-chip cngxChipInGroup [value]="t">{{ t }}</cngx-chip>
        }
      </cngx-multi-chip-group>
    </form>
  `,
})
export class Settings {
  protected readonly pool = ['ng', 'rx', 'ts', 'cdk'];
  protected readonly form = new FormGroup({
    notifications: new FormControl(false, { nonNullable: true }),
    payment: new FormControl<string | null>(null, [Validators.required]),
    tags: new FormControl<string[]>([], { nonNullable: true }),
  });
}
```

### Behavioural contract

- **Single value owner:** Do not bind `[value]` / `[(value)]` / `[selected]` / `[selectedValues]` alongside `[formControl]` or `formControlName`. Parent bindings update the atom without notifying the `FormControl` (dev mode warns [`CNGX2033`](../../../core-concepts/error-codes/cngx2033.md)); drive mutations via `setValue` / `patchValue` / `reset` on the control.
- **Echo-free programmatic writes:** `writeValue(v)` drops the synchronous echo from `control.value.set(v)`, so `writeValue` (the initial one included) never calls the registered `onChange` and the `FormControl` stays pristine. User edits forward synchronously on keystroke or click.
- **Null on array atoms:** `writeValue(null | undefined)` on an array-valued atom (checkbox group, multi toggle group, multi chip group) sets the atom to `[]`; the `FormControl` keeps `null`.
- **Disabled:** `setDisabledState` forwards into the atom's `disabled` signal.
- **Untracked:** `writeValue`, `setDisabledState` and the touched callback run inside `untracked()`, so a calling effect never tracks the atom's signals.
- **Host-level blur:** Fires `onTouched` when `(focusout)` leaves the atom host as a whole (moving between radios or chips inside a group does not mark it touched prematurely).

## `CngxTypedControl`

Looks up a control by name on the enclosing `FormGroupDirective` (`[formGroup]`), exposes `control()` (`Signal<AbstractControl<T> | null>`), and throws [`CNGX2007`](../../../core-concepts/error-codes/cngx2007.md) if the control name does not exist:

- **Outside a form group:** without `[formGroup]` Angular throws `NullInjectorError` (the `FormGroupDirective` injection is not optional), not [`CNGX2007`](../../../core-concepts/error-codes/cngx2007.md).
- **Nested groups:** The lookup runs on the root `[formGroup]`, so a control inside `formGroupName` needs the dotted path (`address.street`).
- **Late controls:** The control must exist before the directive's first change-detection pass; a control added later with `addControl()` is not reflected in `control()`.
- **Template typing:** a `#ref="cngxTypedControl"` template ref does not narrow `T`; inject `CngxTypedControl<T>` in TypeScript for a typed control.

```html
<form [formGroup]="form">
  <input formControlName="email" cngxTypedControl="email" #email="cngxTypedControl" />
  @if (email.control()?.hasError('required')) {
    <span>Email is required</span>
  }
</form>
```

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/controls/)
- [`@cngx/forms/field`](../field/README.md) for `CngxFormField`, `adaptFormControl`, and `cngxBindField`.
- Stories: `examples/stories/forms/controls/`.
