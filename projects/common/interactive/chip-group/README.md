# Chip Group

Single-select chip group molecule. Owns `selected = model<T | undefined>()` as the canonical source, exposes the parent contract through `CNGX_CHIP_GROUP_HOST`, and renders a `role="listbox"` with roving tabindex. Projected `<cngx-chip cngxChipInGroup>` leaves derive `aria-selected` from the group; they never hold their own selection state. For multi-pick semantics use the sibling `CngxMultiChipGroup` instead. Mode is static: pick the right group at template time; there is no `[selectionMode]` flag.

## Import

```ts
import { CngxChipGroup, CngxChipInGroup } from '@cngx/common/interactive';
import { CngxChip } from '@cngx/common/display';
```

## Quick start

```html
<cngx-chip-group label="T-shirt size" [(selected)]="size">
  <cngx-chip cngxChipInGroup [value]="'sm'">Small</cngx-chip>
  <cngx-chip cngxChipInGroup [value]="'md'">Medium</cngx-chip>
  <cngx-chip cngxChipInGroup [value]="'lg'">Large</cngx-chip>
</cngx-chip-group>
```

Re-clicking the active chip clears the selection (single-mode toggle off). `value` is a structural alias of `selected`, so binding either works.

## Accessibility

The host carries the listbox semantics; the leaves carry the options.

| Surface | Attributes |
|-|-|
| `<cngx-chip-group>` | `role="listbox"`, `aria-orientation`, `aria-label`, `aria-labelledby`, `aria-disabled`, `aria-readonly`, `aria-required`, `aria-invalid`, `aria-errormessage`, `aria-describedby`, `aria-busy` |
| `<cngx-chip cngxChipInGroup>` | `role="option"`, `aria-selected`, `aria-disabled`, `aria-describedby` |

Inside a `cngx-form-field` whose control the group is, the field supplies `aria-labelledby` (its label, unless `label` or `labelledBy` is set), `aria-describedby` (its description ids), `aria-readonly` for a readonly field, `aria-required` for a required one, and `aria-errormessage` while it shows its error and `errorMessageId` is unset.

Keyboard contract (composed `CngxRovingTabindex` + `CngxRovingItem`):

| Key | Action |
|-|-|
| Arrow keys | Move roving focus across chips. Per-chip `[disabled]` leaves are skipped. |
| Space / Enter | `parent.toggle(value())` on the focused chip. |
| Delete / Backspace | `parent.remove(value())` on the focused chip. |
| Tab | Enters on the selected chip, else on the active one; the next Tab leaves the group. |

Limit: a disabled group does not skip its chips in roving. Arrow keys still move focus through them; selection and removal stay blocked. Group-level `[disabled]` cannot reach `CngxRovingItem.disabled`, a read-only host-directive input.

`aria-busy` is a `computed()` off `state()?.status()`. `[state]` drives `aria-busy` only; there are no skeleton, empty or error slots.

## Inputs

| Input | Type | Default | Notes |
|-|-|-|-|
| `selected` | `T \| undefined` | `undefined` | `model()`, two-way bindable; `value` is an alias of the same model. Clicking the selected chip clears it. |
| `disabled` | `boolean` | `false` | `model()`. Blocks `toggle` and `remove`; cascades to every projected leaf. |
| `required` | `boolean` | `false` | `model()`. Sets `aria-required="true"`; the group does not validate. |
| `invalid` | `boolean` | `false` | `model()`. Bridge-writable; sets `aria-invalid="true"`. |
| `errorMessageId` | `string \| null` | `null` | Emitted as `aria-errormessage`; AT reads it only while `aria-invalid` is set. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Layout and arrow-key axis; reflected as `aria-orientation`. |
| `label` | `string \| undefined` | `undefined` | Written to `aria-label`; drops the automatic field-label reference. |
| `labelledBy` | `string \| undefined` | `undefined` | Explicit `aria-labelledby`; wins over the field label. |
| `state` | `CngxAsyncState<unknown> \| undefined` | `undefined` | Drives `aria-busy` while `status()` is `'loading'`; falls back to an ancestor `CNGX_STATEFUL`. |

## DI contract: `CNGX_CHIP_GROUP_HOST`

The leaf injects this token (required, not optional) to talk to its parent group. Concrete-class injection is forbidden so the leaf stays decompose-ready and the single + multi groups share one leaf implementation.

```ts
export interface CngxChipGroupHost<T = unknown> {
  isSelected(value: T): boolean;
  toggle(value: T): void;
  remove(value: T): void;
  readonly isDisabled: Signal<boolean>;
  /** The group is the control of a readonly field: leaves keep focus and skip toggle and remove. */
  readonly isReadonly: Signal<boolean>;
}

export const CNGX_CHIP_GROUP_HOST: InjectionToken<CngxChipGroupHost>;
```

Mode (single vs multi) is deliberately absent from the contract. The leaf does not branch on mode; either side of the split satisfies the same shape. A `[cngxChipInGroup]` outside a group throws [`CNGX1068`](../../../../core-concepts/error-codes/cngx1068.md) (a `CngxRuntimeError`) at construction. Standalone interactive chips with no group use `[cngxChipInteraction]`, which provides `CNGX_CONTROL_VALUE` directly and never touches this token.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/chip-group/) for full inputs, outputs, and tokens.
- Stories: `examples/stories/common/interactive/chip/group/`.
- `CngxMultiChipGroup` for multi-pick semantics (sibling of this group).
- `CngxChipInGroup` for the chip-side `role="option"` integration.
- `CngxChipInteraction` for standalone chips outside any group.
