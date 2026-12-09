# CngxCombobox

Multi-value tag picker (`T[]`) combining a chip strip with an inline `<input role="combobox">` for live client-side or server-driven filtering.

- **Multi-value + live filter:** Use `<cngx-combobox>` when users search long or remote lists to assemble multiple selections.
- **Single-value autocomplete:** Use [`CngxTypeahead`](../typeahead/README.md).
- **Multi-value + inline create/action:** See [`CngxActionMultiSelect`](../action-multi-select/README.md).
- **Button trigger without typing:** Pick [`CngxMultiSelect`](../multi-select/README.md).

## Import

```typescript
import { CngxCombobox, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxCombobox, type CngxSelectOptionDef } from '@cngx/forms/select';

@Component({
  selector: 'app-tag-combo',
  imports: [CngxCombobox],
  template: `
    <cngx-combobox
      [label]="'Tags'"
      [options]="tags"
      [(values)]="values"
      [clearable]="true"
      placeholder="Type to filter..."
    />
  `,
})
export class TagCombo {
  protected readonly values = signal<string[]>([]);
  protected readonly tags: CngxSelectOptionDef<string>[] = [
    { value: 'angular', label: 'Angular' },
    { value: 'signals', label: 'Signals' },
    { value: 'rxjs', label: 'RxJS' },
    { value: 'a11y', label: 'A11y' },
  ];
}
```

## Forms

Same `<cngx-form-field [field]="...">` integration as [`CngxMultiSelect`](../multi-select/README.md#forms), syncing `Field<T[]>` with `[(values)]`.

## Common patterns

### Server-driven autocomplete

```typescript
import { createManualState } from '@cngx/common/data';

protected readonly state = createManualState<CngxSelectOptionDef<string>[]>();
protected readonly values = signal<string[]>([]);
protected readonly passThroughMatcher = () => true;

protected handleSearch(term: string): void {
  this.state.set('loading');
  this.api.searchTags(term).subscribe({
    next: (results) => this.state.setSuccess(results),
    error: (err) => this.state.setError(err),
  });
}
```

```html
<cngx-combobox
  [options]="[]"
  [state]="state"
  [(values)]="values"
  [searchMatchFn]="passThroughMatcher"
  [skipInitial]="true"
  (searchTermChange)="handleSearch($event)"
/>
```

Returning `true` from `[searchMatchFn]` bypasses client-side filtering so the panel renders server results verbatim.

### Custom chips, summary, and input adornments

```html
<cngx-combobox [options]="tags" [(values)]="values">
  <ng-template cngxSelectInputPrefix>
    <span aria-hidden="true">Search</span>
  </ng-template>
  <ng-template cngxComboboxChip let-opt let-remove="remove">
    <my-tag (close)="remove()">{{ opt.label }}</my-tag>
  </ng-template>
</cngx-combobox>
```

- **Summary slot:** `*cngxComboboxTriggerLabel` (mutually exclusive with `*cngxComboboxChip`) replaces the chip strip in front of the `<input>` whenever projected, with or without a selection.
- **Key inputs:** `[closeOnSelect]` (default `false`; ignored with a `[commitAction]`, where the panel stays open on every pick), `[searchDebounceMs]` (default `300`, `0` for immediate), `[inputMode]`, `[enterKeyHint]`, and `[chipRemoveAriaLabel]`.

## Chip overflow, touch summary, and mobile sheet

- **Chip overflow (fine pointer):** Supports `'wrap'`, `'scroll-x'`, `'truncate'`, and `'fit'` alongside the inline `<input>`. See [Chip overflow](../README.md#chip-overflow).
- **Touch summary:** Under the 44px touch floor, chips collapse into a one-line summary ahead of the `<input>`, and the full selection is linked via `aria-describedby` while non-empty. See [Summary trigger under the touch floor](../README.md#summary-trigger-under-the-touch-floor).
- **Mobile sheet:** Opens as a **fullscreen** modal dialog with the search input in the sheet header on coarse viewports below `48rem`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries all [`CngxMultiSelect` slots](../multi-select/README.md#template-slots) except `*cngxSelectPlaceholder`, `*cngxMultiSelectChip`, and `*cngxMultiSelectTriggerLabel`, plus:

| Slot | Replaces |
|-|-|
| `*cngxComboboxChip` | Individual chip markup (`{ $implicit, option, remove, index }`, `index` = position in the strip) |
| `*cngxComboboxTriggerLabel` | Chip strip -> inline summary ahead of the search `<input>` |
| `*cngxSelectInputPrefix` | Adornment before `<input>` (`{ disabled, focused, panelOpen }`) |
| `*cngxSelectInputSuffix` | Adornment after `<input>`, before clear and caret |

## Keyboard

| Key | Behaviour |
|-|-|
| Printable key | Filters options and opens the panel. |
| `ArrowDown` / `ArrowUp` | Moves the active option highlight (`PageDown` / `PageUp` jumps +/-10). |
| `Enter` | Toggles the highlighted option. The panel stays open unless `closeOnSelect` is `true` and no `commitAction` is bound. |
| `Backspace` (empty input) | Removes the trailing chip through the commit-aware removal handler. |
| `Escape` | Closes the panel. |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/combobox/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/combobox/`.
