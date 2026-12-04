import { expect, test } from '../../_test';
import { type Locator } from '@playwright/test';

import { attributeLogOf, gotoDemo, recordAttributes } from '../../_helpers';

// Story: CngxChipInput tokenises native input. Enter or a configured
// separator emits (tokenCreated). Backspace at empty input emits
// (tokenRemoved). Existing tokens are deduplicated.

test.describe('common/interactive/chip-input', () => {
  test('synchronous-tokenization: Enter creates token, Backspace pops last', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/chip/input/synchronous-tokenization');

    const input = page.getByPlaceholder('Type a tag and press Enter');
    const caption = page
      .locator('.event-row')
      .filter({ has: page.getByText('tokens', { exact: true }) })
      .locator('.event-value');

    // Initial seed: ['typescript', 'angular'].
    await expect(caption).toContainText('typescript, angular');

    await input.click();
    await input.fill('rxjs');
    await input.press('Enter');
    await expect(caption).toContainText('typescript, angular, rxjs');

    // Backspace on empty input pops the most recent token.
    await input.press('Backspace');
    await expect(caption).toContainText('typescript, angular');
    await expect(caption).not.toContainText('rxjs');

  });
});

function paste(input: Locator, text: string): Promise<void> {
  return input.evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);
}

// Story: async validation (250 ms, min 3 chars, lowercased). A rejected
// fragment stays in the input and the input points at #tag-input-error;
// a second separator while validation is pending is a no-op.
test.describe('common/interactive/chip-input async validation', () => {
  test('async-validation: rejection keeps the text, pending Enter is a no-op, paste keeps only the rejected fragment', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/chip/input/async-validation');

    const artifact = page.locator('.cngx-ex-artifact');
    const input = artifact.getByRole('textbox', { name: 'Add a tag' });
    const chips = artifact.locator('.chip-strip cngx-chip');
    const message = page.locator('#tag-input-error');
    await expect(chips).toHaveCount(2);

    await recordAttributes(input, ['aria-busy', 'aria-invalid', 'aria-errormessage']);
    await input.fill('ab');
    await input.press('Enter');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    const log = await attributeLogOf(input);
    expect(log).toContain('aria-busy=true');
    expect(log.indexOf('aria-busy=true')).toBeLessThan(log.indexOf('aria-invalid=true'));
    await expect(input).toHaveValue('ab');
    await expect(input).toHaveAttribute('aria-errormessage', 'tag-input-error');
    await expect(message).toHaveText('Tokens must be at least 3 characters.');

    await input.press('End');
    await input.pressSequentially('c');
    await expect(input).toHaveValue('abc');
    await expect(input).not.toHaveAttribute('aria-invalid');
    await expect(input).not.toHaveAttribute('aria-errormessage');

    await input.press('Enter');
    await input.press('Enter');
    await expect(chips).toHaveCount(3);
    await expect(chips.filter({ hasText: /^\s*abc\s*$/ })).toHaveCount(1);
    await expect(input).toHaveValue('');

    await paste(input, 'red, ab, blue');
    await expect(chips).toHaveCount(5);
    await expect(chips.filter({ hasText: 'red' })).toHaveCount(1);
    await expect(chips.filter({ hasText: 'blue' })).toHaveCount(1);
    await expect(input).toHaveValue('ab');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-errormessage', 'tag-input-error');

    await input.press('End');
    await input.pressSequentially('x');
    await expect(input).not.toHaveAttribute('aria-invalid');
    await expect(input).not.toHaveAttribute('aria-errormessage');
  });
});
