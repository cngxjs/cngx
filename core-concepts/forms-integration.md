<!-- @aiGenerated Claude -->

# Forms Integration

<aside class="cc-tldr">

cngx is Signal-Forms-first. Controls expose `value = model<T>()`; `<cngx-form-field>` reads `Field<T>`. Reactive Forms bridge via `adaptFormControl(...)`. `ControlValueAccessor` exists only at the foreign-widget boundary.

</aside>

This reference covers the DI tokens and bridges behind `@cngx/forms`. For usage patterns, skins, and input enhancers, see [Forms & Inputs](../forms-&-inputs.html).

<aside class="cc-note">

**Note.** Field tokens carry ARIA metadata (`id`, `aria-invalid`, `aria-required`, focus/blur state); binding directives (`[formField]`, `[formControl]`) carry the value. Separating the two lets one control work across Signal Forms, Reactive Forms, and standalone `[(value)]`.

</aside>

## DI contracts

Controls provide only the tokens they participate in:

|Token|Entry|Payload|Provided by|
|-|-|-|-|
|`CNGX_FORM_FIELD_CONTROL`|`@cngx/core/tokens`|`id`, `focused`, `empty`, `disabled`, `errorState`, optional `focus()`. No value channel.|`CngxInput`, select composites, interactive field bridges.|
|`CNGX_FORM_FIELD_HOST`|`@cngx/core/tokens`|`showError` and `markAsTouched()`, injected `{ optional: true }`.|`<cngx-form-field>`.|
|`CNGX_VALUE_TRANSFORMER`|`@cngx/forms/field`|`format(raw: T)` and `parse(display: string): T` between model and DOM text.|`CngxInputFormat`, `CngxNumericInput`, `CngxInputMask`.|

Co-hosting `cngxInput` (`CNGX_FORM_FIELD_CONTROL`) and `cngxNumericInput` (`CNGX_VALUE_TRANSFORMER`) on `<input cngxInput cngxNumericInput [formField]="amountForm.amount" />` keeps metadata and value formatting orthogonal.

## Bridges

The four bridge kinds below live in `@cngx/forms/field`; the CVA adapter `CngxFormBridge` lives in `@cngx/forms/controls`.

|Bridge|Kind|Responsibility|Target|
|-|-|-|-|
|`adaptFormControl(ctrl, name, destroyRef)`|Form-system adapter|Wraps an `AbstractControl` into `Field<T>` for `[field]` (`AbstractControl` stays authoritative).|Existing Reactive Forms controls.|
|`cngxBindField`|Host ARIA bridge|Projects `id`, `aria-*`, and focus/blur onto a foreign CVA host.|Native `<input>` without `cngxInput`, `<mat-select>`, third-party CVA widgets.|
|`CngxListboxFieldBridge`, `CngxSliderFieldBridge`, ...|Control bridge|Provides `CNGX_FORM_FIELD_CONTROL` and syncs `Field<T>` with `value = model<T>()`.|Forms-agnostic interactive atoms in `@cngx/common/interactive`.|
|`CngxErrorScopeFieldBridge`|Scope bridge|Maps an ambient `CngxErrorScope` onto the field's error-reveal gate via `hostDirectives`.|Form-level error scopes (`@cngx/common/interactive`).|

See [Choosing how the value binds](../forms-&-inputs.html#choosing-how-the-value-binds) and [Bringing your own control](../forms-&-inputs.html#bringing-your-own-control) for worked examples.

## `ControlValueAccessor` boundary

No new control in `@cngx/common/*` or `@cngx/forms/*` implements `ControlValueAccessor`. Imperative `writeValue` / `registerOnChange` / `registerOnTouched` callbacks sit outside the Signal graph and duplicate sync boilerplate across controls. cngx confines CVA to two boundary adapters: `[cngxBindField]` for foreign widgets inside `<cngx-form-field>`, and the selector-matched `CngxFormBridge` that binds `formControlName` onto interactive atoms. Background: [ARCHITECTURE - Why the select family has no ControlValueAccessor](https://github.com/cngxjs/cngx/blob/main/projects/forms/select/ARCHITECTURE.md#why-the-select-family-has-no-controlvalueaccessor).

## Decision matrix

|Scenario|Wiring|Notes|
|-|-|-|
|Greenfield Signal Forms|`[field]` on shell (`+ [formField]` on native inputs)|Default path. Select components (`cngx-select` and its siblings) sync directly through `<cngx-form-field [field]>`.|
|Existing Reactive Forms|`adaptFormControl` + `[formControl]` (or `[field]` alone on selects)|One-shot factory; `AbstractControl` remains the source of truth.|
|Material / third-party CVA widget|`cngxBindField` + `[formControl]`|Foreign CVA owns value; `cngxBindField` wires label and ARIA.|
|Standalone control (no form)|`[(value)]` or `[(values)]`|Direct two-way `model<T>()` binding.|
