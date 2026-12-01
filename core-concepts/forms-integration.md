<!-- @aiGenerated Claude -->

# Forms Integration

<aside class="cc-tldr">

cngx is Signal-Forms-first. Every control exposes `value = model<T>()`; every form-field reads a `Field<T>`. Reactive Forms still work through a one-shot `adaptFormControl(...)` bridge. `ControlValueAccessor` is allowed only at the consumer boundary - no new cngx atom implements it.

</aside>

This page documents the **DI-token contracts and bridge architecture** behind `@cngx/forms`. For consumer usage, skins, input enhancers, and worked templates, start with [Forms & Inputs](../forms-&-inputs.html).

<aside class="cc-note">

**Two channels that never overlap.** A *field token* carries the ARIA surface (`id`, `aria-invalid`, `aria-required`, focus/blur plumbing). A *binding directive* carries the value (`[formField]` for Signal Forms, `[formControl]` for Reactive Forms). Keeping them separate lets one cngx control serve Signal Forms, Reactive Forms, and standalone `[(value)]` usage unchanged.

</aside>

---

## The three contracts

The integration rests on three small, orthogonal DI tokens. A control declares only the ones it needs:

|Token|Location|Carries|Provided by|
|-|-|-|-|
|`CNGX_FORM_FIELD_CONTROL`|`@cngx/core/tokens`|Control metadata: `id`, `focused`, `empty`, `disabled`, `errorState`. Pure metadata, no value channel.|Every focusable control (`CngxInput`, select composites, etc.).|
|`CNGX_FORM_FIELD_HOST`|`@cngx/core/tokens`|Field-level gating read back from the shell: `showError`, `markAsTouched()`. Injected with `{ optional: true }`.|`<cngx-form-field>`.|
|`CNGX_VALUE_TRANSFORMER`|`@cngx/forms/field`|Value translation (`format(raw: T)`, `parse(display: string): T`) between a typed value and display text.|`CngxInputFormat`, `CngxNumericInput`, `CngxInputMask`.|

When a value transformer sits beside `cngxInput` (`<input cngxInput cngxNumericInput [formField]="amountForm.amount" />`), `cngxInput` supplies `CNGX_FORM_FIELD_CONTROL` while `cngxNumericInput` supplies `CNGX_VALUE_TRANSFORMER`. Neither steps on the other.

---

## Bridges

A bridge lets a control - or a form system - that does not natively speak cngx participate in `<cngx-form-field>`. All four live in `@cngx/forms/field`:

|Bridge|Kind|Carries|Crosses the boundary of|
|-|-|-|-|
|`adaptFormControl(ctrl, name, destroyRef)`|Form-system adapter|Field shape only: wraps an `AbstractControl` into the `Field<T>` interface `[field]` expects (one-shot factory; RF stays the source of truth).|A Reactive-Forms control predating Signal Forms.|
|`cngxBindField`|Host ARIA bridge|ARIA only: projects the form-field's `id`, `aria-*`, and focus/blur plumbing onto a foreign host while its own CVA handles value.|Native `<input>` without `cngxInput`, Material (`<mat-select>`), or third-party CVA widgets.|
|`CngxListboxFieldBridge`, `CngxSliderFieldBridge`, ...|Control bridge|ARIA *and* value: provides `CNGX_FORM_FIELD_CONTROL` and two-way-syncs `Field<T>` with the atom's `value = model<T>()`.|cngx atoms in `@cngx/common/interactive` that stay Forms-agnostic and carry no CVA.|
|`CngxErrorScopeFieldBridge`|Scope bridge|Error-gate visibility: maps an ambient `CngxErrorScope` onto the form-field's reveal contract (auto-wired via `hostDirectives`).|Ambient error scopes from `@cngx/common/interactive`.|

For full setup and template snippets of Signal Forms, `adaptFormControl`, and `cngxBindField`, see [Choosing how the value binds](../forms-&-inputs.html#choosing-how-the-value-binds) and [Bringing your own control](../forms-&-inputs.html#bringing-your-own-control).

---

## `ControlValueAccessor` (consumer boundary only)

CVA is not a cngx authoring pattern. New controls in `@cngx/common/*` or `@cngx/forms/*` expose `value = model<T>()` and provide `CNGX_FORM_FIELD_CONTROL` (or `CNGX_VALUE_TRANSFORMER`). CVA is tolerated only at the consumer boundary on foreign widgets wrapped via `cngxBindField` (plus the internal selector-matched `CngxFormBridge` that lets interactive atoms bind `formControlName` directly).

**Why CVA was dropped:** CVA's imperative `writeValue` -> `registerOnChange` / `registerOnTouched` callbacks sit outside the Signal graph and force every control to duplicate synchronization plumbing (see [Select ARCHITECTURE](https://github.com/cngxjs/cngx/blob/main/projects/forms/select/ARCHITECTURE.md#why-the-select-family-has-no-controlvalueaccessor)). A `model<T>()` signal paired with orthogonal DI tokens covers the entire surface from a single reactive source.

---

## Decision matrix

|Consumer has|Use|Notes|
|-|-|-|
|Signal-native code, fresh feature|Signal Forms + `[field]` (+ `[formField]` on native inputs)|Default path. Level-3 selects sync directly through `<cngx-form-field [field]>`.|
|Reactive Forms control already in place|`adaptFormControl` + `[formControl]` (or `[field]` alone for selects)|One-shot adapter; `AbstractControl` remains the source of truth.|
|Material / third-party CVA control|`cngxBindField` + `[formControl]`|Host's CVA owns the value; `cngxBindField` wires label and ARIA.|
|Standalone usage, no form involved|`[(value)]` or `[(values)]`|Works on every cngx control exposing a model signal.|
