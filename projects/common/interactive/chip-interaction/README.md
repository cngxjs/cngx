# Chip Interaction

Behavioural sibling of `CngxChip`. The display atom in `@cngx/common/display` paints the pill; `CngxChipInteraction` adds the `role="checkbox"` selection semantics, keyboard handling, and remove dispatch on top of that same element. The two split cleanly: `<cngx-chip>` knows nothing about selection, `[cngxChipInteraction]` knows nothing about the visual. Stays standalone (does not need a chip-group ancestor); for chips inside a group use `[cngxChipInGroup]` instead.

## Import

```ts
import { CngxChipInteraction } from '@cngx/common/interactive';
import { CngxChip } from '@cngx/common/display';
```

## Quick start

```html
<cngx-chip
  cngxChipInteraction
  [value]="'red'"
  [(selected)]="redOn"
  [removable]="true"
  (removeRequest)="dropTag('red')"
>Red</cngx-chip>

<p>redOn: {{ redOn() }}</p>
```

Click, Space, or Enter toggles `selected`. Backspace or Delete fires `(removeRequest)`. The chip's own close button is a pointer affordance here (`tabindex="-1"`, `aria-hidden="true"`; the chip announces `aria-keyshortcuts="Delete Backspace"` instead): a click on it fires `(remove)` from `<cngx-chip>` and never toggles `selected`.

## Keyboard interaction

| Key | Action |
|-|-|
| `Click` | Toggle `selected`. A click on the chip's close button only fires `(remove)`: the chip marks it handled. |
| `Space` | Toggle `selected`. `preventDefault` to suppress page scroll. |
| `Enter` | Toggle `selected`. |
| `Backspace` | Emit `(removeRequest)`. |
| `Delete` | Emit `(removeRequest)`. |

All handlers no-op while `disabled()` is true. Space and Enter from a focused descendant, and on a native `<button cngxChipInteraction>` host, are left alone. The close button stays silent while the chip is disabled or the control of a readonly field.

## Accessibility

The host carries `role="checkbox"` plus a reactive ARIA set computed from inputs:

| Input state | Host attributes |
|-|-|
| `selected()` true | `aria-checked="true"`, class `cngx-chip-interaction--selected` |
| `selected()` false | `aria-checked="false"` |
| `disabled()` true, or the field is disabled | `aria-disabled="true"`, `tabindex="-1"` |
| control of a readonly `cngx-form-field` | `aria-readonly="true"` |
| `invalid()` or aggregated error | `aria-invalid="true"` |
| `errorMessageId` set | `aria-errormessage="<id>"` |
| `errorMessageId` unset, control of a `cngx-form-field` showing its error | `aria-errormessage="<field-error-id>"` |
| `disabled` and `disabledReason` set | `aria-describedby` points at an always-in-DOM span inside the host carrying the reason |
| otherwise, `cngxDescribedBy` set | `aria-describedby="<consumer-id>"` |
| control of a `cngx-form-field` | `aria-labelledby="<field-label-id> <chip-label-id>"`; the field's description ids come first in `aria-describedby` |
| control of a required `cngx-form-field` | `aria-required="true"` |
| consumer `id` (attribute or `[id]`) | kept on the host and reported to the form field as the control id; unset or empty uses the generated `cngx-chip-` id |

The disabled-reason span is created via `Renderer2` in the constructor and removed in the `DestroyRef` hook, so the description id is stable across renders and never leaks across re-instantiations. Focus tracking is exposed via `focused()` (signal). On focus loss the directive calls `markAsTouched()` on the optional `CNGX_FORM_FIELD_HOST` so error reveal flows align with the rest of the forms stack.

Dev-mode guard: if `[cngxChipInteraction]` is mounted inside a `<cngx-chip-group>` or `<cngx-multi-chip-group>`, the constructor throws after the next render with a message pointing at `[cngxChipInGroup]`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/chip-interaction/) for the full signal surface, tokens, and host bindings.
- Stories: `examples/stories/common/interactive/chip/interaction/`.
- `CngxChip` (`@cngx/common/display`) - the presentation atom this directive composes onto.
- `CngxChipInGroup` - the group-aware sibling; derives `selected` from the parent controller as a `computed()`.
- `CngxChipGroup`, `CngxMultiChipGroup` - single- and multi-selection group hosts.
