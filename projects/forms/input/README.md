# @cngx/forms/input

Composable input directives and controls for native `<input>` / `<textarea>` elements, masked and locale-formatted values, password/OTP security, phone numbers, star ratings, and drag-and-drop files.

## Import

```typescript
import {
  CngxAutosize,
  CngxCapsLock,
  CngxCharCount,
  CngxCopyValue,
  CngxFileDrop,
  CngxInput,
  CngxInputClear,
  CngxInputFilter,
  CngxInputFormat,
  CngxInputMask,
  CngxNumericInput,
  CngxOtpInput,
  CngxOtpSlot,
  CngxPasswordStrength,
  CngxPasswordToggle,
  CngxPasteTransform,
  CngxPhoneInput,
  CngxRating,
  CngxRatingItem,
  CngxSensitiveValue,
  CngxTrim,
  provideInputConfig,
  withCurrency,
} from '@cngx/forms/input';
```

## Surface overview

| Artifact | Selector | Role |
|-|-|-|
| `CngxInput` | `input[cngxInput]`, `textarea[cngxInput]`, `select[cngxInput]` | Projects `<cngx-form-field>` ARIA/IDs, tracks focus/empty state, hosts `CngxFieldSkinHost`, and infers `autocomplete` / `spellcheck`. |
| `CngxInputMask` | `input[cngxInputMask]` | Pattern and locale-preset masks (listed under Mask patterns and presets); form holds raw unmasked text. |
| `CngxNumericInput` | `input[cngxNumericInput]` | `Intl.NumberFormat` `spinbutton` (`number \| null` model on every keystroke, clamped/rounded/formatted on blur; pair with `withCurrency`). |
| `CngxInputFormat` | `input[cngxInputFormat]` | Formats on blur (`[cngxInputFormat]="format"`) and shows the raw value on focus; `[parse]` runs only on focus, when display text the directive did not write is in the DOM. The form holds the raw value; `displayValue()` is the formatted signal. |
| `CngxInputFilter` | `input[cngxInputFilter]`, `textarea[cngxInputFilter]` | Restricts `beforeinput` characters to `'digits' \| 'alpha' \| 'alphanumeric' \| RegExp`. |
| `CngxTrim` | `input[cngxTrim]`, `textarea[cngxTrim]` | Unicode-NFC normalises and trims on blur (`cngxTrimCollapse` collapses internal whitespace runs). |
| `CngxPasteTransform` | `input[cngxPasteTransform]`, `textarea[cngxPasteTransform]` | Sanitises pasted clipboard text before insertion (do not stack with `CngxInputMask`). |
| `CngxPhoneInput` | `cngx-phone-input` | Country dial-code picker + region phone mask (`''` while empty, dial-code-prefixed digits once entered). |
| `CngxRating` / `CngxRatingItem` | `cngx-rating` / `ng-template[cngxRatingItem]` | Accessible `role="radiogroup"` star rating (`[max]`, `[allowHalf]`) with custom item slot. |
| `CngxOtpInput` / `CngxOtpSlot` | `[cngxOtpInput]` / `input[cngxOtpSlot]` | Multi-slot PIN / OTP container with auto-advance, arrow navigation, and paste distribution. |
| `CngxPasswordToggle` | `input[cngxPasswordToggle]` | Switches `type="password"` / `"text"` (`visible()`, `toggle()`) and sets `spellcheck="false"`. |
| `CngxPasswordStrength` | `input[cngxPasswordStrength]` | Computes live `score()` (`0..4`) and debounced polite AT announcements via `CNGX_PASSWORD_STRENGTH_FACTORY`. |
| `CngxCapsLock` | `input[cngxCapsLock]` | Tracks `CapsLock` (`capsOn()`) and announces on activation via `CngxLiveAnnouncer`. |
| `CngxSensitiveValue` | `input[cngxSensitiveValue]` | Masks sensitive values (`type="password"`) with reveal-on-demand and `(audit)` compliance events (`SensitiveRevealAudit`). |
| `CngxCharCount` | `cngx-char-count` | Live character counter (`[min]`, `[max]`, custom `<ng-template>` context `CngxCharCountContext`). |
| `CngxAutosize` | `textarea[cngxAutosize]` | Auto-grows `<textarea>` between `[minRows]` and `[maxRows]` (`height()` signal). |
| `CngxInputClear` | `[cngxInputClear]` | Headless clear trigger (`hasValue()`, `clear()`) targeting an `<input>` or `<textarea>`. |
| `CngxCopyValue` | `[cngxCopyValue]` | Clipboard copy trigger: `[cngxCopyValue]="text"` wins when non-empty, an empty value falls through to `[source]="inputRef"`; auto-resetting `copied()` signal. |
| `CngxFileDrop` | `[cngxFileDrop]` | Headless drag-and-drop + `browse()` file picker validating `[accept]` MIME patterns, `[maxSize]` and `[maxFiles]`. |

## Core patterns

### `CngxInput` inside `<cngx-form-field>`

Bind `[formField]` (Signal Forms - omitting it inside a Signal Forms field warns [`CNGX2031`](../../../core-concepts/error-codes/cngx2031.md)) or `[formControl]` (Reactive Forms) on the `<input>`:

```html
<cngx-form-field [field]="f.email">
  <label cngxLabel>Email</label>
  <input cngxInput [formField]="f.email" />
  <cngx-field-errors />
</cngx-form-field>
```

`CngxInput` infers `autocomplete` for 18 common field names (`email`, `username`, `password`, `newpassword`/`confirmpassword`, `name`, `firstname`, `lastname`, `phone`/`tel`, `address`, `city`, `zip`/`postalcode`, `country`, `organization`, `url`/`website`; 14 distinct `autocomplete` values such as `current-password`, `new-password`, `address-level2`) and disables `spellcheck` on non-prose fields (extendable via `withAutocompleteMappings` and `withNoSpellcheck` in `@cngx/forms/field`).

### Value-transforming inputs (`CngxInputMask`, `CngxNumericInput`, `CngxInputFormat`, `CngxPhoneInput`)

All four expose `value = model<T>()`: Signal Forms binds `[formField]` directly, while Reactive Forms binds `[formControl]` / `formControlName` with `CngxFormBridge` imported from `@cngx/forms/controls`. In both form systems the model holds the **raw** value (`'1430'` on `time:24`, `number | null` on `CngxNumericInput`, dial-code digits on `CngxPhoneInput`), never formatted display punctuation.

```html
<!-- Pattern or locale preset mask (tokens: 0, 9, A, a, *, \) -->
<input cngxInput cngxInputMask="iban:CH" [formField]="f.iban" />

<!-- Currency-aware numeric input with decorative prefix affix -->
<span cngxFieldBox>
  <span cngxPrefix>CHF</span>
  <input cngxInput cngxNumericInput [formField]="f.amount" />
</span>

<!-- International phone input -->
<cngx-form-field [field]="f.phone">
  <label cngxLabel>Phone</label>
  <cngx-phone-input />
</cngx-form-field>
```

Use `provideInputConfigAt(withCurrency({ code: 'CHF', locale: 'de-CH' }))` to derive numeric grouping and fraction digits from an ISO 4217 currency code while keeping currency symbols in a decorative `[cngxPrefix]` / `[cngxSuffix]`. `providePhoneMetadata(...)` / `createPrefixPhoneMetadata(...)` and `provideEagerMaskPresets(...)` customise phone-region and mask-preset loading.

**Binding by form system:**

- **Signal Forms:** a native `<input cngxInput>` needs `[formField]`; without it typing never reaches the field ([`CNGX2031`](../../../core-concepts/error-codes/cngx2031.md)). `<cngx-phone-input>` and `<cngx-rating>` inside `<cngx-form-field>` sync the field value without a binding.
- **Reactive Forms:** import `CngxFormBridge` from `@cngx/forms/controls`. Without it, mask, numeric and format inputs land on Angular's `DefaultValueAccessor` and warn [`CNGX2006`](../../../core-concepts/error-codes/cngx2006.md) in dev mode (the mask never writes typed text to the control); `<cngx-phone-input [formControl]>` throws `NG01203`.
- **Standalone:** `[(value)]`. `[(ngModel)]` is not supported.

**Diagnostics:**

- [`CNGX2022`](../../../core-concepts/error-codes/cngx2022.md), dev warning: a display-shaped value (`'14:30'`, `'1.234,5'`) was written to the raw value channel of `CngxInputMask` or `CngxNumericInput`.
- [`CNGX2005`](../../../core-concepts/error-codes/cngx2005.md), dev warning: `CngxPasteTransform` stacked on `CngxInputMask`.
- [`CNGX2016`](../../../core-concepts/error-codes/cngx2016.md), thrown: `CngxOtpSlot` outside a `[cngxOtpInput]`.

`CngxPhoneInput` and `CngxRating` mark the field touched when focus leaves the component, not on every inner blur. `CngxPhoneInput.value` stays `''` until national digits are typed; the field still shows the dial code.

### Mask patterns and presets

- **Tokens:** `0` digit, `9` optional digit, `A` ASCII letter, `a` optional ASCII letter, `*` ASCII letter or digit. `\` escapes the next character as a literal. `withCustomTokens` adds more.
- **Multi-pattern:** `|` separates alternates (`'00000|00000-0000'`); the directive picks one by input length.
- **Presets:** `date`, `date:short`, `time`, `time:12`, `time:24`, `datetime`, `phone`, `creditcard`, `iban`, `zip`, `ip`, `ipv4`, `mac`; a region suffix (`iban:CH`, `zip:DE`) overrides the locale region. `time:12` adds scoped `P`/`M` meridiem tokens. `phone:<region>:<mobile|landline>` picks one alternate and only changes the pattern when the region has more than one.
- **Values:** `value` is raw slot characters; `maskedValueCore()` adds literals without `prefix`/`suffix`; `maskedValue()` includes them.

### `CngxNumericInput` parsing

- **Strict parse:** only plain decimals parse; `-`, `Infinity`, `0x1F` and `1e5` give `null`.
- **Keystroke:** writes the parsed number (unclamped, unrounded) or `null`; letters are blocked.
- **Paste:** an unparseable paste is ignored.
- **Blur:** clamps to `min`/`max` and rounds to `decimals`; it never writes `null` for non-empty text, but a lone `-` ends up cleared because the keystroke already set `null`.
- **Keys:** ArrowUp/ArrowDown step, Shift multiplies the step by 10.

### Security, OTP, and rating controls

```html
<!-- Password toggle + CapsLock + strength meter -->
<input
  cngxInput
  cngxPasswordToggle
  cngxCapsLock
  cngxPasswordStrength
  #pwd="cngxPasswordToggle"
  #caps="cngxCapsLock"
  #str="cngxPasswordStrength"
  type="password"
  [formField]="f.password"
/>

<!-- 6-digit OTP -->
<div cngxOtpInput [length]="6" #otp="cngxOtpInput" (completed)="verify($event)">
  @for (i of otp.indices(); track i) {
    <input [cngxOtpSlot]="i" />
  }
</div>

<!-- Star rating inside cngx-form-field -->
<cngx-form-field [field]="f.score">
  <label cngxLabel>Rating</label>
  <cngx-rating [max]="5" [allowHalf]="true" />
</cngx-form-field>
```

### Counter, file drop, deprecated aliases

- **Character counter:** `CngxCharCount` must sit inside `<cngx-form-field>`, otherwise it throws [`CNGX2017`](../../../core-concepts/error-codes/cngx2017.md). The custom `<ng-template>` context carries `$implicit`, `current`, `max`, `min`, `over`, `remaining`; the host gets `cngx-char-count--over` past `max`. Tokens: `--cngx-field-char-count-color`, `--cngx-field-char-count-over-color`, `--cngx-field-char-count-font-size`, `--cngx-field-char-count-direction`, `--cngx-field-char-count-bidi`.
- **File drop:** `CngxFileDrop` rejections are `FileRejection` (`{ file, reason: 'type' | 'size' | 'count' }`, `'count'` from `[maxFiles]`), read as the `rejected()` signal or the `(rejectedChange)` output. The host always carries `role="button"`, so do not nest buttons or other interactive controls inside it.
- **Deprecated:** `CngxNumericInput.numericValue`, `CngxInputMask.rawValue` and `CngxInputFormat.rawValue` alias `value`; read `value`.

## Configuration (`provideInputConfig` / `provideInputConfigAt`)

Instance inputs override the nearest config. `provideInputConfigAt(...)` replaces the whole parent `CNGX_INPUT_CONFIG` object for its subtree, no deep merge. Inside one provide call the `with*` features accumulate; the pattern and token features merge per key over the built-in tables, and `withInputAriaLabels` merges per key over the language pack (not over an ancestor's labels).

| Feature | Controls | Purpose |
|-|-|-|
| `withMaskPlaceholder(char)` / `withMaskGuide(bool)` | `CngxInputMask` | Default mask slot placeholder and guide visibility |
| `withCustomTokens(map)` | `CngxInputMask` | Global custom mask token definitions (`MaskTokenMap`) |
| `withPhonePatterns` | `CngxInputMask` | Region phone masks |
| `withPhoneDefaultRegion` | `CngxPhoneInput` | Default country |
| `withIbanPatterns` / `withZipPatterns` | `CngxInputMask` | Country IBAN and postal-code patterns |
| `withDateFormats` / `withDateShortFormats` | `CngxInputMask` | Locale `date` and `date:short` patterns |
| `withNumericDefaults(opts)` / `withCurrency(opts)` | `CngxNumericInput` | Default `locale`, `decimals`, `step`, or ISO 4217 currency precision |
| `withCopyResetDelay(ms)` | `CngxCopyValue` | Delay before `copied()` resets to `false` |
| `withFileMaxSize(bytes)` / `withFileMaxFiles(n)` | `CngxFileDrop` | Default file size and file count limits |
| `withInputAriaLabels(overrides)` | `CngxInputClear`, `CngxFileDrop`, `CngxOtpInput`, `CngxOtpSlot`, `CngxInputFilter`, `CngxPhoneInput`, `CngxCharCount`, `CngxPasswordStrength`, `CngxSensitiveValue`, `CngxCapsLock`, `CngxCopyValue`, `CngxRating` | Overrides announcements and ARIA copy (`injectInputAriaLabels()`) |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/input/)
- [`@cngx/forms/field`](../field/README.md) and [`@cngx/forms/controls`](../controls/README.md).
- Stories: `examples/stories/forms/input/`.
