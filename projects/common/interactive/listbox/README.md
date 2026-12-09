# Listbox

Low-level listbox primitive: option list with single/multi selection, optional search filter, optional dropdown trigger. The select family in `@cngx/forms/select` (`CngxSelect`, `CngxMultiSelect`, `CngxCombobox`, `CngxTypeahead`, `CngxTreeSelect`, `CngxReorderableMultiSelect`) is built on top of it. Use directly when a composite-select would be overkill; use the select family when forms wiring, error rendering, async commit, or template slots are needed. Forms-agnostic by design - no `@angular/forms` import.

## Import

```ts
import {
  CngxListbox,
  CngxOption,
  CngxOptionGroup,
  CngxListboxSearch,
  CngxListboxTrigger,
} from '@cngx/common/interactive';
```

## Quick start

```html
<!-- Single select, content-projected options -->
<div cngxListbox [label]="'Fruit'" tabindex="0" [(value)]="fruit">
  <div cngxOption value="apple">Apple</div>
  <div cngxOption value="banana">Banana</div>
  <div cngxOption value="cherry" [disabled]="true">Cherry</div>
</div>

<!-- Multi select with grouping -->
<div cngxListbox [label]="'Food'" [multiple]="true" tabindex="0" [(selectedValues)]="food">
  <div cngxOptionGroup [label]="'Fruits'">
    <div cngxOption value="apple">Apple</div>
    <div cngxOption value="banana">Banana</div>
  </div>
  <div cngxOptionGroup [label]="'Vegetables'">
    <div cngxOption value="carrot">Carrot</div>
  </div>
</div>

<!-- Search-filtered listbox -->
<input cngxListboxSearch type="search" aria-label="Filter" #search="cngxListboxSearch" />
<div cngxListbox [label]="'Commands'" [cngxSearchRef]="search" tabindex="0">
  @for (cmd of commands(); track cmd.value) {
    <div cngxOption [value]="cmd.value" [label]="cmd.label">{{ cmd.label }}</div>
  }
</div>

<!-- Dropdown trigger + popover -->
<span id="color-label">Color</span>
<button
  type="button"
  role="combobox"
  aria-labelledby="color-label"
  [cngxListboxTrigger]="lb"
  [cngxPopoverTrigger]="pop"
  [haspopup]="'listbox'"
  [controls]="'color-listbox'"
  [popover]="pop"
  (click)="pop.toggle()"
>
  {{ lb.selectedLabel() ?? 'Choose' }}
</button>
<div cngxPopover #pop="cngxPopover" [closeOnOutsideClick]="true">
  <div cngxListbox id="color-listbox" [label]="'Color'" tabindex="0" #lb="cngxListbox">
    <div cngxOption value="red">Red</div>
    <div cngxOption value="green">Green</div>
  </div>
</div>
```

In the dropdown, `CngxPopoverTrigger` writes `aria-haspopup`, `aria-expanded` and `aria-controls` on the button; `CngxListboxTrigger` writes none of them. The `role="combobox"` lets the trigger name the highlighted option in `aria-activedescendant`, and because a combobox takes no name from its content, `aria-labelledby` points at the visible label. Import `CngxPopover` and `CngxPopoverTrigger` from `@cngx/common/popover`.

`value` and `selectedValues` are `model()` signals - one-way `[value]`, output `(valueChange)`, and two-way `[(value)]` all work. Selection wins via `compareWith` (default `Object.is`); the same comparator reaches the host `CngxActiveDescendant`, so re-fetched options keep the highlight.

## Composable parts

| Directive | Selector | Role |
|-|-|-|
| `CngxListbox<T>` | `[cngxListbox]` | Container. Owns `value` / `selectedValues`, drives `aria-selected` / `aria-multiselectable`, hosts `CngxActiveDescendant` for roving navigation and typeahead. |
| `CngxOption` | `[cngxOption]` | Single selectable row. Renders `role="option"`, stable `id` for `aria-activedescendant`, click and hover handlers (hover counts once the pointer moved after the option appeared and after the last key press). Label resolves from `[label]` input or the current trimmed text (re-read while no `[label]` is bound). |
| `CngxOptionGroup` | `[cngxOptionGroup]` | Visual + semantic grouping under `role="group"`. Children stay flat in the AD item list - groups are presentational. Nested groups dev-warn. |
| `CngxListboxSearch` | `input[cngxListboxSearch]` | Search input. Hosts `CngxSearch` for debounce + term tracking; exposes `term` and `matchFn`. Bind via `[cngxSearchRef]` on the listbox - orthogonal composition, no ancestor injection. Forwards no keys to the listbox (see Accessibility). |
| `CngxListboxTrigger<T>` | `[cngxListboxTrigger]` | Trigger atom. Pairs a focusable element with a listbox and a popover via explicit template refs. Owns the keyboard model (open/close, navigate, activate, focus return). Fires `backspaceOnEmpty` for tag-input deletion when co-located with a `CngxListboxSearch`. |

## Listbox inputs

Besides `value`, `selectedValues`, `multiple`, `compareWith`, `label` and `cngxSearchRef`:

| Input | What it does |
|-|-|
| `disabled` | `model<boolean>`. Activation and the selection methods (`select`, `deselect`, `toggle`, `clear`, `selectAll`) write nothing; the host and every option carry `aria-disabled="true"`. Keyboard navigation stays live. |
| `readonly` | `model<boolean>`. Same write block as `disabled`, the host carries `aria-readonly="true"`; options can still be browsed. |
| `externalActivation` | When `true`, the listbox stops writing its own `value` / `selectedValues` on activation, so a consumer (an async `[commitAction]` in the select family) is the single writer and can snapshot the pre-pick value. |
| `explicitOptions` | An explicit `CngxOption` list that wins over content projection, for composites that project options one layer up. |

`selectAll()` adds every enabled option and keeps what is already selected, including disabled options and values no rendered option carries.

## DI host tokens

Four tokens decouple the option from its surroundings so consumers can build custom container variants without re-implementing `CngxOption`. The option injects the three host tokens with `optional: true`, so standalone use needs none of them; `CNGX_OPTION_CONTAINER` is provided by the option and the group themselves.

| Token | What it lets a host override |
|-|-|
| `CNGX_OPTION_CONTAINER` | The hierarchy contract. `CngxOption` and `CngxOptionGroup` both register here with a `kind` discriminator. Hierarchy-aware projection roots query this token to walk direct children in DOM order without importing the directive classes. |
| `CNGX_OPTION_STATUS_HOST` | Per-option infrastructure status (commit pending spinner, commit error glyph). Pull-based: the host returns `Signal<CngxOptionStatus \| null>` for a value; `CngxOption` renders the template in a reserved internal slot and reflects `[attr.data-status]`. |
| `CNGX_OPTION_FILTER_HOST` | Per-option `hidden` visibility driven by a host-owned `searchTerm` signal and a host-owned `matches` policy. Empty term short-circuits to "show everything". Lets a parent filter without the option knowing how matching is decided. |
| `CNGX_OPTION_INTERACTION_HOST` | Fallback highlight + activate routing for content-projected options whose own `inject(CngxActiveDescendant)` returns `null` (their element-injector anchors in the consumer view, outside the shell's AD). Surface is `activeId` / `activate` / `highlight`. |

`CngxOption` and `CngxOptionGroup` provide `CNGX_OPTION_CONTAINER` themselves. The select-family shell in `@cngx/forms/select` provides the other three on itself and is the reference implementation.

## Accessibility

`CngxListbox` carries `role="listbox"`, `aria-label` (required), and `aria-multiselectable` when `[multiple]="true"`. The host directive `CngxActiveDescendant` drives `aria-activedescendant` from the currently highlighted option's stable `id`.

`CngxOption` carries `role="option"`, `aria-selected`, and `aria-disabled` (set when the option or its listbox is disabled) - all reactive `computed()` host bindings. Hidden options reflect both `[class.cngx-option--hidden]` and the native `[attr.hidden]` so AT skip them.

Keyboard model on a focused `cngxListbox`:

| Key | Action |
|-|-|
| `ArrowDown` / `ArrowUp` | Move highlight, skipping disabled. |
| `Home` / `End` | Highlight first / last enabled. |
| `Enter` / `Space` | Activate the highlighted option (selects in single mode, toggles in multi). |
| Printable chars | Typeahead jump to next matching label. |

Keyboard model on a focused `cngxListboxTrigger`:

| State | Key | Action |
|-|-|-|
| closed | `Enter` / `Space` / `ArrowDown` | Button trigger: open and highlight the selected option, or the first enabled one while nothing is selected. |
| closed | `ArrowDown` | Input trigger (co-hosted `CngxListboxSearch`): open and highlight the first option. `Space` types into the input and a closed `Enter` is left to the form (implicit submit). |
| closed | `ArrowUp` | Open. A button trigger highlights the selected option, or the last enabled one while nothing is selected; an input trigger highlights the last. |
| closed | `Alt+ArrowDown` | Open without moving the highlight. |
| open | `ArrowDown` / `ArrowUp` / `Home` / `End` | Delegate to AD. |
| open | `Enter` / `Space` | Activate; close if `closeOnSelect()` (default `true`). |
| open | `Alt+ArrowUp` | Close. |
| any | `Escape` | Close and restore focus to trigger. |

A click that opens a button trigger highlights the selected option too. While `closeOnSelect()` holds, every pick closes the panel, a pointer or touch pick as well as `Enter` and `Space`; a pick on a disabled or readonly listbox writes nothing and keeps the panel open.

The trigger keeps DOM focus. It writes `aria-activedescendant` only when its host carries a static `role="combobox"` (the active option id while open, no attribute while closed); a plain `<button>` never carries it, and the trigger writes no role itself.

On a blocked trigger (native `disabled`, `aria-disabled="true"`, or a co-hosted cngx button reporting `disabled`) no key opens the panel and `backspaceOnEmpty` does not fire; a cngx button that becomes disabled while the panel is open closes it. A `(click)` toggle on a plain button is yours to guard; a `cngxButton` host swallows that click itself.

When the trigger element is itself an `<input cngxListboxSearch cngxListboxTrigger>`, printable-character typeahead is suppressed so keystrokes reach the native input value and the debounced search term updates.

A separate `CngxListboxSearch` input forwards no keys to the listbox: arrows and `Enter` stay text-editing keys there, and keyboard users Tab to the listbox to navigate and pick. For arrows from the input, co-host the trigger on it (`input[cngxListboxSearch][cngxListboxTrigger]`) or use the `CngxCommandPalette` organism from `@cngx/ui/command-palette`.

`Backspace` on an empty input fires `(backspaceOnEmpty)` on the trigger - the tag-input "delete trailing chip" path lives at the trigger so consumers wire a single subscription.

Options never take DOM focus. A mouse press on an option cancels the focus move of `mousedown`, so a trigger, a combobox input or a search input keeps focus through the pick and does not see a blur. A listbox that is its own tab stop (`tabindex="0"`) is focused by the press when focus is elsewhere, so arrow keys work right after a click. Focusable content inside an option does not receive focus from a click.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/listbox/) for inputs, outputs, signals, and tokens.
- Stories:
  - `examples/stories/common/interactive/listbox/`
  - `examples/stories/common/interactive/option/`
- High-level consumer: the `CngxSelect` family in `@cngx/forms/select` (`CngxSelect`, `CngxMultiSelect`, `CngxCombobox`, `CngxTypeahead`, `CngxTreeSelect`, `CngxReorderableMultiSelect`) - all six composites share the listbox primitive and implement the host tokens above.
