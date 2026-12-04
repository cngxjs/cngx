# Select Panel Shell

Internal panel frame (`@internal`, not exported from `@cngx/forms/select`) around every select variant's listbox or tree body. Flat variants and `CngxSelectShell` wrap their listbox in it; on `CngxTreeSelect`, `<cngx-tree-select-panel>` renders the shell and projects its `role="tree"` element. Owns the `activeView()` switch (`skeleton`, `empty`, `none`, `error`, `content`, `content+error`) and the chrome stack around `<ng-content />` (inline refresh error, commit-error banner, refreshing indicator, and top/bottom `*cngxSelectAction` outlets).

## Import

```typescript
import { CngxSelectPanelShell } from '../shared/internal/panel-shell/panel-shell.component';
```

## Variant composition

The variant provides `CNGX_SELECT_PANEL_VIEW_HOST` (from `core.createPanelHost(...)` or `core.createPanelViewHost(...)`). Flat variants project their listbox inside `<cngx-select-panel-shell>`:

```html
<cngx-select-panel-shell
  [actionFocusTrapEnabled]="bridge.shouldTrapFocus()"
  [actionPosition]="actionPosition()"
>
  <!-- <div cngxListbox><cngx-select-panel /></div>; the tree panel puts its role="tree" element here -->
</cngx-select-panel-shell>
```

## Render order

Template order in `panel-shell.component.html`:

| Region | Condition | Template / fallback |
|-|-|-|
| Status live region | always | `role="status"` text from `statusText()` |
| Action top | `actionPosition` is `'top'` or `'both'`, and `host.tpl.action()` | `*cngxSelectAction` |
| View switch | `activeView` is `skeleton`, `empty`, `none`, or `error` | `*cngxSelectLoading`, `*cngxSelectEmpty`, `*cngxSelectError` (or configured fallbacks); renders nothing for `content` / `content+error` |
| Inline refresh error | `host.showInlineError()` | `*cngxSelectError` -> `.cngx-select__error--inline` |
| Commit-error banner | `host.showCommitError() && commitErrorDisplay === 'banner'` | `*cngxSelectCommitError` -> `.cngx-select__commit-error` |
| Refreshing indicator | `host.showRefreshIndicator()` | `*cngxSelectRefreshing` -> `refreshingVariant` (`bar` / `spinner` / `dots` / `none`) |
| Body | always | `<ng-content />` |
| Action bottom | `actionPosition` is `'bottom'` or `'both'`, and `host.tpl.action()` | `*cngxSelectAction` |

`<ng-content />` sits outside the view switch, so the listbox or tree stays in the DOM in every view. `CngxFocusTrap` rides as a host directive bound via `[actionFocusTrapEnabled]`.

## See also

- [API on compodocx](../../../../../../README.md)
- [`panel/README.md`](../panel/README.md) for the flat option-loop body projected inside `cngxListbox`.
- [`shared/README.md`](../../README.md) for public tokens and slots.
