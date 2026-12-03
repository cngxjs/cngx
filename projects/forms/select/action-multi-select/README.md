# CngxActionMultiSelect

Multi-value tag autocomplete (`T[]`) combining [`CngxCombobox`](../combobox/README.md) chip selection with the inline `*cngxSelectAction` workflow of [`CngxActionSelect`](../action-select/README.md).

- **Multi-value + inline panel action:** Use `<cngx-action-multi-select>` for tag inputs or recipient pickers that let users create new items inline.
- **Single-value + inline panel action:** Reach for [`CngxActionSelect`](../action-select/README.md).
- **Multi-value filter without inline action:** Reach for [`CngxCombobox`](../combobox/README.md).

## Import

```typescript
import {
  CngxActionMultiSelect,
  CngxSelectAction,
  type CngxSelectOptionDef,
} from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import {
  CngxActionMultiSelect,
  CngxSelectAction,
  type CngxSelectOptionDef,
} from '@cngx/forms/select';
import { delay, of } from 'rxjs';

interface Tag {
  readonly id: string;
  readonly name: string;
}

@Component({
  selector: 'app-tag-multi-picker',
  imports: [CngxActionMultiSelect, CngxSelectAction],
  template: `
    <cngx-action-multi-select
      [label]="'Tags'"
      [options]="tags"
      [compareWith]="compare"
      [quickCreateAction]="create"
      [(values)]="values"
      placeholder="Pick or create tags..."
    >
      <ng-template cngxSelectAction let-term let-commit="commit" let-pending="isPending">
        <button type="button" [disabled]="!term || pending" (click)="commit()">
          @if (pending) { Creating... } @else { + Create "{{ term }}" }
        </button>
      </ng-template>
    </cngx-action-multi-select>
  `,
})
export class TagMultiPicker {
  protected readonly values = signal<Tag[]>([]);
  protected readonly tags: CngxSelectOptionDef<Tag>[] = [
    { value: { id: 't1', name: 'Frontend' }, label: 'Frontend' },
    { value: { id: 't2', name: 'Backend' }, label: 'Backend' },
  ];
  protected readonly compare = (a?: Tag, b?: Tag) => a?.id === b?.id;
  protected readonly create = (term: string) =>
    of({ id: `t-${Date.now()}`, name: term }).pipe(delay(400));
}
```

## Forms and action slot

- **Forms:** Same `<cngx-form-field [field]="...">` integration as [`CngxCombobox`](../combobox/README.md#forms), syncing `Field<T[]>` with `[(values)]`.
- **Action slot context:** Same `CngxSelectActionContext` shape and explicit `setDirty(true)` semantics as [`CngxActionSelect`](../action-select/README.md#action-slot-context). Here `value` carries `values()` (`T[]`).
- **Create + append lifecycle:** When `quickCreateAction` resolves a new `T`, the component appends it to `values()`, emits `(created)`, patches the local-items buffer (see [DI factory tokens](../shared/README.md#di-factory-tokens)), clears the search input, and **keeps the panel open** by default (`[closeOnCreate]="false"` unless overridden via input or `withCloseOnCreate(true)`).

## Configuration

`[actionPosition]`, `[liveInputFallback]`, and `[popoverPlacement]` override the `provideCngxSelect` action config as on [`CngxActionSelect`](../action-select/README.md#keyboard-and-configuration). `[closeOnCreate]` defaults to `false` here (`true` on `CngxActionSelect`). `[enterKeyHint]` defaults to `'enter'` so Enter appends a chip; `CngxActionSelect` uses `'go'`. There is no `[localItems]` input: the component owns the local-items buffer.

## Chip overflow, touch summary, and mobile sheet

- **Chip overflow (fine pointer):** Supports `'wrap'`, `'scroll-x'`, `'truncate'`, and `'fit'`. See [Chip overflow](../README.md#chip-overflow).
- **Touch summary:** Collapses chips into a one-line summary ahead of the `<input>` under the 44px touch floor (`*cngxComboboxTriggerLabel` replaces both chips and summary; `aria-describedby` exposes the full selection). See [Summary trigger under the touch floor](../README.md#summary-trigger-under-the-touch-floor).
- **Mobile sheet:** Opens as a **fullscreen** modal dialog with the search input in the header on coarse pointers below `48rem`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots and keyboard

Queries all [`CngxCombobox` slots](../combobox/README.md#template-slots) except `*cngxComboboxChip`, plus `*cngxSelectAction`. Chips use `*cngxMultiSelectChip` with `$implicit`/`option` and `remove`; unlike the combobox chip context there is no `index`.

Keyboard navigation combines [`CngxCombobox`](../combobox/README.md#keyboard) (`Backspace` removes trailing chip, `Enter` toggles highlighted option) with [`CngxActionSelect`](../action-select/README.md#keyboard-and-configuration) (`Enter` with no highlight triggers `quickCreateAction`; `Escape` while `dirty` resets `dirty` and keeps the panel open, independent of `focusTrapBehavior`).

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/action-multi-select/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/action-multi-select/`.
