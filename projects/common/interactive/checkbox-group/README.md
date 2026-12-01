# Checkbox Group

Multi-value container that coordinates projected `CngxCheckbox` leaves. Owns the `selectedValues` model, derives the membership flags (`allSelected`, `someSelected`, `noneSelected`, `selectedCount`) consumers need to wire a "select all" master, and provides `CNGX_FORM_FIELD_CONTROL` / `CNGX_CONTROL_VALUE` so it drops into `<cngx-form-field>` and any forms bridge unchanged. Composes `CngxRovingTabindex` as a host directive for arrow-key navigation. No implicit identity injection: leaves are projected, the consumer binds each leaf's `[value]` and `(valueChange)` against `selectedValues`.

## Import

```ts
import { CngxCheckboxGroup, CngxCheckbox } from '@cngx/common/interactive';
```

## Quick start

### Plain group with projected leaves

```html
<cngx-checkbox-group
  label="Notification channels"
  [allValues]="options"
  [(selectedValues)]="picked"
>
  @for (opt of options; track opt) {
    <cngx-checkbox
      [value]="picked().includes(opt)"
      (valueChange)="toggle(opt, $event)"
    >{{ opt }}</cngx-checkbox>
  }
</cngx-checkbox-group>
```

### Select-all master with tri-state

The master binds the group's derived flags. `aria-checked` flips between `true`, `false`, and `"mixed"` as the picked array changes.

```html
<cngx-checkbox
  [value]="group.allSelected()"
  [indeterminate]="group.someSelected()"
  (valueChange)="group.toggleAll()"
>Select all</cngx-checkbox>

<cngx-checkbox-group
  #group="cngxCheckboxGroup"
  label="Notification channels"
  [allValues]="options"
  [(selectedValues)]="picked"
>
  @for (opt of options; track opt) {
    <cngx-checkbox
      [value]="picked().includes(opt)"
      (valueChange)="toggle(opt, $event)"
    >{{ opt }}</cngx-checkbox>
  }
</cngx-checkbox-group>
```

`[allValues]` is the full option pool. Without it, `allSelected` collapses to the vacuous "selectedCount > 0", `someSelected` stays `false` and `toggleAll()` can only clear, not refill. With it, `someSelected` is true while some but not all pool values are selected; values outside the pool do not count.

### Signal Forms

The group is the field's control and needs no value binding (see [Binding an atom](../../../forms/field/README.md#binding-an-atom)). The leaves bind the group, not the field:

```html
<cngx-form-field [field]="form.channels" label="Channels">
  <cngx-checkbox-group [allValues]="options" #g="cngxCheckboxGroup">
    @for (opt of options; track opt) {
      <cngx-checkbox
        [value]="g.selectedValues().includes(opt)"
        (valueChange)="$event ? g.select(opt) : g.deselect(opt)"
      >
        {{ opt }}
      </cngx-checkbox>
    }
  </cngx-checkbox-group>
</cngx-form-field>
```

### Object-typed values

Pass `keyFn` so membership stays stable across re-emissions that produce new array references with the same logical id.

```html
<cngx-checkbox-group
  [allValues]="users"
  [(selectedValues)]="picked"
  [keyFn]="userKey"
>
  ...
</cngx-checkbox-group>
```

```ts
protected readonly userKey = (u: User) => u.id;
```

## API

Selector: `cngx-checkbox-group, [cngxCheckboxGroup]`. `exportAs: 'cngxCheckboxGroup'`. Generic over `T`.

| Input | Type | Default | Notes |
|-|-|-|-|
| `selectedValues` | `T[]` | `[]` | `model()`, two-way bindable; `value` is an alias of the same model. Membership compared by `keyFn`. |
| `disabled` | `boolean` | `false` | `model()`. Blocks `select`, `deselect` and `toggleAll`; cascades to every projected leaf. |
| `required` | `boolean` | `false` | `model()`. Sets `aria-required="true"`; the group does not validate. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; sets `aria-invalid="true"`. |
| `errorMessageId` | `string \| null` | `null` | Emitted as `aria-errormessage` only while `aria-invalid` is set. |
| `orientation` | `'horizontal' \| 'vertical'` | `'vertical'` | Layout and arrow-key axis of the host `CngxRovingTabindex`. |
| `label` | `string \| undefined` | `undefined` | Emitted as `aria-label`. |
| `labelledBy` | `string \| undefined` | `undefined` | Emitted as `aria-labelledby`. Wins over the automatic `cngx-form-field` label reference. |
| `allValues` | `readonly T[] \| undefined` | `undefined` | Option pool behind `allSelected`, `someSelected` and `toggleAll`. |
| `state` | `CngxAsyncState<unknown> \| undefined` | `undefined` | Drives `aria-busy`; falls back to an ancestor `CNGX_STATEFUL`. |
| `keyFn` | `(value: T) => unknown` | identity | Membership key, e.g. `(u) => u.id` for object values. |

Read-only signals: `selectedCount`, `allSelected`, `someSelected`, `noneSelected`, `isDisabled`, `isReadonly`, `errorState`.

## `CNGX_CHECKBOX_GROUP` DI contract

The leaf injects `CNGX_CHECKBOX_GROUP` and gets a `CngxCheckboxGroupContract`. Decompose-ready: replace the group with any implementation of this contract and the leaf keeps its disabled and readonly lock.

```ts
export interface CngxCheckboxGroupContract {
  readonly isDisabled: Signal<boolean>;
  readonly isReadonly: Signal<boolean>;
}
```

## Accessibility

The host carries `role="group"`. Use `label` (or `labelledBy` for a visible heading) to name the group, or wrap with `<cngx-form-field label="...">` and let the field own the label.

Computed ARIA:

| Attribute | Source |
|-|-|
| `role` | static `"group"` |
| `aria-label` | `label()` |
| `aria-labelledby` | `labelledBy()`; without it and without a `label`, the surrounding `cngx-form-field` label |
| `aria-disabled` | `disabled()` or the disabled state of the field the group is the control of |
| `aria-required` | `required()` or the field's required state |
| `aria-invalid` | `invalid()` or `errorState()` (field-host or error-aggregator visibility) |
| `aria-errormessage` | only while `aria-invalid` is set: `errorMessageId()`, else the field's error id |
| `aria-describedby` | the field's description ids |
| `aria-busy` | `state()?.status() === 'loading'`, or an ancestor `CNGX_STATEFUL` when `state` is unbound |

### Roving tabindex

`CngxRovingTabindex` is composed as a host directive. The group exposes one tab stop; arrow keys move focus between projected leaves. `orientation="horizontal"` switches the active axis from up/down to left/right.

### Tri-state master

A master checkbox wired to `[value]="group.allSelected()"` and `[indeterminate]="group.someSelected()"` flips its own `aria-checked` between `true`, `false`, and `"mixed"`. Clicking it calls `group.toggleAll()`, which advances the WAI-ARIA tristate cycle in one step (mixed becomes selected, not back to mixed).

### Disabled cascade

`[disabled]` on the group emits `aria-disabled="true"` and blocks the imperative API. Projected leaves take the group's disabled state: each leaf sets `aria-disabled="true"` and ignores clicks, like radios in a radio group. A `[disabled]` binding on a single leaf still works.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/checkbox-group/) for the full input/output surface and DI tokens.
- Stories: `examples/stories/common/interactive/checkbox/group/`.
- Leaf atom: `CngxCheckbox`.
