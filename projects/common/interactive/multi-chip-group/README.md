# Multi Chip Group

Multi-select chip group. Owns `selectedValues = model<T[]>([])` as the canonical multi-value source, renders `role="listbox" aria-multiselectable="true"`, and exposes the parent contract via `CNGX_CHIP_GROUP_HOST` so projected `<cngx-chip cngxChipInGroup>` leaves connect without ancestor injection. Mode is static: pick this molecule when chips toggle independently, pick the single-select sibling `CngxChipGroup` when exactly one value wins. No runtime `[selectionMode]` flag.

## Import

```ts
import { CngxMultiChipGroup, CngxChipInGroup } from '@cngx/common/interactive';
import { CngxChip } from '@cngx/common/display';
```

## Quick start

```html
<cngx-multi-chip-group label="Tags" [(selectedValues)]="tags">
  @for (tag of options(); track tag) {
    <cngx-chip cngxChipInGroup [value]="tag">{{ tag }}</cngx-chip>
  }
</cngx-multi-chip-group>
```

```ts
protected readonly options = signal(['urgent', 'review', 'blocker', 'follow-up']);
protected readonly tags = signal<string[]>(['urgent']);
```

For object-valued options where array references are unstable, pass `[keyFn]`:

```html
<cngx-multi-chip-group [(selectedValues)]="picked" [keyFn]="byId">
  @for (user of users(); track user.id) {
    <cngx-chip cngxChipInGroup [value]="user">{{ user.name }}</cngx-chip>
  }
</cngx-multi-chip-group>
```

```ts
protected readonly byId = (u: User) => u.id;
```

Membership is then tracked by stable key, not identity.

## Inputs

| Input | Type | Default | Notes |
|-|-|-|-|
| `selectedValues` | `T[]` | `[]` | `model()`, two-way bindable; `value` is an alias of the same model. Membership compared by `keyFn`. |
| `disabled` | `boolean` | `false` | `model()`. Blocks `toggle` and `remove`; cascades to every projected leaf. |
| `required` | `boolean` | `false` | `model()`. Sets `aria-required="true"`; the group does not validate. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; sets `aria-invalid="true"`. |
| `errorMessageId` | `string \| null` | `null` | Emitted as `aria-errormessage`; AT reads it only while `aria-invalid` is set. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Layout and arrow-key axis; reflected as `aria-orientation`. |
| `label` | `string \| undefined` | `undefined` | Written to `aria-label`; drops the automatic field-label reference. |
| `labelledBy` | `string \| undefined` | `undefined` | Explicit `aria-labelledby`; wins over the field label. |
| `state` | `CngxAsyncState<unknown> \| undefined` | `undefined` | Drives `aria-busy` while `status()` is `'loading'`; falls back to an ancestor `CNGX_STATEFUL`. |
| `keyFn` | `(value: T) => unknown` | identity | Membership key for object values. |

Read-only signals: `selectedCount` (number of selected values) and `empty` (nothing selected).

## Forms integration

Drops into `<cngx-form-field [field]="f.tags">` without a value binding; see [Binding an atom](../../../forms/field/README.md#binding-an-atom). Reactive Forms bind via `adaptFormControl`.

## Accessibility

- Host emits `role="listbox"` plus `aria-multiselectable="true"` and `aria-orientation`. Chips emit `role="option"` and derive `aria-selected` from `parent.isSelected(value)` via `CngxChipInGroup`, never from local state.
- Keyboard navigation comes from `CngxRovingTabindex` composed as a host directive. Arrow keys move focus across chips. Tab enters on the first selected chip, else the active one; only that chip carries `tabindex="0"`.
- Activation: Space and Enter call `parent.toggle(value)`. Independent toggle, no group-wide reset, no radio semantics.
- Removal: Delete and Backspace deselect the focused chip (`parent.remove(value)`). A selection group does not support `[removable]` chips: a chip in a group has no remove button, and `[removable]` warns [`CNGX1087`](../../../../core-concepts/error-codes/cngx1087.md) in dev mode.
- `aria-busy` is a `computed()` from `state.status() === 'loading'`. AT announces the busy moment without consumer wiring.
- `aria-disabled`, `aria-required`, `aria-invalid`, `aria-errormessage` track their inputs reactively. Inside a `cngx-form-field` whose control the group is, the field adds `aria-labelledby` (its label, unless `label` or `labelledBy` is set), `aria-describedby`, `aria-readonly` for a readonly field and `aria-required` for a required one. `errorMessageId` may be emitted unconditionally; AT ignores it when `aria-invalid` is absent or `"false"`.
- Limit: a disabled group does not skip its chips in roving. Arrow keys still move focus through them; every toggle and remove pathway stays blocked.
- Removing the focused chip moves focus to the next chip (the previous one at the end).

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/multi-chip-group/) for inputs, outputs, and host bindings.
- Stories: `examples/stories/common/interactive/chip/multi-group/`.
- `CngxChipGroup`: single-select sibling. Same `CNGX_CHIP_GROUP_HOST` contract, `selected = model<T | undefined>`.
- `CngxChipInGroup`: leaf directive that wires `role="option"`, defers selection mutations to the group, and composes `CngxRovingItem` for roving tabindex.
- `CngxChipInteraction`: standalone interactive chip for chips that are not inside a group.
