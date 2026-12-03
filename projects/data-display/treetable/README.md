# CngxTreetable

Accessible `role="treegrid"` built on `@angular/cdk/table` with expand/collapse, single or multi selection, keyboard navigation, `[state]` async views, and CSS custom property theming.

## Import

```typescript
import {
  CngxCellTpl,
  CngxEmptyTpl,
  CngxErrorTpl,
  CngxHeaderTpl,
  CngxRefreshTpl,
  CngxSkeletonRowTpl,
  CngxTreetable,
  CngxTreetableRow,
  provideTreetable,
  type CngxTreetableFlatNode,
  type CngxTreetableNode,
  type CngxTreetableOptions,
} from '@cngx/data-display/treetable';
```

> Unprefixed `Node<T>`, `FlatNode<T>`, and `TreetableOptions<T>` remain exported as deprecated aliases until v1.0.

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import {
  CngxCellTpl,
  CngxEmptyTpl,
  CngxTreetable,
  type CngxTreetableFlatNode,
  type CngxTreetableNode,
} from '@cngx/data-display/treetable';

interface OrgMember {
  readonly name: string;
  readonly title: string;
}

@Component({
  selector: 'app-org-table',
  imports: [CngxTreetable, CngxCellTpl, CngxEmptyTpl],
  template: `
    <cngx-treetable [tree]="orgTree()" (nodeClicked)="onNodeClick($event)">
      <ng-template [cngxCell]="'name'" let-node let-value="value">
        <strong>{{ value }}</strong> (depth {{ node.depth }})
      </ng-template>
      <ng-template cngxEmpty>No organizational data.</ng-template>
    </cngx-treetable>
  `,
})
export class OrgTable {
  protected readonly orgTree = signal<CngxTreetableNode<OrgMember>>({
    value: { name: 'Ada Lovelace', title: 'CEO' },
    children: [
      {
        value: { name: 'Grace Hopper', title: 'VP Engineering' },
        children: [{ value: { name: 'Margaret Hamilton', title: 'Principal Engineer' } }],
      },
    ],
  });

  protected onNodeClick(node: CngxTreetableFlatNode<OrgMember>): void {
    // node: { id, value, depth, hasChildren, parentIds }
  }
}
```

## Controlled state and async loading

`expandedIds` and `selectedIds` are `model<ReadonlySet<string>>()` signals (`signal<ReadonlySet<string>>(new Set())` satisfies `strictTemplates`). Omit them for uncontrolled state, or bind two-way alongside `[state]`:

```typescript
protected readonly dataState = injectAsyncState(() => this.api.loadOrgTree());
protected readonly tree = computed(() => this.dataState.data() ?? []);
protected readonly expandedIds = signal<ReadonlySet<string>>(new Set(['0']));
protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
```

```html
<cngx-treetable
  [tree]="tree()"
  [state]="dataState"
  selectionMode="multi"
  [showCheckboxes]="true"
  [(expandedIds)]="expandedIds"
  [(selectedIds)]="selectedIds"
>
  <ng-template [cngxCell]="'name'" let-value="value">{{ value }}</ng-template>
  <ng-template cngxEmpty>No employees found.</ng-template>
  <ng-template cngxError let-err let-retry="retry">
    Failed to load ({{ err }}). <button type="button" (click)="retry()">Retry</button>
  </ng-template>
</cngx-treetable>
```

Template slots: `[cngxCell]="'col'"` (`CngxCellTpl`), `[cngxHeader]="'col'"` (`CngxHeaderTpl`), `cngxEmpty` (`CngxEmptyTpl`), `cngxError` (`CngxErrorTpl`), `cngxSkeletonRow` (`CngxSkeletonRowTpl`), and `cngxRefresh` (`CngxRefreshTpl`).

## Configuration and formatting

`provideTreetable(...features)` (app root) and `provideTreetableAt(...features)` (component scope) configure defaults overridden per instance by `[options]` (`CngxTreetableOptions<T>: { highlightRowOnHover?, customColumnOrder?, dateFormat?, numberFormat? }`):

- **Hover & formats:** `withHighlightOnHover()`, `withTreetableDateFormat(intlOpts)` (date-only by default), `withTreetableNumberFormat(intlOpts)`.
- **Headers & i18n:** Column headers resolve from `*cngxHeader`, then `withTreetableLabels({ columnLabels })` / the `treetable` language-pack section (`CNGX_TREETABLE_LANGUAGE_EN`, read via `injectTreetableLabels()`). Unlabeled columns warn with [`CNGX4001`](../../../core-concepts/error-codes/cngx4001.md) in dev mode unless `unlabeledColumn` is configured.
- **Default templates:** `withTreetableTemplates({ empty, error, skeletonRow, refresh })`.

## Accessibility and keyboard

`CngxTreetable` sets `role="treegrid"` on the CDK table host (`role="row"` per row, `aria-expanded` on expand buttons, `aria-selected` and native `<input type="checkbox">` for selection):

| Key | Behaviour |
|-|-|
| `ArrowDown` / `ArrowUp` | Moves focus to the next or previous visible row. |
| `ArrowRight` | Expands a collapsed parent row. |
| `ArrowLeft` | Collapses an expanded row, or moves focus to its parent row. |
| `Home` / `End` | Jumps to the first or last visible row. |
| `Space` / `Enter` | Activates the row or toggles its selection checkbox. |
| `Ctrl+A` / `Cmd+A` | Selects all visible rows when `selectionMode="multi"`. |

## Styling

All visual styling routes through `--cngx-treetable-*` custom properties. Below `48rem` of the treetable's own `@container cngx-treetable` inline size (not viewport width), compact `--cngx-treetable-narrow-*` overrides apply automatically.

<details class="cc-details">
<summary>CSS custom properties (28 tokens)</summary>
<div class="cc-details-body">

| Property | Default | Controls |
|-|-|-|
| `--cngx-treetable-font-size` | `0.875rem` | Grid font size |
| `--cngx-treetable-indent-size` | `1.5rem` | Indentation per depth level |
| `--cngx-treetable-header-bg` | `oklch(0.98 0.005 250)` | Header background |
| `--cngx-treetable-header-color` | `var(--cngx-color-text, ...)` | Header text colour |
| `--cngx-treetable-header-font-weight` | `600` | Header font weight |
| `--cngx-treetable-header-border` / `-border-width` | `var(--cngx-color-border, ...)` / `2px` | Header bottom border |
| `--cngx-treetable-row-border` / `-border-width` | `var(--cngx-color-border, ...)` / `1px` | Row separator |
| `--cngx-treetable-row-hover-bg` | `oklch(0.97 0.015 250)` | Hover row fill (`withHighlightOnHover()`) |
| `--cngx-treetable-row-selected-bg` | `oklch(0.95 0.025 250)` | Selected row fill |
| `--cngx-treetable-row-transition-duration` | `120ms` | Row fill transition |
| `--cngx-treetable-cell-color` | `var(--cngx-color-text, ...)` | Cell text colour |
| `--cngx-treetable-cell-padding-block` / `-inline` | `0.6rem` / `1rem` | Cell padding |
| `--cngx-treetable-cell-direction` / `-bidi` | `revert` / `isolate` | Per-cell writing direction and bidi isolation |
| `--cngx-treetable-focus-ring` / `-width` | `var(--cngx-color-primary, ...)` / `2px` | Row focus ring |
| `--cngx-treetable-muted-color` | `oklch(0.5 0.015 250)` | Secondary text colour |
| `--cngx-treetable-toggle-font-size` / `-padding` / `-radius` / `-transition-duration` | `0.875rem` / `0.25rem` / `4px` / `120ms` | Expand toggle sizing and motion |
| `--cngx-treetable-empty-font-size` / `-padding-block` / `-padding-inline` | `0.875rem` / `2rem` / `1rem` | Empty-state typography and spacing |
| `--cngx-treetable-skeleton-line-size` | `12px` | Loading skeleton bar height |

</div>
</details>

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/data-display/treetable/) for all inputs, outputs, slots, and tree utility functions.
- Stories: `examples/stories/data-display/treetable/`.
