# @cngx/forms/validators

Time-of-day range validation for Signal Forms and Reactive Forms, plus Reactive Forms `patternMatch` and `requiredTrue` validators. All Reactive Forms exports are `ValidatorFn`s with structured error payloads.

## Import

```typescript
import { patternMatch, requiredTrue, time, timeRange } from '@cngx/forms/validators';
```

## Signal Forms (`time`)

Signal Forms schemas use Angular's built-in `required` / `pattern` rules alongside cngx `time()` for time-of-day validation:

```typescript
import { signal } from '@angular/core';
import { form, pattern, required, schema } from '@angular/forms/signals';
import { time } from '@cngx/forms/validators';

protected readonly model = signal({ iban: '', start: '' });
protected readonly shiftForm = form(
  this.model,
  schema((root) => {
    required(root.iban);
    pattern(root.iban, /^[A-Z]{2}[0-9]{2}/);
    time(root.start, { cycle: 24 });
  }),
);
```

## Reactive Forms (`timeRange`, `patternMatch`, `requiredTrue`)

```typescript
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { patternMatch, requiredTrue, timeRange } from '@cngx/forms/validators';

protected readonly group = new FormGroup({
  iban: new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, patternMatch(/^[A-Z]{2}[0-9]{2}/)],
  }),
  start: new FormControl('', { nonNullable: true, validators: [timeRange({ cycle: 12 })] }),
  agreeToTerms: new FormControl(false, { nonNullable: true, validators: [requiredTrue()] }),
});
```

- **patternMatch:** `patternMatch(re)` reports `{ patternMatch: { pattern, actual } }` (`pattern` is `re.source`). Empty and falsy values pass; pair with `Validators.required`. The language pack has no `patternMatch` message, so without a `withErrorMessages({ patternMatch })` entry the field shows `'This value is invalid.'`. The built-in `pattern` message belongs to the Signal Forms `pattern` rule.
- **requiredTrue:** Reports `{ requiredTrue: { actual } }` for every value other than strict `true`, `null` included.
- **timeRange:** Reports `{ timeRange: { cycle } }`; see below.

To show these errors in a cngx field, adapt the control:

```typescript
import { DestroyRef, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { adaptFormControl } from '@cngx/forms/field';
import { timeRange } from '@cngx/forms/validators';

protected readonly start = new FormControl('', { nonNullable: true, validators: [timeRange()] });
protected readonly startField = adaptFormControl(this.start, 'start', inject(DestroyRef));
// <cngx-form-field [field]="startField">
```

## Time-of-day rules (`time` and `timeRange`)

Slot-by-slot masks (`cngxInputMask="time"`, `time:12`, `time:24`, `datetime`) validate individual character classes, which still permits out-of-range combinations such as `25:00`, `10:75`, or `00:15 AM`. `time` and `timeRange` reject invalid hours and minutes with error kind `timeRange`:

- **Hour cycle:** Inferred from the value (`AM`/`PM` -> `1..12`, otherwise `0..23`). Pass `cycle: 12` or `cycle: 24` explicitly when paired with a fixed `time:12` or `time:24` mask so an incomplete `14:30 __` cannot pass as 24-hour time. On a bare `time` mask leave `cycle` unset and let the value decide.
- **Raw and display strings:** Accepts both raw mask digits (`1430`, `0230PM`) and formatted display strings (`14:30`, `02:30 PM`); `datetime` values validate the trailing `HH:MM` segment.
- **Empty / partial values:** Pass without error; pair with `required` when a complete time is mandatory.
- **Error payload and message:** Signal Forms `time` reports `{ kind: 'timeRange', cycle }`, Reactive Forms `timeRange` `{ timeRange: { cycle } }`, where `cycle` is the cycle the value was judged by. The message reads `formField.timeRange` from the active language pack (English default `'Enter a valid time.'`), overridable via `provideFormField(withErrorMessages({ timeRange: () => '...' }))`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/validators/)
- [`@cngx/forms/field`](../field/README.md) for `<cngx-field-errors>` and `withErrorMessages`.
- [Angular Validators API](https://angular.dev/api/forms/Validators)
