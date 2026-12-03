# CngxTreeSelect

Hierarchical multi-value select (`T[]`) backed by a WAI-ARIA `role="tree"` panel with optional subtree cascade selection, tri-state parent checkboxes, parent counts, and a clear-all panel footer.

- **Hierarchical multi-select:** Use `<cngx-tree-select>` for category trees, org charts, folder pickers, and permission hierarchies.
- **Flat multi-select:** Reach for [`CngxMultiSelect`](../multi-select/README.md).

## Import

```typescript
import { CngxTreeSelect, type CngxTreeNode } from '@cngx/forms/select';
```

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import { CngxTreeSelect, type CngxTreeNode } from '@cngx/forms/select';

@Component({
  selector: 'app-stack-picker',
  imports: [CngxTreeSelect],
  template: `
    <cngx-tree-select
      [label]="'Stack'"
      [nodes]="tree"
      [nodeIdFn]="nodeId"
      [cascadeChildren]="true"
      [(values)]="values"
      placeholder="Pick stack components..."
    />
  `,
})
export class StackPicker {
  protected readonly values = signal<string[]>([]);
  protected readonly nodeId = (v: string): string => v;
  protected readonly tree: CngxTreeNode<string>[] = [
    {
      value: 'frontend',
      label: 'Frontend',
      children: [
        { value: 'angular', label: 'Angular' },
        { value: 'react', label: 'React' },
      ],
    },
    {
      value: 'backend',
      label: 'Backend',
      children: [
        { value: 'node', label: 'Node' },
        { value: 'go', label: 'Go' },
      ],
    },
  ];
}
```

`[labelFn]` customizes node labels (`node.label ?? String(value)` by default). Bind `[keyFn]` when `T` is an object recreated across refetches.

## Forms

Same `<cngx-form-field [field]="...">` integration as [`CngxMultiSelect`](../multi-select/README.md#forms), syncing `Field<T[]>` with `[(values)]`.

## Common patterns

### Cascade selection and `chipDisplay`

With `[cascadeChildren]="true"`, toggling a parent selects or deselects its enabled descendants atomically (`action: 'cascade-toggle'`); disabled descendants keep their state. `chipDisplay` controls how selected subtrees render in the trigger strip:

| Mode | Trigger chips |
|-|-|
| `'parents'` | Default with `cascadeChildren`: one summarizing chip per fully selected subtree; removing it clears the subtree. |
| `'leaves'` | Omits fully selected parents and renders chips for selected descendants only. |
| `'all'` | Default without `cascadeChildren`: one chip per selected value; chip removal deselects that single node. |

On fine pointers, the trigger stays on one line: the first `maxVisibleChips` displayed chips (default `3`) render and remaining selections fold into a `+N` chip (`*cngxSelectChipOverflow`), backed by a visually hidden full-selection summary for screen readers.

### Parent counts, footer, and instance-prefixed node IDs

- **Parent counts:** Each parent row displays an `aria-hidden` selected-of-total badge (`2/3`) once any descendant is selected (`*cngxTreeSelectNodeCount` overrides it for all parents, including zero).
- **Panel footer:** Displays the selected count and a commit-aware Clear-all button (`aria-disabled` when empty; replaced via `*cngxTreeSelectFooter`).
- **Instance-prefixed IDs:** `node.id`, `node.parentIds`, and `treeController` IDs carry a per-instance prefix so multiple trees on one page never collide on `aria-activedescendant`. Pass `[initiallyExpanded]` raw `nodeIdFn` strings; look up live controller IDs via `tree.treeController.findByValue(value)?.id`.

### Custom node rows

```html
<cngx-tree-select [nodes]="tree" [nodeIdFn]="nodeId" [(values)]="values">
  <ng-template
    cngxTreeSelectNode
    let-node
    let-indeterminate="indeterminate"
    let-toggleExpand="toggleExpand"
    let-handleSelect="handleSelect"
  >
    <div
      role="treeitem"
      [attr.id]="node.id"
      [attr.aria-level]="node.depth + 1"
      [attr.aria-expanded]="node.children?.length ? node.expanded : null"
      [attr.aria-checked]="indeterminate ? 'mixed' : node.selected"
      [style.padding-inline-start.rem]="node.depth"
      (click)="handleSelect()"
    >
      {{ node.label }}
    </div>
  </ng-template>
</cngx-tree-select>
```

Context shape: `{ node, depth, expanded, hasChildren, selected, indeterminate, disabled, selectedCount, descendantCount, toggleExpand, handleSelect }`. Default rows also accept `[twistyGlyph]`, `[twistyOpenGlyph]`, `[checkGlyph]`, and `[dashGlyph]`.

## Touch and mobile sheet

- **Touch row split:** Under the 44px touch floor, tapping a parent row (`touch` / `pen`) expands or collapses it while tapping its checkbox selects; mouse clicks, keyboard `Enter` / `Space`, and screen-reader double-taps always toggle selection. Trigger chips collapse into the one-line [touch summary](../README.md#summary-trigger-under-the-touch-floor).
- **Mobile sheet:** Opens as a bottom sheet below `48rem` with the selected count in the header (`*cngxSelectSheetCount`) and the Clear bar pinned at the bottom. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Queries `*cngxSelectPlaceholder`, `*cngxSelectCaret`, `*cngxSelectClearButton`, `*cngxSelectEmpty`, `*cngxSelectLoading`, `*cngxSelectLoadingGlyph`, `*cngxSelectError`, `*cngxSelectRetryButton`, `*cngxSelectRefreshing`, `*cngxSelectCommitError`, and `*cngxSelectSheetHandle`, plus:

| Slot | Replaces |
|-|-|
| `*cngxTreeSelectNode` | Entire `role="treeitem"` row markup |
| `*cngxTreeSelectChip` | Individual trigger chip |
| `*cngxTreeSelectTriggerLabel` | Entire trigger chip strip / touch summary |
| `*cngxSelectChipOverflow` | `+N` chip and touch-summary badge |
| `*cngxTreeSelectNodeCount` | Parent-row `selected/total` count (`withTemplates({ treeNodeCount })`) |
| `*cngxTreeSelectFooter` | Panel / sheet footer (`withTemplates({ treeFooter })`) |
| `*cngxSelectSheetCount` | Sheet header count (`withTemplates({ sheetCount })`) |

## Theming

Key `--cngx-tree-select-*` tokens (full catalog in the **Theming** tab):

| Token | Default | Purpose |
|-|-|-|
| `--cngx-tree-select-panel-min-inline-size` / `-max-block-size` | `16rem` / `20rem` | Anchored panel dimensions |
| `--cngx-tree-select-guide-width` / `-guide-color` | `1px` / `--cngx-color-border` | Depth guide lines (`0px` hides them) |
| `--cngx-tree-select-node-selected-font-weight` / `-selected-bg` | `600` / `transparent` | Checked row typography and opt-in fill |
| `--cngx-tree-select-twisty-size` | `1.25rem` | Chevron box (floored by `--cngx-target-min`) |

## Keyboard and limitations

| Key | Behaviour |
|-|-|
| `ArrowDown` / `ArrowUp` | Moves highlight across visible nodes (skipping collapsed subtrees). |
| `ArrowRight` / `ArrowLeft` | Expands / moves to first child, or collapses / moves to parent. |
| `Home` / `End` | Jumps to first or last visible node. |
| `Enter` / `Space` | Toggles selection on the highlighted node. |
| Printable key | Typeahead jump inside the open panel (`[expandToReveal]` includes collapsed nodes). |
| `Escape` | Closes the panel. |

Tree virtualization is not implemented (expand mutations conflict with fixed-window recycling), and `CngxTreeSelect` ignores `showSelectionIndicator`, `selectionIndicatorVariant`, `typeaheadDebounceInterval`, `typeaheadWhileClosed`, `searchDebounceMs`, `searchMatchFn`, and `chipOverflow`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/tree-select/) for inputs, outputs, and `treeController` methods.
- Stories: `examples/stories/forms/select/tree-select/`.
