# @cngx/data-display

Signal-native data-display organisms. `@cngx/data-display/treetable` is the one surface in cngx that composes `@angular/cdk/table` while staying independent of `@angular/material`.

## Entry points

| Entry | Surface |
|-|-|
| [`@cngx/data-display/treetable`](./treetable/README.md) | `CngxTreetable` (`role="treegrid"`), `CngxTreetableRow`, column and async-state template slots, `provideTreetable` / `provideTreetableAt`, and pure tree helpers (`flattenTree`, `filterTree`, `sortTree`, `nodeMatchesSearch`). |

The primary `@cngx/data-display` entry exports only the `VERSION` constant; import from `@cngx/data-display/treetable` in application code.

## Mental model

- **Derived hierarchy:** `CngxTreetable` computes flattened rows, visible descendants, and column order from `[tree]` (`CngxTreetableNode<T> | CngxTreetableNode<T>[]`) plus the two-way `[(expandedIds)]` and `[(selectedIds)]` `model<ReadonlySet<string>>()` signals.
- **Consumer-owned data transforms:** Sorting and filtering stay pure functions over your tree (`sortTree`, `filterTree`) before binding `[tree]`.
- **Async state:** Bind `[state]` (`CngxAsyncState`) to switch between skeleton, content, refresh, empty, and error views automatically.
- **Container-driven theming:** Reads `--cngx-treetable-*` plus foundation tokens (`--cngx-color-*`, `--cngx-space-*`, `--cngx-duration-fast`, `--cngx-target-min`); the narrow layout follows an `@container` query, and `@media` covers only `prefers-color-scheme: dark` and `forced-colors: active`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/data-display/)
- [`@cngx/data-display/treetable`](./treetable/README.md) for quick start, slots, configuration, and CSS tokens.
