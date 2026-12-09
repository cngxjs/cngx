# Chip Input

Tag-input behaviour on a native `<input>`. Type, press a separator (default: `Enter` or `,`), the directive emits `(tokenCreated)`. Backspace on an empty input emits `(tokenRemoved)` so the consumer drops the last chip. Pasting text with embedded separators emits one token per non-empty fragment, skipping a fragment already in the paste or in `[existingTokens]` unless `[allowDuplicates]` is set. Optional `[validateToken]` validates each commit as one batch (paste fragments in parallel), keeps the text in the input until the batch settles, and exposes its progress as a `CngxStateful<string>` slot that a `cngxToastOn` or `cngxBannerOn` bridge on the same `<input>` picks up.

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
        <cngx-chip [removable]="true" (remove)="removeToken(token, tagInputEl)">{{ token }}</cngx-chip>
      }
      <input
        #tagInputEl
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
  protected readonly removeToken = (token: string, input: HTMLInputElement): void => {
    this.tokens.update((curr) => curr.filter((t) => t !== token));
    input.focus();
  };
}
```

## Inputs and outputs

| Name | Type | Default | Description |
|-|-|-|-|
| `separators` | `readonly string[]` | `[',', 'Enter']` | Keys that commit the typed text, compared with `KeyboardEvent.key`. Single-character entries also split committed and pasted text. |
| `allowDuplicates` | `boolean` | `false` | Allow a token that is already in `existingTokens` or already in the batch. |
| `trimWhitespace` | `boolean` | `true` | Trim each token before it is checked and emitted. |
| `existingTokens` | `readonly string[]` | `[]` | The consumer's chip texts, read for the duplicate check. |
| `validateToken` | `(value: string) => Promise<string> \| Observable<string>` | `undefined` | Async validator per token; resolves with the text to emit. |
| `errorMessageId` | `string \| null` | `null` | Id of the rejection message element, referenced by `aria-errormessage` while the status is `error`. |
| `(tokenCreated)` | `string` | | A new token: the trimmed text or the validated value. |
| `(tokenRemoved)` | `void` | | Backspace on an empty input; the consumer drops the last chip. |
| `(validationError)` | `unknown` | | The rejection of `validateToken`, once per rejected fragment. |

## Focus after removal

The directive does not own the chips. When the consumer removes a chip by its X, the X button leaves the DOM and focus would fall to `<body>`, so the consumer moves it back to the input, as in the quick start: a bare element ref (`#tagInputEl`) on the `<input>` and `input.focus()` in `removeToken`. Keep that ref separate from a `#tagInput="cngxChipInput"` directive ref. Backspace on the empty input removes the last chip with focus already in the input.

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

A bridge from `@cngx/ui/feedback` on the same `<input>` picks up the slot through DI. `cngxToastOn` needs `provideFeedback(withToasts())` or `provideToasts()`:

```html
<input
  cngxChipInput
  cngxToastOn
  toastError="Tag rejected"
  [validateToken]="validateTag"
  (tokenCreated)="addTag($event)"
/>
```

A sibling element cannot inject the slot, which is provided on the input itself. To place the bridge elsewhere, bind the state explicitly through the directive ref: `#ci="cngxChipInput"` and `[cngxToastOn]="ci.state"`. `cngxBannerOn` works the same way, needs `provideFeedback(withBanners())`, and requires a `bannerId`.

Batch contract:

- The text stays in the input until every fragment of the batch has settled. A separator key while pending does nothing.
- Paste fragments validate in parallel. Every success emits `tokenCreated`; every rejection emits `validationError`. Rejected fragments go back into the input, joined by the first separator, and the status ends in `error`.
- The resolved value is checked for duplicates again: a validator that maps `TypeScript` to an existing `typescript` emits nothing. A batch whose results were all dropped this way settles to `idle`.
- Typing (any `input` event) cancels a pending batch and resets the status to `idle`. Switching `[validateToken]` mid-batch drops the batch when its next result arrives; until then the status stays `pending`, and typing still cancels at once. Destroying the host unsubscribes the pending validation.

## Accessibility

- Place the `<input>` inside a `<label>`, or pair it with a `<label for>` / `aria-label` / `aria-labelledby` like any other native input. The directive does not synthesise a label.
- `aria-busy` and `aria-invalid` are computed from the validation slot. Bind `[errorMessageId]` to the id of a visible message element that stays in the DOM; the input references it through `aria-errormessage` only while the status is `error`.
- Backspace-to-remove is silent by default. When chip removal needs to be announced, route `(tokenRemoved)` through an `aria-live` region in the consumer or `CngxToaster.show(...)`. `[cngxToastOn]` fits only when the removal is keyed off a consumer `CngxAsyncState`.
- Chips themselves carry their own ARIA via `CngxChip` / `CngxChipGroup`. The directive only owns the input.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/chip-input/) for the full signature and the `CngxStateful` slot type.
- Stories: `examples/stories/common/interactive/chip/input/`.
- `CngxChip` (`@cngx/common/display`) for the chip atom that renders each token.
- `CngxChipGroup` / `CngxMultiChipGroup` (`@cngx/common/interactive`) when the chip strip needs roving tabindex and group-level keyboard semantics.
