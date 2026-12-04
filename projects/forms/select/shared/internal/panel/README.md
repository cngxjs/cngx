# Select Panel

Internal option-loop body (`@internal`, not exported from `@cngx/forms/select`) shared by the seven flat variants (`CngxSelect`, `CngxMultiSelect`, `CngxCombobox`, `CngxTypeahead`, `CngxReorderableMultiSelect`, `CngxActionSelect`, `CngxActionMultiSelect`).

`CngxSelectPanel` renders only the flat or grouped `<div cngxOption>` rows inside `<div cngxListbox>`, exposing `viewChildren(CngxOption)` and the renderer-windowed `items()` signal to `CngxActiveDescendant`. Loading, empty, error, refreshing, and action chrome sit outside `<div cngxListbox>` on [`<cngx-select-panel-shell>`](../panel-shell/README.md) so non-option chrome stays a sibling of the ARIA listbox. `CngxTreeSelect` uses its own recursive `role="tree"` panel (`tree-select/tree-select-panel.component.ts`).

## Import

```typescript
import { CngxSelectPanel } from '../shared/internal/panel/panel.component';
```

## Variant composition

```html
<div cngxPopover #pop="cngxPopover" class="cngx-select__panel">
  <cngx-select-panel-shell>
    <div
      cngxListbox
      #lb="cngxListbox"
      [explicitOptions]="panelRef.options()"
      [items]="panelRef.items()"
    >
      <cngx-select-panel #panelRef="cngxSelectPanel" />
    </div>
  </cngx-select-panel-shell>
</div>
```

The outer `cngxPopover` and `cngxListbox` stay in the variant template so the trigger's `[popover]` and `[cngxListboxTrigger]` bindings resolve directly.

## DI tokens consumed

| Token | Purpose |
|-|-|
| `CNGX_SELECT_PANEL_HOST` | Option-loop host contract (`CngxSelectPanelHost<T>`), built via `core.createPanelHost(...)`. |
| `CNGX_PANEL_RENDERER_FACTORY` | Row windowing strategy: identity by default, or recycler-windowed for virtualized flat lists (grouped lists bypass recycling). |

## See also

- [API on compodocx](../../../../../../README.md)
- [`panel-shell/README.md`](../panel-shell/README.md) for the surrounding `activeView` frame.
- [`shared/README.md`](../../README.md) for public tokens and slots.
