<!-- @aiGenerated Claude -->

# Forms & Inputs

<aside class="cc-tldr">

`<cngx-form-field>` owns ARIA, labels, hints, and error projection. Controls (`cngxInput`, selects, toggles) own the interactive element and `model<T>()`. Binding directives (`[formField]`, `[formControl]`, `[(value)]`) own data flow.

</aside>

`@cngx/forms` splits presentation/ARIA, control behaviour, and form-system binding into three non-overlapping layers. For the underlying DI-token contracts and bridge architecture, see [Forms Integration](forms-&-inputs/forms-integration.html).

|Layer|Owner|Responsibilities|
|-|-|-|
|Presentation + ARIA|`<cngx-form-field>` and slots|Label association, hints, error projection, `id`, `aria-invalid`, `aria-required`, `aria-describedby`, focus/blur state.|
|Control|`cngxInput`, selects, checkboxes, custom organisms|Interactive DOM element and value `model<T>()`.|
|Value binding|`[formField]`, `[formControl]`, or `[(value)]`|Synchronizing control state with Signal Forms, Reactive Forms, or a standalone signal.|

## Field anatomy

Drop only the slots a field needs inside `<cngx-form-field>`; the shell coordinates IDs and `aria-describedby` targets automatically:

```html
<cngx-form-field [field]="form.email">
  <label cngxLabel>Email <cngx-required /></label>
  <input cngxInput [formField]="form.email" autocomplete="email" />
  <span cngxHint>We never share it.</span>
  <cngx-field-errors />
</cngx-form-field>
```

|Slot|Selector|Purpose|
|-|-|-|
|Shell|`<cngx-form-field>`|Host wrapper; `[field]` supplies validity, touched, and required state.|
|Label|`[cngxLabel]`|Associated `<label>` element.|
|Required marker|`<cngx-required />`|Required indicator derived from field validators.|
|Control|`cngxInput` (or composite)|Focusable form control providing `CNGX_FORM_FIELD_CONTROL`.|
|Hint|`[cngxHint]`|Persistent helper description.|
|Error list|`<cngx-field-errors />`|Renders active validator messages resolved from config.|
|Single error|`[cngxError]`|Manual error slot for custom single-message layout.|

### Skins

`<cngx-form-field>` draws no outer chrome; visual framing belongs to the control across three box-model-identical skins:

- `outline` (default) - hairline border.
- `fill` - tinted background (`--cngx-field-fill-bg`, `--cngx-field-fill-bg-hover`) with a bottom underline (`--cngx-field-underline-color`, `--cngx-field-underline-focus-color`) expanding to `2px` on focus.
- `bare` - borderless at rest with an inset focus ring, built for table cells and toolbars that already draw an outer frame.

Set `[skin]` on `<cngx-form-field>`, override per control with `[cngxFieldSkin]`, or set the app-wide default via `provideFormField(withFieldSkin('fill'))`. When using prefix/suffix affixes, wrap the control and affixes in `cngxFieldBox` (composites like `CngxPhoneInput` already own their box and sit directly inside `<cngx-form-field>`). cngx does not ship floating labels; place `[cngxLabel]` statically above the control or on its own line inside `cngxFieldBox`. For a `bare` filter input inside a table header without `<cngx-form-field>`, point `aria-labelledby` at the column header (`aria-label` only when no visible header exists).

## Choosing how the value binds

|Context|Binding|Template wiring|
|-|-|-|
|Signal Forms (default)|`Field<T>`|`[field]` on `<cngx-form-field>`, `[formField]` on native inputs.|
|Reactive Forms|`adaptFormControl(...)`|`[field]="adapted()"` on `<cngx-form-field>`, `[formControl]` on native inputs.|
|Standalone control|Two-way `model`|`[(value)]` or `[(values)]` directly on the control.|

### Signal Forms

```typescript
readonly model = signal({ email: '' });
readonly form = form(this.model, schema(root => {
  required(root.email, { message: 'Required.' });
  email(root.email, { message: 'Invalid email.' });
}));
```

```html
<cngx-form-field [field]="form.email">
  <label cngxLabel>Email</label>
  <input cngxInput [formField]="form.email" />
  <cngx-field-errors />
</cngx-form-field>
```

`[field]` feeds validation and required state to the shell; `[formField]` binds the native input value.

### Reactive Forms

`adaptFormControl` projects an `AbstractControl` onto the `Field<T>` contract without replacing `FormControl` as the source of truth:

```typescript
readonly emailControl = new FormControl('', [Validators.required, Validators.email]);
readonly emailField = signal(adaptFormControl(this.emailControl, 'email', inject(DestroyRef)));
```

```html
<cngx-form-field [field]="emailField()">
  <label cngxLabel>Email</label>
  <input cngxInput [formControl]="emailControl" />
  <cngx-field-errors />
</cngx-form-field>
```

Use `cngxTypedControl` to read typed child controls out of a `FormGroup` without unsafe casts.

### Standalone `model` binding

```html
<cngx-multi-select [(values)]="selectedTags" [options]="allTags" />
```

## Input directives & controls

`cngxInput` registers a native `<input>`, `<textarea>`, or `<select>` with `<cngx-form-field>`. Single-purpose enhancer directives stack on the same element:

|Artifact|Selector|Behaviour|
|-|-|-|
|Base control|`cngxInput`|Registers `CNGX_FORM_FIELD_CONTROL` and syncs ARIA attributes.|
|Password toggle|`cngxPasswordToggle`|Show/hide visibility toggle for password inputs.|
|Character count|`<cngx-char-count />`|Live `n / max` length readout.|
|Mask|`cngxInputMask`|Pattern mask (`phone`, `iban`, `date`, `zip`, custom) with placeholder guides.|
|Format / parse|`cngxInputFormat`|Bidirectional `CNGX_VALUE_TRANSFORMER` between model value and display text.|
|Numeric|`cngxNumericInput`|Locale-aware numeric parsing and formatting.|
|Autosize|`cngxAutosize`|Content-driven `<textarea>` height.|
|Clear|`cngxInputClear`|Clears target input and restores focus.|
|Copy|`cngxCopyValue`|Copies current control value to clipboard.|
|OTP|`cngxOtpInput` / `cngxOtpSlot`|Multi-slot one-time passcode entry.|
|File drop|`cngxFileDrop`|Drag-and-drop file selection zone.|

```html
<span cngxFieldBox>
  <input #phone cngxInput cngxInputMask="phone" [formField]="form.phone" />
  <button type="button" cngxSuffix cngxSuffixInteractive [cngxInputClear]="phone">Clear</button>
</span>
```

Configure global defaults via `provideInputConfig(withPhonePatterns(...), withNumericDefaults(...))`.

### Lazy vs. eager mask presets

`cngxInputMask` bundles `phone` patterns directly in `@cngx/forms/input` for first-frame rendering. `date`, `iban`, and `zip` region tables (ISO 3166-1 / BCP 47) are code-split and fetched on demand; until a table arrives, a generic fallback mask shows briefly. Offline PWAs can preload them at bootstrap:

```typescript
bootstrapApplication(App, {
  providers: [provideEagerMaskPresets()],          // all tables
  // or provideEagerMaskPresets('date', 'iban')    // only these
});
```

### Composed input organisms

- `<cngx-rating>` - Roving-tabindex numeric rating control (`[(value)]`) with a replaceable `*cngxRatingItem` icon slot.
- `<cngx-phone-input>` - Country selector paired with a region-aware `cngxInputMask` (`[countries]`, `provideInputConfig(withPhoneDefaultRegion('AT'))`).

```html
<cngx-form-field [field]="form.score">
  <label cngxLabel>Rate us</label>
  <cngx-rating [max]="5" />
</cngx-form-field>

<cngx-form-field [field]="form.phone">
  <label cngxLabel>Phone</label>
  <cngx-phone-input />
</cngx-form-field>
```

## Selects, interactive atoms, and foreign controls

### Select family (`@cngx/forms/select`)

Nine dedicated controls replace flag-driven dropdowns (see [Choosing a Trigger](forms-&-inputs/choosing-a-trigger.html) when deciding between a select and a menu or toggle):

|Control|Intent|
|-|-|
|`CngxSelect`|Single value selection.|
|`CngxMultiSelect`|Multi-value selection with chip strip.|
|`CngxCombobox`|Filterable tag/multi-value combobox.|
|`CngxTypeahead`|Async single-value autocomplete.|
|`CngxTreeSelect`|Hierarchical tree selection.|
|`CngxReorderableMultiSelect`|Ordered multi-value selection.|
|`CngxActionSelect` / `CngxActionMultiSelect`|Selection paired with an async commit action.|
|`CngxSelectShell`|Custom composition from `<cngx-option>` and `<cngx-optgroup>`.|

Selects bind to forms through `<cngx-form-field [field]="...">` (Signal Forms or `adaptFormControl`). Never place `[formControl]` directly on a cngx select; outside a form, bind `[(value)]` or `[(values)]`.

### Interactive atoms (`@cngx/common/interactive`)

`CngxCheckbox`, `CngxRadioGroup`, `CngxToggle`, `CngxChipGroup`, `CngxMultiChipGroup`, and `CngxChipInteraction` (attribute form) stay CVA-free internally. Under Reactive Forms, an automatic selector-matched `CngxFormBridge` attaches when `formControlName` or `[formControl]` is present:

```html
<form [formGroup]="form">
  <cngx-toggle formControlName="notifications" />
  <cngx-checkbox-group formControlName="topics">...</cngx-checkbox-group>
</form>
```

### Bringing your own control

Wrap Angular Material or third-party `ControlValueAccessor` controls with `cngxBindField` so `<cngx-form-field>` projects `id` and `aria-*` onto the host while `[formControl]` drives the value:

```html
<cngx-form-field [field]="colorField()">
  <label cngxLabel>Color</label>
  <mat-select cngxBindField [formControl]="colorControl">
    <mat-option value="red">Red</mat-option>
  </mat-select>
  <cngx-field-errors />
</cngx-form-field>
```

## Validation & error surfaces

- `<cngx-field-errors />` - Renders active validator messages configured via `provideFormField(withErrorMessages({ required: () => 'This field is required.' }))`.
- `withConstraintHints(...)` - Derives pre-input hints directly from active validators (`minLength`, `pattern`).
- `<cngx-required />` - Projects required indicator from validator metadata.
- `<cngx-form-errors />` - Form-level accessible error summary linking every invalid control.
- `focusFirstError(...)` - Moves focus to the first invalid control on submit.

## Related guides

- [Forms Integration](forms-&-inputs/forms-integration.html) - DI-token contracts and bridge architecture.
- [Choosing a Trigger](forms-&-inputs/choosing-a-trigger.html) - Select vs. menu button, split button, disclosure, and toggle group.
- [The Three Pillars](the-three-pillars.html) - Derivation, ARIA projection, and composition rules.
