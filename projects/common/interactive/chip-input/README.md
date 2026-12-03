# Chip Input

Tag-input behaviour on a native `<input>`. Type, press a separator (default: `Enter` or `,`), the directive emits `(tokenCreated)`. Backspace on an empty input emits `(tokenRemoved)` so the consumer drops the last chip. Pasting text with embedded separators emits one token per non-empty fragment. Optional `[validateToken]` validates each commit as one batch (paste fragments in parallel), keeps the text in the input until the batch settles, and exposes its progress as a `CngxStateful<string>` slot that bridges (`<cngx-toast-on />`, `<cngx-banner-on />`) auto-discover.

The directive does not own the chip list. The consumer holds the array, passes it as `[existingTokens]`, and reacts to the two outputs.

## Import

```ts
import { CngxChipInput } from '@cngx/common/interactive';
```

## Quick start

```ts
import { Component, signal } from '@angular/core';
import { CngxChipInput } from '@cngx/common/interactive';
import { CngxChip } from '@cngx/common/display';

@Component({
  selector: 'app-tag-field',
  standalone: true,
  imports: [CngxChipInput, CngxChip],
  template: `
    <div class="chip-strip">
      @for (token of tokens(); track token) {
        <cngx-chip [removable]="true" (remove)="removeToken(token)">{{ token }}</cngx-chip>
      }
      <input
        cngxChipInput
        placeholder="Type a tag and press Enter"
        [existingTokens]="tokens()"
        (tokenCreated)="addToken($event)"
        (tokenRemoved)="popToken()"
      />
    </div>
  `,
})
export class TagField {
  protected readonly tokens = signal<string[]>(['typescript', 'angular']);

  protected readonly addToken = (value: string): void => {
    this.tokens.update((curr) => [...curr, value]);
  };
  protected readonly popToken = (): void => {
    this.tokens.update((curr) => curr.slice(0, -1));
  };
  protected readonly removeToken = (token: string): void => {
    this.tokens.update((curr) => curr.filter((t) => t !== token));
  };
}
```

## Keyboard interaction

| Key | Input state | Behaviour |
|-|-|-|
| `Enter` (default separator) | non-empty | Commit token(s). Without a validator the input clears at once; with one the text stays until validation settles. |
| `Enter` | empty | Not handled; a surrounding form submits. |
| `,` (default separator) | any | Commit token(s); the `,` never lands in the input. |
| any key in `[separators]` | validating | No-op (prevented). |
| `Backspace` | empty | Emit `tokenRemoved` once; a held key (`repeat`) does not remove more chips. |
| `Backspace` | non-empty | Default browser deletion. |
| Paste with embedded separator chars | idle | Spliced in at the caret, then the whole value is split on the single-char separators and committed. `red,` becomes `red`. |
| Paste without separator chars | n/a | Default paste; input value populates so the user can edit before committing. |
| any key | IME composition, `readonly`, `disabled` | Ignored. |

A commit splits on the single-char separators, trims each fragment (`[trimWhitespace]`), and drops empty fragments and duplicates (inside the batch and against `[existingTokens]`, unless `[allowDuplicates]`).

## Validation slot

The directive provides `CNGX_STATEFUL` via `useExisting`. Its `state.status()` follows `idle -> pending -> success | error` per batch: one keyboard commit or one separator paste. Host attributes mirror that signal:

| State | Host attribute |
|-|-|
| `pending` | `aria-busy="true"` |
| `error` | `aria-invalid="true"`, plus `aria-errormessage` when `[errorMessageId]` is bound |
| `idle` / `success` | neither attribute set |

Drop a bridge next to the input and it picks up the slot through DI:

```html
<input
  cngxChipInput
  [validateToken]="validateTag"
  (tokenCreated)="addTag($event)"
/>
<cngx-toast-on />
```

Batch contract:

- The text stays in the input until every fragment of the batch has settled. A separator key while pending does nothing.
- Paste fragments validate in parallel. Every success emits `tokenCreated`; every rejection emits `validationError`. Rejected fragments go back into the input, joined by the first separator, and the status ends in `error`.
- The resolved value is checked for duplicates again: a validator that maps `TypeScript` to an existing `typescript` emits nothing. A batch whose results were all dropped this way settles to `idle`.
- Typing (any `input` event) cancels a pending batch and resets the status to `idle`. Switching `[validateToken]` mid-batch drops the batch when its next result arrives; until then the status stays `pending`, and typing still cancels at once. Destroying the host unsubscribes the pending validation.

## Accessibility

- Place the `<input>` inside a `<label>`, or pair it with a `<label for>` / `aria-label` / `aria-labelledby` like any other native input. The directive does not synthesise a label.
- `aria-busy` and `aria-invalid` are computed from the validation slot. Bind `[errorMessageId]` to the id of a visible message element that stays in the DOM; the input references it through `aria-errormessage` only while the status is `error`.
- Backspace-to-remove is silent by default. When chip removal needs to be announced, route `(tokenRemoved)` through an `aria-live` region in the consumer (or use a bridge like `<cngx-toast-on />` keyed off the consumer's state change).
- Chips themselves carry their own ARIA via `CngxChip` / `CngxChipGroup`. The directive only owns the input.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/chip-input/) for the full signature and the `CngxStateful` slot type.
- Stories: `examples/stories/common/interactive/chip/input/`.
- `CngxChip` (`@cngx/common/display`) for the chip atom that renders each token.
- `CngxChipGroup` / `CngxMultiChipGroup` (`@cngx/common/interactive`) when the chip strip needs roving tabindex and group-level keyboard semantics.
