# CngxTypeahead

Single-value autocomplete (`T | undefined`) with an inline `<input role="combobox">` and `[displayWith]` formatting - the text-input counterpart to [`CngxSelect`](../single-select/README.md).

- **Single value + typing:** Use `<cngx-typeahead>` when typing narrows a long or server-backed option list and the committed value displays as text inside the `<input>`.
- **Multi-value tag autocomplete:** Use [`CngxCombobox`](../combobox/README.md).
- **Single-value + inline quick-create:** See [`CngxActionSelect`](../action-select/README.md).
- **Button trigger:** Pick [`CngxSelect`](../single-select/README.md).

## Import

```typescript
import { CngxTypeahead, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxTypeahead, type CngxSelectOptionDef } from '@cngx/forms/select';

interface User {
  readonly id: string;
  readonly name: string;
}

@Component({
  selector: 'app-user-picker',
  imports: [CngxTypeahead],
  template: `
    <cngx-typeahead
      [label]="'User'"
      [options]="users"
      [compareWith]="compare"
      [displayWith]="display"
      [clearable]="true"
      placeholder="Search by name..."
      [(value)]="value"
    />
  `,
})
export class UserPicker {
  protected readonly value = signal<User | undefined>(undefined);
  protected readonly users: CngxSelectOptionDef<User>[] = [
    { value: { id: 'u1', name: 'Ada Lovelace' }, label: 'Ada Lovelace' },
    { value: { id: 'u2', name: 'Grace Hopper' }, label: 'Grace Hopper' },
  ];
  protected readonly compare = (a?: User, b?: User) => a?.id === b?.id;
  protected readonly display = (u?: User) => u?.name ?? '';
}
```

## Forms

Same `<cngx-form-field [field]="...">` integration as [`CngxSelect`](../single-select/README.md#forms).

## Input text

While unfocused, the `<input>` displays the committed value using three fallbacks:

1. **Explicit formatter:** `displayWith(value)` when `[displayWith]` is bound (recommended whenever server searches may omit the currently selected option).
2. **Last resolved option label:** Kept across refetches that drop the option, and updated if a refetch renames it.
3. **String coercion:** `String(value)` when no option has matched yet.

`[clearOnBlur]` (default `true`) discards unfinished search text on blur and restores the committed value's text. `[searchDebounceMs]` (default `300`) debounces filtering and `(searchTermChange)`. `[inputMode]` and `[enterKeyHint]` configure soft keyboards; `(cleared)` emits when the clear button resets the value.

## Common patterns

### Server-driven autocomplete

```typescript
import { createManualState } from '@cngx/common/data';

protected readonly state = createManualState<CngxSelectOptionDef<User>[]>();
protected readonly value = signal<User | undefined>(undefined);
protected readonly passThroughMatcher = () => true;

protected handleSearch(term: string): void {
  if (!term) {
    this.state.setSuccess([]);
    return;
  }
  this.state.set('loading');
  this.api.searchUsers(term).subscribe({
    next: (results) => this.state.setSuccess(results),
    error: (err) => this.state.setError(err),
  });
}
```

```html
<cngx-typeahead
  [options]="[]"
  [state]="state"
  [compareWith]="compare"
  [displayWith]="display"
  [searchMatchFn]="passThroughMatcher"
  [skipInitial]="true"
  [(value)]="value"
  (searchTermChange)="handleSearch($event)"
/>
```

### Optimistic `[commitAction]` and custom option rows

Bind `[commitAction]` just like [`CngxSelect`](../single-select/README.md#transactional-writes-with-commitaction); if an optimistic write fails, `value` rolls back and the `<input>` text snaps back to the previous selection's `displayWith` output. Project `*cngxSelectOptionLabel` for multi-line or avatar rows and `*cngxSelectInputPrefix` / `*cngxSelectInputSuffix` for input adornments.

## Mobile sheet

Opens as a **fullscreen** modal dialog with the search input in the sheet header on coarse pointers below `48rem`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries all [`CngxSelect` slots](../single-select/README.md#template-slots) except `*cngxSelectTriggerLabel` and `*cngxSelectPlaceholder`, plus:

| Slot | Replaces |
|-|-|
| `*cngxSelectInputPrefix` | Adornment before `<input>` (`{ disabled, focused, panelOpen }`) |
| `*cngxSelectInputSuffix` | Adornment after `<input>`, before clear and caret |

## Keyboard

| Key | Behaviour |
|-|-|
| Printable key | Filters options and auto-opens the panel. |
| `ArrowDown` / `ArrowUp` | Moves the active option highlight (`PageDown` / `PageUp` jumps +/-10). |
| `Enter` | Commits the highlighted option and closes the panel. |
| `Escape` | Closes the panel and cancels a pending debounced open. The input text stays; with `[clearOnBlur]` (default `true`) a blur without a pick resets it to the committed value's text. |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/typeahead/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/typeahead/`.
