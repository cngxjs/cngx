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
|-|-|
| `CngxInput` | `input[cngxInput]`, `textarea[cngxInput]`, `select[cngxInput]` | Projects `<cngx-form-field>` ARIA/IDs, tracks focus/empty state, hosts `CngxFieldSkinHost`, and infers `autocomplete` / `spellcheck`. |
| `CngxInputMask` | `input[cngxInputMask]` | Pattern and locale-preset masks (`date`, `time`, `phone`, `iban`, `creditcard`, `zip`, `ip`, `mac`); form holds raw unmasked text. |
| `CngxNumericInput` | `input[cngxNumericInput]` | `Intl.NumberFormat` `spinbutton` (`number \| null` model on every keystroke, clamped/rounded/formatted on blur; pair with `withCurrency`). |
| `CngxInputFormat` | `input[cngxInputFormat]` | Formats on blur (`[cngxInputFormat]="format"`) and parses on edit (`[parse]="parse"`), keeping raw strings in the form. |
| `CngxInputFilter` | `input[cngxInputFilter]`, `textarea[cngxInputFilter]` | Restricts `beforeinput` characters to `'digits' \| 'alpha' \| 'alphanumeric' \| RegExp`. |
| `CngxTrim` | `input[cngxTrim]`, `textarea[cngxTrim]` | Unicode-NFC normalizes and trims on blur (`cngxTrimCollapse` collapses internal whitespace runs). |
| `CngxPasteTransform` | `input[cngxPasteTransform]`, `textarea[cngxPasteTransform]` | Sanitizes pasted clipboard text before insertion (do not stack with `CngxInputMask`). |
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
| `CngxCopyValue` | `[cngxCopyValue]` | Clipboard copy trigger (`[source]` or value input, auto-resetting `copied()` signal). |
| `CngxFileDrop` | `[cngxFileDrop]` | Headless drag-and-drop + `browse()` file picker validating `[accept]` MIME patterns and `[maxSize]`. |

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

`CngxInput` infers `autocomplete` for 14 common field names (`email`, `username`, `password`, `newpassword`/`confirmpassword`, `name`, `firstname`, `lastname`, `phone`/`tel`, `address`, `city`, `zip`/`postalcode`, `country`, `organization`, `url`/`website`) and disables `spellcheck` on non-prose fields (extendable via `withAutocompleteMappings` and `withNoSpellcheck` in `@cngx/forms/field`).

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

Use `provideInputConfigAt(withCurrency({ code: 'CHF', locale: 'de-CH' }))` to derive numeric grouping and fraction digits from an ISO 4217 currency code while keeping currency symbols in a decorative `[cngxPrefix]` / `[cngxSuffix]`. `providePhoneMetadata(...)` / `createPrefixPhoneMetadata(...)` and `provideEagerMaskPresets(...)` customize phone-region and mask-preset loading.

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

## Configuration (`provideInputConfig` / `provideInputConfigAt`)

Instance inputs override `provideInputConfigAt(...)` (component scope), which overrides `provideInputConfig(...)` (app root) and `CNGX_INPUT_LANGUAGE_EN` i18n copy:

| Feature | Controls | Purpose |
|-|-|-|
| `withMaskPlaceholder(char)` / `withMaskGuide(bool)` | `CngxInputMask` | Default mask slot placeholder and guide visibility |
| `withCustomTokens(map)` | `CngxInputMask` | Global custom mask token definitions (`MaskTokenMap`) |
| `withPhonePatterns` / `withPhoneDefaultRegion` | `CngxInputMask`, `CngxPhoneInput` | Region phone masks and default country code |
| `withIbanPatterns` / `withZipPatterns` | `CngxInputMask` | Country IBAN and postal-code patterns |
| `withDateFormats` / `withDateShortFormats` | `CngxInputMask` | Locale `date` and `date:short` patterns |
| `withNumericDefaults(opts)` / `withCurrency(opts)` | `CngxNumericInput` | Default `locale`, `decimals`, `step`, or ISO 4217 currency precision |
| `withCopyResetDelay(ms)` | `CngxCopyValue` | Delay before `copied()` resets to `false` |
| `withFileMaxSize(bytes)` / `withFileMaxFiles(n)` | `CngxFileDrop` | Default file size and file count limits |
| `withInputAriaLabels(overrides)` | security, OTP, rating | Overrides announcements and ARIA copy (`injectInputAriaLabels()`) |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/input/)
- [`@cngx/forms/field`](../field/README.md) and [`@cngx/forms/controls`](../controls/README.md).
- Stories: `examples/stories/forms/input/`.
