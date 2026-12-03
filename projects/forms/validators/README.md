# @cngx/forms/validators

Time-of-day range validation for Signal Forms and Reactive Forms, plus typed Reactive Forms `patternMatch` and `requiredTrue` validators.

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

## Time-of-day rules (`time` and `timeRange`)

Slot-by-slot masks (`cngxInputMask="time"`, `time:12`, `time:24`, `datetime`) validate individual character classes, which still permits out-of-range combinations such as `25:00`, `10:75`, or `00:15 AM`. `time` and `timeRange` reject invalid hours and minutes with error kind `timeRange`:

- **Hour cycle:** Inferred from the value (`AM`/`PM` -> `1..12`, otherwise `0..23`). Pass `cycle: 12` or `cycle: 24` explicitly when paired with a fixed `time:12` or `time:24` mask so an incomplete `14:30 __` cannot pass as 24-hour time.
- **Raw and display strings:** Accepts both raw mask digits (`1430`, `0230PM`) and formatted display strings (`14:30`, `02:30 PM`); `datetime` values validate the trailing `HH:MM` segment.
- **Empty / partial values:** Pass without error; pair with `required` when a complete time is mandatory.
- **Error message:** Reads `formField.timeRange` from the active language pack (English default `'Enter a valid time.'`), overridable via `provideFormField(withErrorMessages({ timeRange: () => '...' }))`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/validators/)
- [`@cngx/forms/field`](../field/README.md) for `<cngx-field-errors>` and `withErrorMessages`.
- [Angular Validators API](https://angular.dev/api/forms/Validators)
