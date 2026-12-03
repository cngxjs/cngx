# CngxReorderableMultiSelect

Ordered multi-value select (`T[]`) whose selected chips support pointer drag and keyboard reordering (modifier + arrow keys, `Alt` by default), persisting sequence changes through the same `[commitAction]` pipeline as [`CngxMultiSelect`](../multi-select/README.md).

- **Ordered selection:** Use `<cngx-reorderable-multi-select>` when the order of the picked values matters, such as ranked priorities.
- **Unordered multi-select:** Use [`CngxMultiSelect`](../multi-select/README.md).

## Import

```typescript
import { CngxReorderableMultiSelect, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxReorderableMultiSelect, type CngxSelectOptionDef } from '@cngx/forms/select';

@Component({
  selector: 'app-rank-picker',
  imports: [CngxReorderableMultiSelect],
  template: `
    <cngx-reorderable-multi-select
      [label]="'Recipients'"
      [options]="people"
      [(values)]="values"
      placeholder="Pick recipients..."
    />
  `,
})
export class RankPicker {
  protected readonly values = signal<string[]>(['ada', 'grace']);
  protected readonly people: CngxSelectOptionDef<string>[] = [
    { value: 'ada', label: 'Ada Lovelace' },
    { value: 'grace', label: 'Grace Hopper' },
    { value: 'margaret', label: 'Margaret Hamilton' },
  ];
}
```

## Forms

Same `<cngx-form-field [field]="...">` integration as [`CngxMultiSelect`](../multi-select/README.md#forms), syncing both membership and item order with `Field<T[]>`.

## Common patterns

### Order-sensitive `[commitAction]`

```typescript
import { type CngxSelectCommitAction } from '@cngx/forms/select';

protected readonly commitAction: CngxSelectCommitAction<string[]> = (intended) =>
  this.api.savePriorities(intended ?? []).pipe(map(() => intended));
```

Position moves dispatch through `CNGX_REORDER_COMMIT_HANDLER_FACTORY` with order-sensitive equality. `(reordered)` emits after `(selectionChange)` on settled position changes only. While a commit is in flight the chip strip and the touch reorder list freeze by default; `withReorderStripFreeze(false)` opts out so consecutive reorders supersede each other.

### Custom chips, drag handles, and move glyphs

The whole chip is draggable by default (no grip icon). Project `*cngxMultiSelectChipHandle` (or pass `[chipDragHandle]` / `withDefaultDragHandle`) to render a handle, `*cngxMultiSelectMoveGlyph` (or `[moveGlyph]` / `withDefaultMoveGlyph`) for touch move buttons, and `*cngxMultiSelectChip` (`let-i="index"`) for rank badges:

```html
<cngx-reorderable-multi-select [options]="people" [(values)]="values">
  <ng-template cngxMultiSelectChip let-opt let-i="index" let-remove="remove">
    <span class="rank-pill">
      #{{ i + 1 }} {{ opt.label }}
      <button type="button" [attr.aria-label]="'Remove ' + opt.label" (click)="remove()">x</button>
    </span>
  </ng-template>
  <ng-template cngxMultiSelectMoveGlyph let-direction>
    <my-arrow [direction]="direction" />
  </ng-template>
</cngx-reorderable-multi-select>
```

The handle and move glyphs render in `aria-hidden="true"` wrappers; the move buttons keep their `moveUp` / `moveDown` accessible names. `--cngx-select-reorder-move-size` (default `0.75em`) sizes the move glyph. The default triangles never drop below the 12px micro floor; also set `--cngx-icon-svg-micro-floor: 0px` for a smaller box.

`[chipOverflow]` accepts `'wrap'` and `'scroll-x'` here; `'truncate'` and `'fit'` fall back to `'scroll-x'`.

## Touch reorder list and mobile sheet

- **Touch sorting in panel:** Under the 44px touch floor, the trigger shows the one-line [touch summary](../README.md#summary-trigger-under-the-touch-floor) (with the built-in `+N` badge) and sorting moves into `<cngx-select-reorder-list>` above the options inside the panel or sheet. Users reorder by dragging a row at its handle (`[data-reorder-handle]`), by modifier + arrow key on a focused row button, or with the move-up / move-down buttons (boundary buttons stay focusable with `aria-disabled` and a reason). `[cngxTouchTarget]="'off'"` restores the inline draggable chip strip.
- **Pending commit:** The move buttons are `aria-disabled` and reference the `commitPending` reason, and the list is `aria-busy`. In a pessimistic commit the sheet header X and Done reference the same reason.
- **Slot scope:** `*cngxMultiSelectChip`, `*cngxMultiSelectChipHandle`, and `[chipOverflow]` apply on a fine pointer only (or with the opt-out). `*cngxMultiSelectMoveGlyph` / `[moveGlyph]` apply under the touch floor only. `*cngxMultiSelectTriggerLabel` replaces the summary once a value is selected; the summary badge is always the built-in `+N`.
- **Mobile sheet:** Opens as a bottom sheet on coarse pointers below `48rem`; the reorder list scrolls past `--cngx-select-reorder-list-max-block-size` (default `40dvh`). See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries all [`CngxMultiSelect` slots](../multi-select/README.md#template-slots) except `*cngxSelectChipOverflow`, plus:

| Slot | Replaces |
|-|-|
| `*cngxMultiSelectChipHandle` | Drag-handle glyph inside each chip (`aria-hidden` wrapper) |
| `*cngxMultiSelectMoveGlyph` | Up / down button glyph in the touch reorder list (`{ $implicit, direction }`) |

## Keyboard and configuration

The modifier defaults to `Alt` and is configurable (`keyboardModifier`: `'alt'`, `'ctrl'`, or `'meta'`; per instance `[reorderKeyboardModifier]`). The table uses the default.

| Key | Behaviour |
|-|-|
| `Alt` + `ArrowLeft` / `ArrowUp` | Moves focused chip backward by one position. |
| `Alt` + `ArrowRight` / `ArrowDown` | Moves focused chip forward by one position. |
| `Alt` + `Home` / `End` | Moves focused chip to first or last position. |
| `ArrowLeft` / `ArrowRight` | Moves roving focus across chips without reordering. |
| `Escape` (during pointer drag) | Cancels the drag without committing. |

Configure reorder defaults via `provideCngxSelect(...)`:

```typescript
provideCngxSelect(
  withReorderKeyboardModifier('meta'), // Cmd/Meta replaces Alt in the table
  withReorderAriaLabel('Sort selected recipients'),
  withReorderListLabels({ listLabel: 'Order of selected recipients' }),
  withReorderStripFreeze(false), // freeze is on by default
);
```

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/reorderable-multi-select/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/reorderable-multi-select/`.
