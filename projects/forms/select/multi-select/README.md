# CngxMultiSelect

Multi-value dropdown (`T[]`) with a button-style trigger and selected-value chip strip, sharing the async `[state]`, slot, and `[commitAction]` pipeline with [`CngxSelect`](../single-select/README.md).

- **Flat multi-select, button trigger:** Use `<cngx-multi-select>` when users pick multiple items without typing to filter.
- **Filterable tag input:** Use [`CngxCombobox`](../combobox/README.md).
- **Ordered / drag-sortable selection:** See [`CngxReorderableMultiSelect`](../reorderable-multi-select/README.md).
- **Hierarchical tree selection:** Switch to [`CngxTreeSelect`](../tree-select/README.md).

## Import

```typescript
import { CngxMultiSelect, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxMultiSelect, type CngxSelectOptionDef } from '@cngx/forms/select';

@Component({
  selector: 'app-tag-picker',
  imports: [CngxMultiSelect],
  template: `
    <cngx-multi-select
      [label]="'Tags'"
      [options]="tags"
      [(values)]="values"
      [clearable]="true"
      placeholder="Pick tags..."
    />
  `,
})
export class TagPicker {
  protected readonly values = signal<string[]>(['angular', 'signals']);
  protected readonly tags: CngxSelectOptionDef<string>[] = [
    { value: 'angular', label: 'Angular' },
    { value: 'signals', label: 'Signals' },
    { value: 'rxjs', label: 'RxJS' },
    { value: 'a11y', label: 'A11y' },
  ];
}
```

## Forms

Same `<cngx-form-field [field]="...">` integration as [`CngxSelect`](../single-select/README.md#forms), typed to `Field<T[]>` (Signal Forms) or `FormControl<T[]>` via `adaptFormControl`.

## Common patterns

### Per-toggle `[commitAction]`

```typescript
import { type CngxSelectCommitAction } from '@cngx/forms/select';

protected readonly commitAction: CngxSelectCommitAction<string[]> = (intended) =>
  this.api.saveTags(intended ?? []).pipe(map(() => intended));
```

Each option toggle, chip removal, and clear-all dispatches one commit. `(optionToggled)` emits per individual toggle; `(selectionChange)` emits once the write settles (`(cleared)` accompanies clear-all).

### Custom chips or text summary

Project `*cngxMultiSelectChip` to customize individual chips, or `*cngxMultiSelectTriggerLabel` (mutually exclusive) to replace the entire chip strip with a compact summary:

```html
<!-- Custom chip -->
<cngx-multi-select [options]="tags" [(values)]="values">
  <ng-template cngxMultiSelectChip let-opt let-remove="remove">
    <my-tag [color]="opt.meta?.color" (close)="remove()">{{ opt.label }}</my-tag>
  </ng-template>
</cngx-multi-select>

<!-- Count summary instead of chips -->
<cngx-multi-select [options]="tags" [(values)]="values">
  <ng-template cngxMultiSelectTriggerLabel let-count="count">
    @if (count === 1) { 1 tag selected } @else if (count > 1) { {{ count }} tags selected }
  </ng-template>
</cngx-multi-select>
```

`[chipRemoveAriaLabel]` overrides `ariaLabels.chipRemove` on each chip's remove button.

## Chip overflow, touch summary, and mobile sheet

- **Chip overflow (fine pointer):** Supports `'wrap'` (default), `'scroll-x'`, `'truncate'`, and `'fit'` (`--cngx-select-chip-fit-badge-reserve` sizes the `'fit'` badge slot). See [Chip overflow](../README.md#chip-overflow).
- **Touch summary:** Under the 44px touch floor, chips collapse into a one-line summary (the first selected label, then a `+N` badge for the rest) with full screen-reader text inside the trigger (`*cngxMultiSelectTriggerLabel` replaces it once non-empty; `[cngxTouchTarget]="'off'"` restores chips). See [Summary trigger under the touch floor](../README.md#summary-trigger-under-the-touch-floor).
- **Mobile sheet:** Opens as a bottom sheet with Close and Done actions on coarse viewports below `48rem`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries all [`CngxSelect` slots](../single-select/README.md#template-slots) except `*cngxSelectTriggerLabel`. Default chips render the plain `option.label`; `*cngxSelectOptionLabel` applies to panel rows only. Additional slots:

| Slot | Replaces |
|-|-|
| `*cngxMultiSelectChip` | Individual chip markup (`{ $implicit, option, remove }`) |
| `*cngxMultiSelectTriggerLabel` | Entire chip strip / touch summary when at least one value is selected |
| `*cngxSelectChipOverflow` | `+N` overflow badge under `'truncate'`, `'fit'`, and the touch summary (`{ $implicit, count, label, hidden }`: hidden-chip count, badge text, the hidden selected options) |

## Keyboard

Inherits [`CngxSelect` keyboard navigation](../single-select/README.md#keyboard); typing a printable character while closed toggles the first matching option (`withTypeaheadWhileClosed(false)` disables it). The buffer clears after each toggle, so typing the same key again toggles that option back. `Enter` / `Space` inside the open panel toggles without closing; the panel stays open on every toggle.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/multi-select/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/multi-select/`.
