# @cngx/forms/controls

Reactive-Forms helpers for cngx form atoms. Two directives, one purpose: keep
RF-driven and Signal-Forms-driven code paths feeling identical to the
consumer while the atoms in `@cngx/common/interactive` stay completely
Forms-agnostic.

## What ships here

| Symbol | Role |
|-|-|
| `CngxFormBridge` | One CVA bridge for every value-bearing atom. Auto-attaches when `[formControl]` / `[formControlName]` is bound. |
| `CngxTypedControl` | Structural helper that resolves a typed `FormControl<T>` from the parent `FormGroup` by name without `as`-casts. |

Import both from the same entry:

```ts
import { CngxFormBridge, CngxTypedControl } from '@cngx/forms/controls';
```



## CngxFormBridge

A single Reactive-Forms `ControlValueAccessor` that talks to every cngx
form atom through `CNGX_CONTROL_VALUE`. Atoms in
`@cngx/common/interactive` provide that token directly; this bridge is the
only place in cngx that implements `ControlValueAccessor`.

### Why one bridge instead of a CVA per atom

- Atoms stay layer-clean. None of them imports from `@angular/forms`.
- Only one place to harden against `untracked()` discipline, supersede
  semantics, and future Angular Forms internals migrating to signals.
- Adding a new value-bearing atom is a one-line selector entry in this
  directive. No new CVA boilerplate per shape.

### Supported atoms

| Atom | Selector form(s) | Value shape |
|-|-|-|
| `CngxToggle` | `cngx-toggle`, `[cngxToggle]` | `boolean` |
| `CngxCheckbox` | `cngx-checkbox`, `[cngxCheckbox]` | `boolean` |
| `CngxChipInteraction` | `[cngxChipInteraction]` | `boolean` (aliased `[(selected)]`) |
| `CngxRadioGroup` | `cngx-radio-group`, `[cngxRadioGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxButtonToggleGroup` | `cngx-button-toggle-group`, `[cngxButtonToggleGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxChipGroup` | `cngx-chip-group`, `[cngxChipGroup]` | `T \| undefined` (the control receives `null` for `undefined`) |
| `CngxCheckboxGroup` | `cngx-checkbox-group`, `[cngxCheckboxGroup]` | `T[]` |
| `CngxButtonMultiToggleGroup` | `cngx-button-multi-toggle-group`, `[cngxButtonMultiToggleGroup]` | `T[]` |
| `CngxMultiChipGroup` | `cngx-multi-chip-group`, `[cngxMultiChipGroup]` | `T[]` |
| `CngxSlider` / `CngxSliderTrack` | `cngx-slider`, `[cngxSliderTrack]` | `number` |
| `CngxRangeSlider` / `CngxRangeSliderTrack` | `cngx-range-slider`, `[cngxRangeSliderTrack]` | `[number, number]` (`null` on reset renders `[min, max]`) |
| `CngxInputMask` | `input[cngxInputMask]` | `string` (raw, no literals) |
| `CngxNumericInput` | `input[cngxNumericInput]` | `number \| null` |
| `CngxInputFormat` | `input[cngxInputFormat]` | `string` (raw, never the formatted text) |
| `CngxPhoneInput` | `cngx-phone-input` | `string` (dial-code-prefixed digits, `''` while empty) |

`CngxChipInput` is intentionally **not** in this list. Its tokenizer
shape (emits `tokenCreated` events, no `value` model) needs a separate
bridge in `@cngx/forms/field` modelled on `CngxListboxFieldBridge`.

### Usage

```ts
import { Component } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { CngxFormBridge } from '@cngx/forms/controls';
import {
  CngxToggle,
  CngxRadioGroup,
  CngxRadio,
  CngxMultiChipGroup,
  CngxChipInGroup,
} from '@cngx/common/interactive';
import { CngxChip } from '@cngx/common/display';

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
export class SettingsComponent {
  readonly pool = ['ng', 'rx', 'ts', 'cdk'];
  readonly form = new FormGroup({
    notifications: new FormControl(false, { nonNullable: true }),
    payment: new FormControl<string | null>(null, [Validators.required]),
    tags: new FormControl<string[]>([], { nonNullable: true }),
  });
}
```

You bind `[formControl]` or `[formControlName]` on the atom. The bridge
attaches automatically via element selector. There is no extra directive
to remember on the consumer side.

### CVA hooks at a glance

| Hook | Behaviour |
|-|-|
| `writeValue(v)` | Writes `control.value.set(v)` and drops the model's synchronous echo of exactly that value, so the round-trip never reaches `onChange`. A different value written re-entrantly (a `(valueChange)` handler normalising it) still forwards. |
| `registerOnChange(fn)` | Subscribes to the atom's `value` model, so every write through `set` (typing, a click) reaches the control synchronously: a form submitted with Enter right after a keystroke reads it. A parent `[value]` binding next to `[formControl]` updates the atom without emitting, so it never reaches the control: the control stays pristine (CVA contract, `onChange` reports user changes only). |
| `registerOnTouched(fn)` | Stored. Fired from the host's `(focusout)` listener. |
| `setDisabledState(b)` | `untracked(() => control.disabled.set(b))`. |

### Do not bind the value next to `[formControl]`

The form control owns the value. A parent binding on the atom's value
(`[value]` / `[(value)]`, `[selected]` on a chip group or
`cngxChipInteraction`, `[selectedValues]` on the multi groups) next to
`[formControl]` / `formControlName` updates the atom but never the
control: the atom shows one value, `form.value` keeps another. Write the
control instead (`setValue`, `patchValue`, `reset`) and read it from
`valueChanges` or the form. In dev mode the bridge warns
[`CNGX2033`](../../../core-concepts/error-codes/cngx2033.md) once per atom
when a parent binding changes the value.

```html
<!-- WARNING: the click reaches ctrl, a write to mirror never does. -->
<cngx-checkbox [formControl]="ctrl" [(value)]="mirror">Terms</cngx-checkbox>

<!-- Fix: one owner. -->
<cngx-checkbox [formControl]="ctrl">Terms</cngx-checkbox>
```

### What runs untracked

The load-bearing case is the change listener: an atom may write its model
inside a reactive context (an effect), and the model emits synchronously,
so `fn(value)` runs inside that call. Angular's output emit calls every
listener with no active consumer, so a signal `fn` touches never becomes a
dependency of that context. The bridge relies on that guarantee instead of
its own wrap; a spec writes the model from an effect and fails if it stops
holding.

`writeValue`, the touched callback and `setDisabledState` run inside
`untracked()`. Angular Forms calls them imperatively today, so the wrap is
a no-op, but it keeps them safe if Forms moves to a signal-effect-based
update path.

### Initial-fire skip

`registerOnChange(fn)` registers a listener for *future* changes. The
initial value is delivered via `writeValue`, whose echo through the
model is dropped - `fn(initialValue)` is never
called, matching Angular Forms' `DefaultValueAccessor` semantics.

### Selector list does not include `[ngModel]`

Template-driven forms are not in scope. Bind `[formControl]` (or
`[formControlName]` inside a `[formGroup]`) explicitly. The negative
case is documented inline on the directive's selector - `<cngx-toggle
[(ngModel)]>` does **not** activate the bridge.

### exportAs

`exportAs: 'cngxFormBridge'` is available if you need to template-ref
the bridge for testing or instrumentation. Most consumers never touch
it directly.



## CngxTypedControl

Structural helper that exposes a typed `FormControl` from the parent
`FormGroup` by name. Eliminates the need for `as FormControl<T>` casts
in templates.

### Usage

```ts
import { Component } from '@angular/core';
import { FormGroup, FormControl } from '@angular/forms';
import { CngxTypedControl } from '@cngx/forms/controls';
import { CngxFormField } from '@cngx/forms/field';
import { CngxInput } from '@cngx/forms/input';

@Component({
  selector: 'app-form',
  imports: [CngxTypedControl, CngxFormField, CngxInput],
  template: `
    <form [formGroup]="form">
      <cngx-form-field
        [formGroup]="form"
        [cngxTypedControl]="'email'"
        #emailField="cngxTypedControl"
      >
        <label cngxLabel>Email</label>
        <input cngxInput [formControl]="emailField.control()!" />
      </cngx-form-field>
    </form>
  `,
})
export class FormComponent {
  readonly form = new FormGroup({
    email: new FormControl(''),
    password: new FormControl(''),
  });
}
```

### Error handling

Throws at construction if the named control is not found:

```
[cngxTypedControl] No control found with name "invalidName" in the parent FormGroup.
```

Catches typos at first render rather than later as undefined-access
runtime errors.

### exportAs

`exportAs: 'cngxTypedControl'`.



## How the two directives relate

Different concerns, no overlap.

`CngxFormBridge` is the **value-flow** bridge between Reactive Forms
and a cngx atom. It owns the CVA contract and the `untracked()`
discipline.

`CngxTypedControl` is a **template-typing** helper. It does not flow
values. It only re-types `form.get(name)` so consumers can write
`emailField.control()!` instead of `(form.get('email') as
FormControl<string>)`.

You can use both on the same form. They are independent.



## Layer note

Both directives live in `@cngx/forms` (Level 3). They consume:

- `CNGX_CONTROL_VALUE` from `@cngx/common/interactive` (Level 2) - the
  value-shape contract atoms expose.
- `CNGX_FORM_FIELD_CONTROL` and `CNGX_FORM_FIELD_HOST` from
  `@cngx/core/tokens` (Level 1) - the atom-side and host-side
  form-field contracts hoisted there in Phase 7 commit 2a so atoms in
  `@cngx/common/interactive` can provide / inject them without
  crossing the Sheriff layer boundary.

If you are adding a new value-bearing atom in `@cngx/common/interactive`,
make it provide both `CNGX_CONTROL_VALUE` and `CNGX_FORM_FIELD_CONTROL`,
add its selector to `CngxFormBridge`, and the rest of the integration
falls out for free.



## See also

- `@cngx/forms/field` README - `CngxFormField`, `CngxBindField`,
  `CngxListboxFieldBridge`, `adaptFormControl`, error scope, error
  strategy.
- `@cngx/common/interactive` - the nine value-bearing atoms the bridge
  attaches to.
- Tests: `projects/forms/controls/*.spec.ts` (bridge unit + integration).
- Demo: `examples/stories/forms/form-primitives-demo/` - runs both
  Signal Forms and Reactive Forms paths side by side.
