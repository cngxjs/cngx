# CngxActionSelect

Single-value autocomplete (`T | undefined`) extending [`CngxTypeahead`](../typeahead/README.md) with an inline `*cngxSelectAction` panel region for quick-create, filter, or management workflows without leaving the dropdown.

- **Single-value + inline panel action:** Use `<cngx-action-select>` when users can create a missing option or run an inline workflow inside the panel.
- **Multi-value + inline panel action:** Reach for [`CngxActionMultiSelect`](../action-multi-select/README.md).
- **Pure single-value autocomplete:** Reach for [`CngxTypeahead`](../typeahead/README.md).

## Import

```typescript
import { CngxActionSelect, CngxSelectAction, type CngxSelectOptionDef } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxActionSelect, CngxSelectAction, type CngxSelectOptionDef } from '@cngx/forms/select';
import { delay, of } from 'rxjs';

interface Tag {
  readonly id: string;
  readonly name: string;
}

@Component({
  selector: 'app-tag-picker',
  imports: [CngxActionSelect, CngxSelectAction],
  template: `
    <cngx-action-select
      [label]="'Tag'"
      [options]="tags"
      [compareWith]="compare"
      [displayWith]="display"
      [quickCreateAction]="create"
      [(value)]="value"
      placeholder="Pick or create a tag..."
    >
      <ng-template cngxSelectAction let-term let-commit="commit" let-pending="isPending">
        <button type="button" [disabled]="!term || pending" (click)="commit()">
          @if (pending) { Creating... } @else { + Create "{{ term }}" }
        </button>
      </ng-template>
    </cngx-action-select>
  `,
})
export class TagPicker {
  protected readonly value = signal<Tag | undefined>(undefined);
  protected readonly tags: CngxSelectOptionDef<Tag>[] = [
    { value: { id: 't1', name: 'Frontend' }, label: 'Frontend' },
    { value: { id: 't2', name: 'Backend' }, label: 'Backend' },
  ];
  protected readonly compare = (a?: Tag, b?: Tag) => a?.id === b?.id;
  protected readonly display = (t?: Tag) => t?.name ?? '';
  protected readonly create = (term: string) =>
    of({ id: `t-${Date.now()}`, name: term }).pipe(delay(400));
}
```

## Forms and input text

Forms integration matches [`CngxTypeahead`](../typeahead/README.md#forms). Unfocused `<input>` formatting (`[displayWith]`, `[clearOnBlur]`, `[searchDebounceMs]`) matches [`CngxTypeahead` input text](../typeahead/README.md#input-text).

## Action slot context

`*cngxSelectAction` receives `CngxSelectActionContext`:

| Field | Type | Purpose |
|-|-|-|
| `$implicit` / `searchTerm` | `string` | Current search input text. |
| `commit(draft?)` | `(draft?: { label: string }) => void` | Invokes `[quickCreateAction]` and selects + emits `(created)` on success. |
| `close()` | `() => void` | Closes the panel. |
| `isPending` | `boolean` | `true` while `quickCreateAction` is in flight. |
| `dirty` | `boolean` | `true` only after the slot calls `setDirty(true)` (never flipped automatically by typing or `commit()`). |
| `setDirty(dirty)` | `(dirty: boolean) => void` | Marks a multi-field action form dirty or clean; resets on Escape cancel or successful create. |
| `retry()` | `() => void` | Replays the last failed `commit()` with its captured term. |
| `error` / `hasError` | `unknown` / `boolean` | Last `commit()` error (or `null`) and boolean convenience flag. |
| `value` | `unknown` | Current `value()` snapshot. |

## Common patterns

### Error recovery and dirty dismiss guard

```html
<ng-template
  cngxSelectAction
  let-term
  let-commit="commit"
  let-error="error"
  let-retry="retry"
  let-pending="isPending"
>
  @if (error) {
    <div role="alert">
      Could not create "{{ term }}"
      <button type="button" (click)="retry()">Try again</button>
    </div>
  } @else {
    <button type="button" [disabled]="!term || pending" (click)="commit()">
      @if (pending) { Creating... } @else { + Create "{{ term }}" }
    </button>
  }
</ng-template>
```

When a custom mini-form inside `*cngxSelectAction` calls `setDirty(true)`, Escape and outside clicks no longer close the panel. Both checks read only `dirty`. `withFocusTrapBehavior` (`'never' | 'always' | 'dirty'`, default `'dirty'`) governs only the Tab focus trap: `'dirty'` traps Tab while `dirty` is `true`.

### Local-items buffer

Quick-created options are patched into an internal buffer and merged over `[options]` across `[state]` refetches until the server list contains a matching value (`compareWith`). Customize persistence by overriding `CNGX_LOCAL_ITEMS_BUFFER_FACTORY` (see [DI factory tokens](../shared/README.md#di-factory-tokens)).

## Mobile sheet

Opens as a **fullscreen** modal dialog with the search input in the sheet header on coarse pointers below `48rem`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries all [`CngxTypeahead` slots](../typeahead/README.md#template-slots) plus `*cngxSelectAction` (positioned via `[actionPosition]` or `withActionPosition`: `'bottom'` default, `'top'`, `'both'`, or `'none'`).

## Keyboard and configuration

Inherits [`CngxTypeahead` keyboard navigation](../typeahead/README.md#keyboard) with three action-host rules:

| Key | Behaviour |
|-|-|
| `Enter` (option highlighted) | Commits the highlighted option and closes the panel. |
| `Enter` (no highlight, `[quickCreateAction]` bound) | Flushes any debouncing search term and dispatches quick-create when non-empty (ignored during IME composition). |
| `Escape` (`dirty === true`) | Runs the cancel callback (resets `dirty` to `false`), stops propagation, and keeps the panel open. Independent of `focusTrapBehavior`. |

```typescript
import {
  provideCngxSelect,
  withActionPosition,
  withCloseOnCreate,
  withFocusTrapBehavior,
} from '@cngx/forms/select';

provideCngxSelect(
  withActionPosition('bottom'),
  withCloseOnCreate(true), // default true on CngxActionSelect
  withFocusTrapBehavior('dirty'),
);
```

Per-instance `[closeOnCreate]`, `[actionPosition]`, `[liveInputFallback]`, and `[popoverPlacement]` (`withActionPopoverPlacement`) override the config.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/action-select/) for inputs, outputs, and methods.
- Stories: `examples/stories/forms/select/action-select/`.
