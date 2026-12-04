import {
  DestroyRef,
  Directive,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  buildAsyncStateView,
  CNGX_STATEFUL,
  isComposingKeydown,
  type AsyncStatus,
  type CngxAsyncState,
  type CngxStateful,
} from '@cngx/core/utils';
import { defer, first, Subscription, type Observable } from 'rxjs';

/**
 * Tokenizing input that turns user-entered strings into emitted
 * `tokenCreated` events on separator keys (default: comma + Enter)
 * and on multi-token paste. Pairs naturally with
 * `<cngx-multi-chip-group>` or any consumer-managed chip list.
 *
 * **Validation slot - async-state producer.** The directive provides
 * `CNGX_STATEFUL` via `useExisting`, exposing a
 * `ManualAsyncState<string>` slot driven by `[validateToken]`
 * invocations. A `cngxToastOn` or `cngxBannerOn` bridge
 * (`@cngx/ui/feedback`) on the same `<input>` picks up this slot
 * through the `CNGX_STATEFUL` token without an explicit state
 * binding; elsewhere, bind `[cngxToastOn]="ci.state"` through
 * `#ci="cngxChipInput"`.
 *
 * State machine, one batch per keyboard commit or separator paste:
 * `idle → pending → success | error`. The text stays in the input
 * until the batch settles, and a separator key while it is pending
 * is a no-op. Success clears the input and emits; a rejection keeps
 * the rejected text in the input and sets `aria-invalid`. The next
 * `input` event (typing, or a paste the browser inserts) cancels a
 * pending batch and resets the status to `idle`. A batch whose
 * results were all dropped as duplicates settles to `idle`.
 * Destroying the host cancels the pending batch, so nothing is
 * written or emitted afterwards.
 *
 * **Removal contract.** `(tokenRemoved)` fires on Backspace at empty
 * input - semantically "user wants to remove the last chip". The
 * directive does not own the chip list; the consumer drops the last
 * entry from their state in response.
 *
 * **Duplicates.** With `allowDuplicates` `false` (default), a token
 * is dropped without an event when it repeats inside one batch or is
 * already listed in `[existingTokens]`. The check runs on the typed
 * fragment and again on the value `validateToken` resolves with. The
 * directive does not track a private "previously emitted" set - that
 * would be an unbounded memory leak. Consumers pass their canonical
 * chip list as `[existingTokens]`.
 *
 * **Paste.** Text containing a single-character separator (e.g.
 * `"red, green, blue"` or `"red,"`) is spliced into the input at the
 * caret and the whole value is tokenized like a keyboard commit. With
 * `validateToken` the fragments validate in parallel: every success
 * emits, and the rejected fragments go back into the input, joined by
 * the first separator. Multi-char separators (`'Enter'`) are
 * keyboard-only. A paste without a separator, or one while a batch is
 * pending, is left to the browser.
 *
 * ```html
 * <input
 *   cngxChipInput
 *   placeholder="Type a tag and press Enter"
 *   [existingTokens]="tags()"
 *   (tokenCreated)="addTag($event)"
 *   (tokenRemoved)="popTag()"
 *   [validateToken]="validateTag"
 *   cngxToastOn
 *   toastError="Tag rejected"
 * />
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/chip-input/chip-input.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMultiChipGroup, CngxChipInteraction, CngxChipInGroup
 * <example-url>/#/common/interactive/chip/input/async-validation</example-url>
 * <example-url>/#/common/interactive/chip/input/synchronous-tokenization</example-url>
 * @axis level molecule
 */
@Directive({
  selector: 'input[cngxChipInput]',
  exportAs: 'cngxChipInput',
  standalone: true,
  host: {
    class: 'cngx-chip-input',
    '[attr.aria-busy]': 'isPending() ? "true" : null',
    '[attr.aria-invalid]': 'isInvalid() ? "true" : null',
    '[attr.aria-errormessage]': 'errorMessageRef()',
    '(keydown)': 'handleKeydown($event)',
    '(paste)': 'handlePaste($event)',
    '(input)': 'handleInput()',
  },
  providers: [{ provide: CNGX_STATEFUL, useExisting: CngxChipInput }],
})
export class CngxChipInput implements CngxStateful<string> {
  /**
   * Keys that turn the typed text into a token, compared with
   * `KeyboardEvent.key`. Default `[',', 'Enter']`. A matching keydown is
   * prevented and commits the text; Enter on an empty input passes
   * through so a surrounding form can submit. The single-character
   * entries also split the committed or pasted text; longer names such
   * as `'Enter'` are keyboard-only.
   */
  readonly separators = input<readonly string[]>([',', 'Enter']);
  /**
   * Whether a token already listed in `existingTokens` may be created
   * again. Default `false`: the duplicate is dropped without an event.
   * The check runs on the trimmed text, inside one batch, and again on
   * the value `validateToken` resolves with.
   */
  readonly allowDuplicates = input<boolean>(false);
  /**
   * Whether surrounding whitespace is removed from a token before it is
   * checked and emitted. Default `true`. Tokens that are empty after
   * this step are dropped in either mode.
   */
  readonly trimWhitespace = input<boolean>(true);
  /**
   * The consumer's current chip texts, read on every token creation to
   * detect duplicates. Default `[]`. The directive keeps no list of its
   * own, so bind the canonical chip list here.
   */
  readonly existingTokens = input<readonly string[]>([]);
  /**
   * Optional async validator run on each new token. It returns a
   * `Promise` or `Observable` of the string to emit; only the first
   * value of an `Observable` is used. While it runs the input sets
   * `aria-busy` and `state` is `'pending'`; a rejection sets
   * `aria-invalid`, fires `validationError`, creates no token and keeps
   * the text in the input. Typing cancels a pending validation, and
   * switching `validateToken` drops its result. Default `undefined`:
   * tokens are emitted synchronously.
   */
  readonly validateToken = input<
    ((value: string) => Promise<string> | Observable<string>) | undefined
  >(undefined);
  /**
   * Id of the consumer-rendered element that shows the rejection
   * message. Keep that element in the DOM; the input references it
   * through `aria-errormessage` only while `state.status()` is
   * `'error'`. Default `null`: no reference.
   *
   * @since 0.4.0
   */
  readonly errorMessageId = input<string | null>(null);

  /**
   * Emits the text of a new token: the trimmed input, or the value
   * `validateToken` resolved with. Fires on a separator key, once per
   * fragment of a separator paste, and after each successful
   * validation, so every fragment of a paste that validates emits. A
   * value already in `existingTokens` or already emitted in the batch
   * is skipped unless `allowDuplicates` is set. When the last result
   * of a batch emits, `state.status()` and the input value are already
   * settled.
   */
  readonly tokenCreated = output<string>();
  /**
   * Emits when Backspace is pressed while the input is empty. The
   * directive does not own the chip list, so the consumer removes the
   * last chip in response.
   */
  readonly tokenRemoved = output<void>();
  /**
   * Emits the rejection or error thrown by `validateToken`, once per
   * rejected fragment. Not emitted for a validation cancelled by
   * typing, a `validateToken` switch or destroy.
   */
  readonly validationError = output<unknown>();

  private readonly statusState = signal<AsyncStatus>('idle');
  private readonly dataState = signal<string | undefined>(undefined);
  private readonly errorState = signal<unknown>(undefined);
  private readonly hadSuccess = signal(false);

  /**
   * Validation slot - `CngxStateful<string>` contract surface. The
   * view is built from raw signals via `buildAsyncStateView` rather
   * than `createManualState` (which lives in `@cngx/common/data`)
   * because `@cngx/common/data → @cngx/common/interactive` already
   * exists via `CngxSearch`, and re-importing data from interactive
   * would create a circular package dependency. The 30-LOC inline
   * is acceptable scope-wise; a future refactor relocating
   * `createManualState` to `@cngx/core/utils` would let this
   * collapse to a single call.
   */
  readonly state: CngxAsyncState<string> = buildAsyncStateView<string>({
    status: this.statusState.asReadonly(),
    data: this.dataState.asReadonly(),
    error: this.errorState.asReadonly(),
    progress: signal<number | undefined>(undefined).asReadonly(),
    isFirstLoad: computed(() => !this.hadSuccess()),
    lastUpdated: signal<Date | undefined>(undefined).asReadonly(),
  });

  private readonly hostEl = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private batch: ValidationBatch | null = null;

  protected readonly isPending = computed(() => this.state.status() === 'pending');
  protected readonly isInvalid = computed(() => this.state.status() === 'error');
  protected readonly errorMessageRef = computed(() => {
    const id = this.errorMessageId();
    return this.isInvalid() && id ? id : null;
  });

  private readonly charSeparators = computed(() => this.separators().filter((s) => s.length === 1));
  private readonly splitter = computed(() => {
    const seps = this.charSeparators();
    return seps.length === 0 ? null : new RegExp(`[${seps.map(escapeForCharClass).join('')}]`);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelBatch());
  }

  protected handleKeydown(event: KeyboardEvent): void {
    if (isComposingKeydown(event) || this.isLocked()) {
      return;
    }
    if (this.separators().includes(event.key)) {
      if (this.isPending()) {
        event.preventDefault();
        return;
      }
      if (event.key === 'Enter' && this.effectiveValue() === '') {
        return;
      }
      event.preventDefault();
      this.commit(this.hostEl.value);
      return;
    }
    if (event.key === 'Backspace' && !event.repeat && this.hostEl.value === '') {
      this.tokenRemoved.emit();
    }
  }

  protected handlePaste(event: ClipboardEvent): void {
    if (this.isLocked() || this.isPending()) {
      return;
    }
    const text = event.clipboardData?.getData('text');
    const splitter = this.splitter();
    if (!text || !splitter?.test(text)) {
      return;
    }
    event.preventDefault();
    const current = this.hostEl.value;
    const start = this.hostEl.selectionStart ?? current.length;
    const end = this.hostEl.selectionEnd ?? current.length;
    const value = current.slice(0, start) + text + current.slice(end);
    this.hostEl.value = value;
    this.commit(value);
  }

  protected handleInput(): void {
    this.cancelBatch();
    this.resetStatus();
  }

  private isLocked(): boolean {
    return this.hostEl.readOnly || this.hostEl.disabled;
  }

  private effectiveValue(): string {
    return this.trimWhitespace() ? this.hostEl.value.trim() : this.hostEl.value;
  }

  private commit(text: string): void {
    const fragments = this.tokenize(text);
    if (fragments.length === 0) {
      this.hostEl.value = '';
      this.resetStatus();
      return;
    }
    const validate = this.validateToken();
    if (validate === undefined) {
      this.hostEl.value = '';
      this.resetStatus();
      for (const fragment of fragments) {
        this.tokenCreated.emit(fragment);
      }
      return;
    }
    this.startBatch(validate, fragments);
  }

  private tokenize(text: string): string[] {
    const splitter = this.splitter();
    const parts = splitter === null ? [text] : text.split(splitter);
    const trim = this.trimWhitespace();
    const dedupe = !this.allowDuplicates();
    const existing = this.existingTokens();
    const seen = new Set<string>();
    const fragments: string[] = [];
    for (const part of parts) {
      const token = trim ? part.trim() : part;
      const isDuplicate = dedupe && (seen.has(token) || existing.includes(token));
      if (token === '' || isDuplicate) {
        continue;
      }
      seen.add(token);
      fragments.push(token);
    }
    return fragments;
  }

  private startBatch(validate: TokenValidator, fragments: readonly string[]): void {
    const batch: ValidationBatch = {
      validate,
      subscription: new Subscription(),
      rejected: [],
      open: fragments.length,
      emitted: new Set<string>(),
    };
    this.batch = batch;
    this.errorState.set(undefined);
    this.statusState.set('pending');
    for (const [index, fragment] of fragments.entries()) {
      if (this.batch !== batch) {
        break;
      }
      batch.subscription.add(
        defer(() => validate(fragment))
          .pipe(first())
          .subscribe({
            next: (accepted) => this.handleAccepted(batch, accepted),
            error: (err: unknown) => this.handleRejected(batch, index, fragment, err),
          }),
      );
    }
  }

  private handleAccepted(batch: ValidationBatch, accepted: string): void {
    if (this.dropStale(batch)) {
      return;
    }
    batch.open -= 1;
    const isKnown = this.existingTokens().includes(accepted) || batch.emitted.has(accepted);
    const shouldEmit = this.allowDuplicates() || !isKnown;
    if (shouldEmit) {
      batch.emitted.add(accepted);
      this.dataState.set(accepted);
      this.hadSuccess.set(true);
    }
    if (batch.open === 0) {
      this.settle(batch);
    }
    if (shouldEmit) {
      this.tokenCreated.emit(accepted);
    }
  }

  private handleRejected(
    batch: ValidationBatch,
    index: number,
    fragment: string,
    err: unknown,
  ): void {
    if (this.dropStale(batch)) {
      return;
    }
    batch.open -= 1;
    batch.rejected[index] = fragment;
    this.errorState.set(err);
    if (batch.open === 0) {
      this.settle(batch);
    }
    this.validationError.emit(err);
  }

  /**
   * Whether a fragment result must be dropped: its batch was cancelled,
   * or `validateToken` changed while it ran (then the batch is cancelled
   * here and the slot returns to `idle`, text kept).
   */
  private dropStale(batch: ValidationBatch): boolean {
    if (this.batch !== batch) {
      return true;
    }
    if (this.validateToken() === batch.validate) {
      return false;
    }
    this.cancelBatch();
    this.resetStatus();
    return true;
  }

  private settle(batch: ValidationBatch): void {
    const rejected = batch.rejected.filter((f): f is string => f !== undefined);
    this.hostEl.value = rejected.join(this.rejectedJoiner());
    this.batch = null;
    this.statusState.set(settledStatus(rejected.length > 0, batch.emitted.size > 0));
  }

  private rejectedJoiner(): string {
    const separator = this.charSeparators()[0];
    if (separator === undefined) {
      return '';
    }
    if (!this.trimWhitespace() || separator === ' ') {
      return separator;
    }
    return `${separator} `;
  }

  private resetStatus(): void {
    if (this.statusState() === 'idle') {
      return;
    }
    this.errorState.set(undefined);
    this.statusState.set('idle');
  }

  private cancelBatch(): void {
    this.batch?.subscription.unsubscribe();
    this.batch = null;
  }
}

type TokenValidator = (value: string) => Promise<string> | Observable<string>;

/**
 * One validation run: the fragments of one keyboard commit or separator
 * paste. `subscription` is the single cancel handle for typing, a
 * validator switch and destroy.
 *
 * @internal
 */
interface ValidationBatch {
  readonly validate: TokenValidator;
  readonly subscription: Subscription;
  readonly rejected: (string | undefined)[];
  open: number;
  readonly emitted: Set<string>;
}

function settledStatus(hasRejection: boolean, hasEmission: boolean): AsyncStatus {
  if (hasRejection) {
    return 'error';
  }
  return hasEmission ? 'success' : 'idle';
}

/**
 * Escape a single character for safe inclusion inside a regex
 * character class `[...]`. Unlike general-context escaping, the
 * meta set is narrower (`\`, `]`, `^`, `-`) but `^` and `-` matter
 * because they would otherwise act as character-class operators
 * (negation at position 0, range between siblings) and silently
 * change the splitter's behaviour for separators like `'-'` or
 * `'^'`. Always-escaping these four is safe inside `[...]`.
 *
 * @internal
 */
function escapeForCharClass(value: string): string {
  return value.replace(/[\\\]\-^]/g, '\\$&');
}
