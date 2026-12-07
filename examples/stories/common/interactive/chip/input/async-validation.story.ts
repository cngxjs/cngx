import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxChipInput: Async validation',
  subtitle: '<code>[validateToken]</code> checks every commit before it becomes a chip. The text stays in the input until the check settles; a rejection keeps it there, sets <code>aria-invalid</code> and points <code>aria-errormessage</code> at the message below.',
  description: 'Tokenizing input on a native <code>&lt;input&gt;</code>. The directive runs <code>[validateToken]</code> on every separator-key emission and drives an internal <code>CngxStateful</code> validation slot through the <code>idle</code> -&gt; <code>pending</code> -&gt; <code>success | error</code> state machine, one batch per commit. The text stays in the input while the batch is pending, and a separator key does nothing until it settles. Success clears the input and emits <code>(tokenCreated)</code>; a rejection keeps the text, and typing resets the status to <code>idle</code>. Host bindings reflect the slot reactively: <code>aria-busy="true"</code> while pending, <code>aria-invalid="true"</code> and <code>aria-errormessage</code> (from <code>[errorMessageId]</code>) after a rejection. Paste with embedded single-char separators validates the fragments in parallel: every valid fragment becomes a chip, rejected ones go back into the input. The validator lowercases its result, and the directive checks that result against the existing chips, so <code>TypeScript</code> adds nothing next to <code>typescript</code>. <code>Backspace</code> at empty input emits <code>(tokenRemoved)</code> so the consumer can drop the last chip. Removing a chip by its X moves focus back to the input; the directive does not own the chips, so the consumer does it. The slot is exposed via <code>CNGX_STATEFUL</code> on the input, so a bare <code>cngxToastOn</code> attribute on the same <code>&lt;input&gt;</code> (from <code>@cngx/ui/feedback</code>) picks it up without an explicit state binding.',
  level: 'molecule',
  audience: ['dev', 'design', 'a11y'],
  artifact: 'standalone',
  focus: ['behavior', 'a11y-pattern'],
  apiComponents: [
    'CngxChipInput',
    'CNGX_STATEFUL',
  ],
  moduleImports: [
    'import { CngxChipInput } from \'@cngx/common/interactive\';',
    'import { CngxChip } from \'@cngx/common/display\';',
  ],
  imports: ['CngxChipInput', 'CngxChip'],
  references: [
    { label: 'WAI-ARIA 1.2: `aria-busy`', href: 'https://www.w3.org/TR/wai-aria-1.2/#aria-busy' },
    { label: 'WAI-ARIA 1.2: `aria-invalid`', href: 'https://www.w3.org/TR/wai-aria-1.2/#aria-invalid' },
    { label: 'WCAG 2.1 SC 4.1.3 Status Messages', href: 'https://www.w3.org/WAI/WCAG21/Understanding/status-messages.html' },
    { label: 'WCAG 2.1 SC 2.1.1 Keyboard', href: 'https://www.w3.org/WAI/WCAG21/Understanding/keyboard.html' },
  ],
  setup: `protected readonly tokens = signal<string[]>(['typescript', 'angular']);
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
  protected readonly validateMinLen = async (value: string): Promise<string> => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (value.length < 3) {
      throw new Error('Tokens must be at least 3 characters.');
    }
    return value.toLowerCase();
  };
  protected readonly errorText = (error: unknown): string =>
    error instanceof Error ? error.message : '';`,
  template: `
  <div class="chip-strip">
    @for (token of tokens(); track token) {
      <cngx-chip [removable]="true" (remove)="removeToken(token, tagInputEl)">{{ token }}</cngx-chip>
    }
    <input
      cngxChipInput
      #tagInputEl
      #tagInput="cngxChipInput"
      aria-label="Add a tag"
      placeholder="Min 3 chars; lowercase enforced"
      [existingTokens]="tokens()"
      [validateToken]="validateMinLen"
      [errorMessageId]="'tag-input-error'"
      (tokenCreated)="addToken($event)"
      (tokenRemoved)="popToken()"
    />
  </div>
  <p id="tag-input-error" class="demo-error-message" aria-live="polite">{{ errorText(tagInput.state.error()) }}</p>`,
};
