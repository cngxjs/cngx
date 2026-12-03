# Button Toggle

Segmented controls on native `<button>` elements. `CngxButtonToggleGroup` selects one value,
`CngxButtonMultiToggleGroup` selects any number. Both take the same `cngxButtonToggle` leaf, which
reads its mode from the group it sits in. There is no `[multiple]` flag: the group you write in the
template is the mode.

Which control? A toggle group fits two to five options that stay visible. For longer lists use a
select, for commands use a menu or a `cngxButtonGroup` of plain buttons. The full decision table is
in [Choosing a Trigger](../../../../core-concepts/choosing-a-trigger.md).

## Import

```ts
import {
  CngxButtonToggleGroup,
  CngxButtonMultiToggleGroup,
  CngxButtonToggle,
} from '@cngx/common/interactive';
```

## Quick start

Single selection:

```html
<cngx-button-toggle-group label="Layout" [(value)]="view">
  <button cngxButtonToggle value="grid">Grid</button>
  <button cngxButtonToggle value="list">List</button>
  <button cngxButtonToggle value="table">Table</button>
</cngx-button-toggle-group>
```

Multi selection:

```html
<cngx-button-multi-toggle-group label="Filters" [(selectedValues)]="filters">
  <button cngxButtonToggle value="open">Open</button>
  <button cngxButtonToggle value="closed">Closed</button>
  <button cngxButtonToggle value="archived">Archived</button>
</cngx-button-multi-toggle-group>
```

## Single vs multi

| | `CngxButtonToggleGroup` | `CngxButtonMultiToggleGroup` |
|-|-|-|
| Binding | `[(value)]`, `T \| undefined` | `[(selectedValues)]`, `T[]` |
| Group role | `radiogroup` | `toolbar` |
| Toggle semantics | `role="radio"`, `aria-checked` | native button, `aria-pressed` |
| Arrow keys, Home, End | move focus and select | move focus only |
| Click, Space, Enter | select | add or remove |
| Value match | `===` | key from `keyFn` |

The multi group also has a `value` property. It is the same model under a second name, for code
that reads the group through `CNGX_CONTROL_VALUE`. It is not an input: bind `[(selectedValues)]`.

For object values, pass `[keyFn]="byId"` (for example `(v) => v.id`) to the multi group, so a
re-fetched object with the same id still counts as selected.

A `cngxButtonToggle` needs exactly one of the two groups above it. Outside both it throws
[`CNGX1053`](../../../../core-concepts/error-codes/cngx1053.md), under both
[`CNGX1052`](../../../../core-concepts/error-codes/cngx1052.md).

## Keyboard

Both groups carry `CngxRovingTabindex`, so the group is one tab stop. In the single group the arrow
axis is fixed to `'both'` (APG radio group, like `CngxRadioGroup`): all four arrow keys navigate,
and `orientation` sets `aria-orientation` and the layout only. In the multi group (`role="toolbar"`)
`orientation` sets the arrow axis and `aria-orientation`. Navigation wraps at the ends and follows
the writing direction for Left and Right.

In the single group arrow, Home and End focus selects; focus from Tab or `focus()` does not.
In the single group Tab enters on the selected toggle (it marks itself as the `CNGX_ROVING_ANCHOR`);
the multi group keeps the tab stop on the last focused toggle.

Space and Enter activate through the click the native button synthesizes, so a `(click)` on a
toggle fires for keyboard too. Reading changes from the group's model stays the recommended path.

## Accessibility

- Name the group with `label` or `labelledBy`. Inside a `cngx-form-field` with neither set, the
  field label names it.
- `disabled`, `invalid` and `errorMessageId` land on the host as `aria-disabled`, `aria-invalid`
  and `aria-errormessage`. `aria-invalid` also turns on while the surrounding field or
  `CngxErrorAggregator` shows an error.
- `aria-busy` is set while `state` reports `loading`. With `state` unbound, the nearest
  `CNGX_STATEFUL` producer counts.
- `required` exists on the single group only and only sets `aria-required`. Validation belongs to
  the form. The multi group's `role="toolbar"` does not support `aria-required`, so it has no
  `required` input.
- Disabled toggles render `aria-disabled`, stay focusable and swallow activation. Arrow keys skip
  a toggle disabled by its own `disabled` but reach one disabled by the group, so its
  `[cngxDescribedBy]` reason (render it yourself and pass its id) is announced.
- A checked toggle shows a check before its label, so the selection does not rest on the fill
  colour alone. The check is `aria-hidden`; `aria-checked` / `aria-pressed` carry the state and
  the name stays the label. The segment grows by the check and `--cngx-button-toggle-gap` while
  checked. To drop it, add `.cngx-button-toggle__indicator { display: none }` to your app CSS.

## Forms

`<cngx-form-field [field]="f.view">` takes both groups without a value binding; see
[Binding an atom](../../../forms/field/README.md#binding-an-atom). With Reactive Forms, put `formControlName` on the group and import
`CngxFormBridge` from `@cngx/forms/controls` ([README](../../../forms/controls/README.md)).

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/button-toggle/) for inputs, outputs and the token contracts.
- Stories: `examples/stories/common/interactive/button-toggle/group/` and
  `examples/stories/common/interactive/button-toggle/multi-group/`.
- `CngxToggle` for a single on/off switch without a group.
