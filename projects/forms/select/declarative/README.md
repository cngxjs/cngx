# Declarative Select Elements

Four template-projection elements (`<cngx-option>`, `<cngx-optgroup>`, `<cngx-select-divider>`, `<cngx-select-search>`) for authoring rich per-option DOM inside [`<cngx-select-shell>`](../select-shell/README.md) or a custom `[cngxListbox]` assembly. These elements hold no selection model or panel chrome of their own; the enclosing host owns value state, ARIA, and commits.

> Data-driven variants (`<cngx-select>`, `<cngx-multi-select>`, `<cngx-combobox>`, etc.) render from `[options]` and ignore projected `<cngx-option>` children. See the [variant table](../README.md#when-you-reach-for-it) when choosing between data mode and projection mode.

## Import

```typescript
import {
  CngxSelectDivider,
  CngxSelectOptgroup,
  CngxSelectOption,
  CngxSelectSearch,
} from '@cngx/forms/select';
```

## Quick start

Inside `<cngx-select-shell>` (full select trigger, popover, form-field bridge, and mobile sheet):

```html
<cngx-select-shell [(value)]="city">
  <cngx-select-search [placeholder]="'Filter cities...'" />
  @for (c of cities; track c) {
    <cngx-option [value]="c">{{ c }}</cngx-option>
  }
</cngx-select-shell>
```

Or inside a consumer-assembled `[cngxListbox]` + `[cngxPopover]` surface:

```html
<span id="color-label">Color</span>
<button
  type="button"
  role="combobox"
  aria-labelledby="color-label"
  [cngxPopoverTrigger]="pop"
  [haspopup]="'listbox'"
  [controls]="'color-listbox'"
  [cngxListboxTrigger]="lb"
  [popover]="pop"
  (click)="pop.toggle()"
>
  {{ color() ?? 'Choose a color' }}
</button>

<div cngxPopover #pop="cngxPopover" placement="bottom">
  <div cngxListbox id="color-listbox" #lb="cngxListbox" [label]="'Color'" [(value)]="color">
    <cngx-optgroup label="Warm">
      <cngx-option [value]="'red'">Red</cngx-option>
      <cngx-option [value]="'orange'">Orange</cngx-option>
    </cngx-optgroup>
    <cngx-select-divider />
    <cngx-optgroup label="Cold">
      <cngx-option [value]="'blue'">Blue</cngx-option>
    </cngx-optgroup>
  </div>
</div>
```

The static `role="combobox"` lets `CngxListboxTrigger` write `aria-activedescendant` on the button; on a plain `<button>` it writes none. A combobox takes no name from its content, so `aria-labelledby` points at the visible label.

## Elements

| Element | Host / DI wiring | Purpose |
|-|-|-|
| `<cngx-option>` | `CngxOption` host directive + `CNGX_AD_ITEM` | Picker row forwarding `[value]`, `[disabled]`, and `[label]` to the enclosing listbox. |
| `<cngx-optgroup>` | `CngxOptionGroup` host directive | Non-focusable header (`aria-hidden`) grouping child options under `role="group"`. |
| `<cngx-select-divider>` | Standalone element | Visual separator (`role="presentation"`, `aria-hidden="true"`). |
| `<cngx-select-search>` | Injects `CNGX_SELECT_SHELL_SEARCH_HOST` | Shell-only `<input type="search">` syncing `searchTerm` and forwarding navigation keys to the listbox. |

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/declarative/) for inputs, signals, and tokens.
- [`CngxSelectShell`](../select-shell/README.md) for the projection-mode select host.
- Stories: `examples/stories/forms/select/select-shell/` and `examples/stories/forms/select/declarative/assemble-it-yourself.story.ts`.
