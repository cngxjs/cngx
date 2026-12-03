# Select Panel Shell

Internal panel frame (`@internal`, not exported from `@cngx/forms/select`) wrapping every select variant's listbox or tree body. Owns the `activeView()` switch (`skeleton`, `empty`, `none`, `error`, `content`, `content+error`) and the chrome stack around `<ng-content />` (inline refresh error, commit-error banner, refreshing indicator, and top/bottom `*cngxSelectAction` outlets).

## Import

```typescript
import { CngxSelectPanelShell } from '../shared/internal/panel-shell/panel-shell.component';
```

## Variant composition

The variant provides `CNGX_SELECT_PANEL_VIEW_HOST` (from `core.createPanelHost(...)` or `core.createPanelViewHost(...)`) and projects its listbox or tree body inside `<cngx-select-panel-shell>`:

```html
<cngx-select-panel-shell
  [actionFocusTrapEnabled]="bridge.shouldTrapFocus()"
  [actionPosition]="actionPosition()"
>
  <!-- <div cngxListbox><cngx-select-panel /></div> or <cngx-tree-select-panel /> -->
</cngx-select-panel-shell>
```

## Content-branch render order

| Region | Condition | Template / fallback |
|-|-|-|
| Inline refresh error | `host.showInlineError()` | `*cngxSelectError` -> `.cngx-select__error--inline` |
| Commit-error banner | `host.showCommitError() && commitErrorDisplay === 'banner'` | `*cngxSelectCommitError` -> `.cngx-select__commit-error` |
| Refreshing indicator | `host.showRefreshIndicator()` | `*cngxSelectRefreshing` -> `refreshingVariant` (`bar` / `spinner` / `dots` / `none`) |
| Action top | `actionPosition in {'top', 'both'} && host.tpl.action()` | `*cngxSelectAction` |
| Body | `activeView` in `{'content', 'content+error'}` | `<ng-content />` |
| Action bottom | `actionPosition in {'bottom', 'both'} && host.tpl.action()` | `*cngxSelectAction` |

Non-content views (`skeleton`, `empty`, `none`, `error`) replace `<ng-content />` with `*cngxSelectLoading`, `*cngxSelectEmpty`, or `*cngxSelectError` (or their configured fallbacks). `CngxFocusTrap` rides as a host directive bound via `[actionFocusTrapEnabled]`.

## See also

- [API on compodocx](../../../../../../README.md)
- [`panel/README.md`](../panel/README.md) for the flat option-loop body projected inside `cngxListbox`.
- [`shared/README.md`](../../README.md) for public tokens and slots.
