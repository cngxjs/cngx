# CngxSelect

Single-value dropdown with a button-style combobox trigger, `[state]` async panel views, and `[commitAction]` transactional writes.

- **Single value, button trigger:** Use `<cngx-select>` when the bound value is `T | undefined` and typing inside an `<input>` is unnecessary.
- **Inline autocomplete:** Use [`CngxTypeahead`](../typeahead/README.md) instead.
- **Multi-value selection:** See [`CngxMultiSelect`](../multi-select/README.md).
- **DOM-projected options:** Pick [`CngxSelectShell`](../select-shell/README.md).

## Import

```typescript
import { CngxSelect, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxSelect, type CngxSelectOptionDef } from '@cngx/forms/select';

@Component({
  selector: 'app-color-picker',
  imports: [CngxSelect],
  template: `
    <cngx-select
      [label]="'Color'"
      [options]="colors"
      [(value)]="value"
      [clearable]="true"
      placeholder="Pick a color..."
    />
  `,
})
export class ColorPicker {
  protected readonly value = signal<string | undefined>(undefined);
  protected readonly colors: CngxSelectOptionDef<string>[] = [
    { value: 'red', label: 'Red' },
    { value: 'green', label: 'Green' },
    { value: 'blue', label: 'Blue' },
    { value: 'disabled', label: 'Unavailable', disabled: true },
  ];
}
```

## Forms

`<cngx-select>` provides `CNGX_FORM_FIELD_CONTROL` directly and syncs its `value` model with `<cngx-form-field [field]="...">` for both Signal Forms and `adaptFormControl`-wrapped Reactive Forms:

```typescript
import { DestroyRef, inject, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { form, required, schema } from '@angular/forms/signals';
import { adaptFormControl, CngxFieldErrors, CngxFormField, CngxLabel } from '@cngx/forms/field';

// imports: [CngxFormField, CngxLabel, CngxFieldErrors, CngxSelect]

// Signal Forms
protected readonly model = signal({ color: '' });
protected readonly userForm = form(this.model, schema((root) => required(root.color)));

// Reactive Forms
protected readonly rfControl = new FormControl('green', {
  validators: [Validators.required],
  nonNullable: true,
});
protected readonly rfField = adaptFormControl(this.rfControl, 'color', inject(DestroyRef));
```

```html
<!-- Signal Forms -->
<cngx-form-field [field]="userForm.color">
  <label cngxLabel>Color</label>
  <cngx-select [options]="colors" />
  <cngx-field-errors />
</cngx-form-field>

<!-- Reactive Forms -->
<cngx-form-field [field]="rfField">
  <label cngxLabel>Color</label>
  <cngx-select [options]="colors" />
  <cngx-field-errors />
</cngx-form-field>
```

## Common patterns

### Async options with `[state]`

```typescript
import { createManualState } from '@cngx/common/data';

protected readonly state = createManualState<CngxSelectOptionDef<string>[]>();
```

```html
<cngx-select [options]="[]" [state]="state" [retryFn]="reload" [(value)]="value" />
```

The panel switches automatically across `loading -> success -> empty / error -> refreshing` views (`loadingVariant`: `'skeleton' | 'spinner' | 'bar' | 'text'`; `refreshingVariant`: `'bar' | 'spinner' | 'dots' | 'none'`).

### Transactional writes with `[commitAction]`

```typescript
import { type CngxSelectCommitAction } from '@cngx/forms/select';
import { delay, of } from 'rxjs';

protected readonly commitAction: CngxSelectCommitAction<string> = (intended) =>
  of(intended).pipe(delay(800));
```

```html
<cngx-select
  [options]="colors"
  [(value)]="value"
  [commitAction]="commitAction"
  commitMode="optimistic"
  commitErrorDisplay="banner"
/>
```

`optimistic` mode closes the panel and updates `value` immediately, rolling back on error. `pessimistic` mode holds the panel open with a per-row spinner until the write succeeds.

### Option groups

Pass `CngxSelectOptionsInput<T>` mixing flat options and `{ label, children }` group definitions:

```typescript
protected readonly priorities: CngxSelectOptionsInput<string> = [
  { label: 'Normal', children: [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }] },
  { label: 'Critical', children: [{ value: 'high', label: 'High' }, { value: 'urgent', label: 'Urgent' }] },
];
```

## Mobile sheet

Opens as a content-sized modal bottom sheet on coarse pointers narrower than `48rem`; configure via `[presentation]`, `[sheetLabel]`, or `withMobileSheet('off')`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Project an `<ng-template>` carrying one of these structural directives inside `<cngx-select>` (or supply app-wide defaults via `withTemplates(...)`; see [Template slot system](../shared/README.md#template-slot-system)):

| Slot | Replaces |
|-|-|
| `*cngxSelectTriggerLabel` | Trigger value summary (`CngxSelect` and `CngxSelectShell`) |
| `*cngxSelectPlaceholder` | Trigger placeholder when no value is selected |
| `*cngxSelectCaret` | Trigger caret glyph |
| `*cngxSelectClearButton` | Trigger clear button |
| `*cngxSelectCheck` | Selection indicator next to each option |
| `*cngxSelectOptionLabel` | Per-row option label markup |
| `*cngxSelectOptgroup` | Option-group header row (`CngxSelectOptgroupTemplate`) |
| `*cngxSelectEmpty` | Empty-list panel body |
| `*cngxSelectLoading` / `*cngxSelectLoadingGlyph` | First-load view / inner spinner glyph |
| `*cngxSelectRefreshing` | Refresh indicator above stale options |
| `*cngxSelectError` / `*cngxSelectCommitError` | Load-error / commit-error banner |
| `*cngxSelectRetryButton` | Retry button across load, refresh, and commit errors |
| `*cngxSelectOptionPending` / `*cngxSelectOptionError` | Per-row commit spinner / inline error glyph |
| `*cngxSelectSheetHandle` | Mobile sheet drag handle |

`*cngxSelectOptionLabel` gets `{ $implicit, option, selected, highlighted }`. Its text becomes the row's accessible name; typeahead still matches `option.label`.

```html
<cngx-select [options]="colors" [(value)]="value">
  <ng-template cngxSelectOptionLabel let-option let-selected="selected">
    <span class="swatch" [style.background]="option.value"></span>
    {{ option.label }}
    @if (selected) {
      <small>(current)</small>
    }
  </ng-template>
</cngx-select>
```

## Keyboard

| Key | Behaviour |
|-|-|
| `Space` / `Enter` (trigger) | Toggle the panel open or pick the highlighted option. |
| `ArrowDown` / `ArrowUp` | Open the panel and move the active option highlight. |
| `PageDown` / `PageUp` | Open and jump +/-10 rows; a disabled target moves to the nearest enabled row. |
| Printable key (panel closed) | Native `<select>` typeahead pick (`withTypeaheadWhileClosed(false)` disables it). |
| `Escape` | Close the panel and keep focus on the trigger. |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/single-select/) for inputs, outputs, and methods.
- [`shared/README.md`](../shared/README.md#configuration-cascade) for `provideCngxSelect` features and DI factory tokens.
- Stories: `examples/stories/forms/select/single-select/`.
