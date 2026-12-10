# Toggle

Binary on-off switch with `role="switch"` semantics and a Signal-Forms-ready contract. Reach for `CngxToggle` when the control represents the state of one thing (notifications on, dark mode on, feature flag on) and the change takes effect immediately; reach for `CngxCheckbox` when the control selects something for a later action (one item in a list, an option in a form to be submitted).

## Import

```ts
import { CngxToggle } from '@cngx/common/interactive';
```

## Quick start

Two-way bind a signal, get the switch skin and the keyboard contract for free:

```html
<cngx-toggle [(value)]="notifications">Receive e-mail notifications</cngx-toggle>
```

```ts
protected readonly notifications = signal(false);
```

Disabled with a reason that AT can announce:

```html
<div
  cngxToggle
  [(value)]="dark"
  [disabled]="systemPreferenceLocked()"
  disabledReason="Locked by your OS preference"
>Dark mode</div>
```

Inside a Signal-Forms field, drop the atom into `<cngx-form-field>` and bind the `Field`:

```html
<cngx-form-field [field]="form.acceptsMarketing">
  <cngx-toggle>Send me product updates</cngx-toggle>
</cngx-form-field>
```

No value binding needed; see [Binding an atom](../../../forms/field/README.md#binding-an-atom).

## Selector duality

Two selectors, same component:

- `<cngx-toggle>` as element: renders the track + thumb skin and projects label content via `<ng-content>`.
- `[cngxToggle]` as attribute: renders the same track, thumb and label markup on a host element you choose, for example a `div` in a settings row. The skin comes along; only the host element changes.

Both forms emit `role="switch"`. On a native `<button cngxToggle>` the browser turns Space and Enter into a click, and that click is the only activation: the key handler leaves a button host alone. Give a button host `type="button"`: inside a `<form>` an untyped button submits on that click. A `<button>` host also keeps the browser's button padding, border and background, which the toggle does not reset; prefer a `<div>` or `<span>` host, or reset them in your own styles.

## API

Selector: `cngx-toggle, [cngxToggle]`.

| Input | Type | Default | Notes |
|-|-|-|-|
| `value` | `boolean` | `false` | `model()`, two-way bindable. Reflected as `aria-checked`. |
| `disabled` | `boolean` | `false` | `model()`, so a forms bridge can write it. ORed with the field's disabled state. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; ORed with the field-host / aggregator error state for `aria-invalid`. |
| `errorMessageId` | `string \| null` | `null` | Emitted as `aria-errormessage`; falls back to the field's error id. |
| `disabledReason` | `string` | `''` | SR-only text, referenced by `aria-describedby` only while disabled and non-empty. |
| `labelPosition` | `'before' \| 'after'` | `'after'` | `'before'` puts the label ahead of the track (`cngx-toggle--label-before`). |
| `thumbGlyph` | `TemplateRef<void> \| null` | `null` | Template rendered inside the thumb, for example an icon. |

## Accessibility

- Host carries `role="switch"`, `aria-checked` is `"true"` / `"false"` (never absent, never `"mixed"`).
- Disabled renders as `aria-disabled` and an activation guard that swallows the click. With a `disabledReason` the switch stays a tab stop so the reason is reachable by keyboard; without one it drops to `tabindex="-1"` and leaves the tab sequence, staying in the AT tree.
- Click, Space, and Enter all flip `value`. On a non-button host Space and Enter cancel the key's default, also while disabled, so the page does not scroll and forms do not submit; holding the key does not flip again, and a key from a focused element inside the label is left to that element. On a `<button>` host the native click is the only activation.
- `disabledReason` is rendered into a permanently-present SR-only span. The host's `aria-describedby` only points at it while the switch is disabled and the reason is non-empty, so AT never announces an empty or stale description (Pillar 2).
- `aria-invalid` and `aria-errormessage` are wired to the field-host / aggregator cascade: inside `<cngx-form-field>` the presenter governs visibility, outside form-field but inside `<cngxErrorAggregator>` the aggregator wins, outside both the atom paints no error skin.
- Label association: wrap the text inside the element form, or pair the directive form with a sibling `<label [attr.for]="toggle.id()">` using the exposed `id` signal.
- Focus-out marks the field-host as touched, so blur-based reveal strategies work without extra wiring.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/toggle/) for the full input / output / token surface.
- Stories: `examples/stories/common/interactive/toggle/`.
- `CngxCheckbox` for selection semantics inside a list or form (tri-state capable, no `role="switch"`).
- `CngxButtonToggle` and `CngxButtonToggleGroup` for grouped exclusive (radio-like) or multi selection rendered as a button bar.
