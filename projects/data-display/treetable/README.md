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
    // node: { id, value, label, depth, hasChildren, parentIds, disabled, posinset, setsize, node }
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
  (retry)="dataState.refresh()"
>
  <ng-template [cngxCell]="'name'" let-value="value">{{ value }}</ng-template>
  <ng-template cngxEmpty>No employees found.</ng-template>
  <ng-template cngxError let-err let-retry="retry">
    Failed to load ({{ err }}). <button type="button" (click)="retry()">Retry</button>
  </ng-template>
</cngx-treetable>
```

- **Row ids:** path indices joined by `-` (`'0'`, `'0-1'`, `'0-1-2'`) unless `[nodeId]` derives them from the value.
- **Initial expansion:** with an empty `expandedIds`, the first non-empty tree seeds every parent as expanded, once; later tree swaps only prune vanished ids.
- **Retry:** `(retry)` fires when a `cngxError` template calls its `retry` callback; the treetable re-runs nothing itself, and the built-in error surface has no retry control.
- **Columns:** without `customColumnOrder`, the primitive keys of the first root node.

Template slots: `[cngxCell]="'col'"` (`CngxCellTpl`), `[cngxHeader]="'col'"` (`CngxHeaderTpl`), `cngxEmpty` (`CngxEmptyTpl`), `cngxError` (`CngxErrorTpl`), `cngxSkeletonRow` (`CngxSkeletonRowTpl`), and `cngxRefresh` (`CngxRefreshTpl`).

## Configuration and formatting

`provideTreetable(...features)` (app root) and `provideTreetableAt(...features)` (component scope) configure defaults overridden per instance by `[options]` (`CngxTreetableOptions<T>: { highlightRowOnHover?, customColumnOrder?, dateFormat?, numberFormat? }`). `provideTreetableAt` resolves against the empty default config and replaces the whole config, with no merge over `provideTreetable`; restate the app-wide features a subtree should keep.

- **Hover & formats:** `withHighlightOnHover()`, `withTreetableDateFormat(intlOpts)` (date-only by default), `withTreetableNumberFormat(intlOpts)`.
- **Headers & i18n:** A column header resolves from its `*cngxHeader` template, then `withTreetableTemplates({ header })`, then the default text: the `columnLabels` entry from `withTreetableLabels({ columnLabels })` / the `treetable` language-pack section (`CNGX_TREETABLE_LANGUAGE_EN`, read via `injectTreetableLabels()`), else the capitalised key in dev builds and `unlabeledColumn` (default `'Column {position}'`) in production. Header templates get `let-column` and `let-label="label"`.
- **Unlabelled columns:** In dev mode a column with neither a `columnLabels` entry nor a `*cngxHeader` template warns once with [`CNGX4001`](../../../core-concepts/error-codes/cngx4001.md); `unlabeledColumn` and `templates.header` do not silence it.
- **Default templates:** `withTreetableTemplates({ empty, error, skeletonRow, refresh, header })`.

## Accessibility and keyboard

`CngxTreetable` sets `role="treegrid"` on the CDK table, with `aria-multiselectable` in `'multi'` mode and `aria-busy` on the host while a bound state loads or refreshes. Rows carry `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded` (parents only) and `aria-selected` (when selection is on); the expand button mirrors `aria-expanded`. Under RTL, `ArrowLeft` / `ArrowRight` swap and the collapsed toggle glyph is mirrored.

| Key | Behaviour |
|-|-|
| `ArrowDown` / `ArrowUp` | Moves focus to the next or previous visible row. |
| `ArrowRight` | Expands a collapsed parent row. |
| `ArrowLeft` | Collapses an expanded row, or moves focus to its parent row. |
| `Home` / `End` | Jumps to the first or last visible row. |
| `Space` / `Enter` | Emits `nodeClicked` and toggles the row's selection when `selectionMode` is not `'none'`, with or without `showCheckboxes`. |
| `Ctrl+A` / `Cmd+A` | `'multi'` mode only: toggles select-all over the visible rows; selections hidden in collapsed parents are kept. |

## Tree utilities

Pure helpers over your tree, applied before binding `[tree]`:

- **flattenTree:** `flattenTree(tree, nodeId?)` takes a single root or an array and returns depth-first `CngxTreetableFlatNode`s.
- **filterTree:** `filterTree(nodes, predicate)` keeps a parent when it or a descendant matches; takes an array.
- **sortTree:** `sortTree(nodes, field, 'asc' | 'desc', locale?)` sorts each level by an `Intl.Collator` (numeric); takes an array.
- **nodeMatchesSearch:** `nodeMatchesSearch(value, term)` is a case-insensitive predicate over a value's primitive fields, for use with `filterTree`.

## Styling

The treetable reads `--cngx-treetable-*` custom properties plus foundation tokens (`--cngx-color-*`, `--cngx-space-*`, `--cngx-duration-fast`, `--cngx-target-min`). Spacing tokens derive from the `--cngx-space-*` scale, so `[data-density]` reaches them; the fallback applies when the foundation tokens are not loaded.

Below `48rem` of the treetable's own `@container cngx-treetable` inline size (not viewport width), the `--cngx-treetable-narrow-*` values apply: smaller font and indent, larger cell block padding and toggle for touch. The live threshold is the literal `48rem` in that rule; `--cngx-treetable-narrow-breakpoint` only mirrors it.

<details class="cc-details">
<summary>CSS custom properties (40 tokens)</summary>
<div class="cc-details-body">

| Property | Default | Controls |
|-|-|-|
| `--cngx-treetable-font-size` | `0.875rem` | Grid font size |
| `--cngx-treetable-indent-size` | `1.5rem` | Indentation per depth level |
| `--cngx-treetable-header-bg` | `oklch(0.98 0.005 250)` (dark: `oklch(0.24 0.01 250)`) | Header background |
| `--cngx-treetable-header-color` | `var(--cngx-color-text)` | Header text colour |
| `--cngx-treetable-header-font-weight` | `600` | Header font weight |
| `--cngx-treetable-header-border` | `var(--cngx-color-border)` | Header bottom border colour |
| `--cngx-treetable-header-border-width` | `2px` | Header bottom border width |
| `--cngx-treetable-row-border` | `var(--cngx-color-border)` | Row separator colour |
| `--cngx-treetable-row-border-width` | `1px` | Row separator width |
| `--cngx-treetable-row-hover-bg` | `oklch(0.97 0.015 250)` (dark: `oklch(0.26 0.015 250)`) | Hover row fill (`withHighlightOnHover()`) |
| `--cngx-treetable-row-selected-bg` | `oklch(0.95 0.025 250)` (dark: `oklch(0.28 0.025 250)`) | Selected row fill |
| `--cngx-treetable-row-transition-duration` | `var(--cngx-duration-fast)` (150ms; fallback `120ms`) | Row fill transition |
| `--cngx-treetable-cell-color` | `var(--cngx-color-text)` | Cell text colour |
| `--cngx-treetable-cell-padding-block` | `var(--cngx-space-sm)` (8px; fallback `0.6rem`) | Header and body cell block padding |
| `--cngx-treetable-cell-padding-inline` | `var(--cngx-space-md)` (16px; fallback `1rem`) | Header and body cell inline padding |
| `--cngx-treetable-narrow-cell-padding-inline` | `var(--cngx-space-xs)` (4px; fallback `0.25rem`) | Inline padding of the expand and select utility columns |
| `--cngx-treetable-cell-direction` | `revert` | Per-cell writing direction |
| `--cngx-treetable-cell-bidi` | `isolate` | Per-cell bidi isolation |
| `--cngx-treetable-focus-ring` | `var(--cngx-color-primary)` | Row focus ring colour |
| `--cngx-treetable-focus-ring-width` | `2px` | Row focus ring width |
| `--cngx-treetable-muted-color` | `oklch(0.5 0.015 250)` (dark: `oklch(0.7 0.015 250)`) | Empty state, refresh and toggle text colour |
| `--cngx-treetable-toggle-font-size` | `0.875rem` | Expand toggle glyph size |
| `--cngx-treetable-toggle-padding` | `var(--cngx-space-xs)` (4px; fallback `0.25rem`) | Expand toggle padding |
| `--cngx-treetable-toggle-radius` | `4px` | Expand toggle and skeleton corner radius |
| `--cngx-treetable-toggle-transition-duration` | `var(--cngx-duration-fast)` (150ms; fallback `120ms`) | Expand toggle hover transition |
| `--cngx-treetable-empty-font-size` | `0.875rem` | Empty, refresh and error text size |
| `--cngx-treetable-empty-padding-block` | `var(--cngx-space-xl)` (32px; fallback `2rem`) | Empty and error block padding |
| `--cngx-treetable-empty-padding-inline` | `var(--cngx-space-md)` (16px; fallback `1rem`) | Empty and error inline padding |
| `--cngx-treetable-skeleton-line-size` | `12px` | Loading skeleton bar height |
| `--cngx-treetable-narrow-font-size` | `0.8125rem` | Narrow: grid font size |
| `--cngx-treetable-narrow-indent-size` | `1.25rem` | Narrow: indentation per depth level |
| `--cngx-treetable-narrow-header-padding-block` | `var(--cngx-space-sm)` (8px; fallback `0.5rem`) | Narrow: header cell block padding |
| `--cngx-treetable-narrow-header-padding-inline` | `var(--cngx-space-sm)` (8px; fallback `0.625rem`) | Narrow: header cell inline padding |
| `--cngx-treetable-narrow-cell-padding-block` | `var(--cngx-space-md)` (16px; fallback `0.875rem`) | Narrow: body cell block padding (larger tap target) |
| `--cngx-treetable-narrow-cell-padding-inline-default` | `var(--cngx-space-sm)` (8px; fallback `0.625rem`) | Narrow: body cell inline padding |
| `--cngx-treetable-narrow-utility-padding-inline` | `var(--cngx-space-xs)` (4px; fallback `0.125rem`) | Narrow: utility column inline padding |
| `--cngx-treetable-narrow-utility-padding-inline-large` | `var(--cngx-space-md)` (16px; fallback `0.875rem`) | Narrow: first data cell inline-start padding |
| `--cngx-treetable-narrow-toggle-padding` | `var(--cngx-space-sm)` (8px; fallback `0.5rem`) | Narrow: expand toggle padding (larger tap target) |
| `--cngx-treetable-narrow-toggle-font-size` | `1rem` | Narrow: expand toggle glyph size |
| `--cngx-treetable-narrow-breakpoint` | `768px` | Documentation mirror of the `48rem` threshold; setting it changes nothing |

</div>
</details>

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/data-display/treetable/) for all inputs, outputs, slots, and tree utility functions.
- Stories: `examples/stories/data-display/treetable/`.
