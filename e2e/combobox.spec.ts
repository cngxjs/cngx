import { expect, test, type Locator, type Page } from '@playwright/test';

const R = {
  basic: '/#/forms/select/combobox/combobox-basic-tag-picker-with-typeahead-filter',
  async: '/#/forms/select/combobox/combobox-async-via-state-skipinitial-searchtermchange',
};

function ex(page: Page): Locator {
  return page.locator('main');
}

test.describe('CngxCombobox demo', () => {
  test('basic: role="combobox" on input, role="group" on wrapper — no nested buttons', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const input = section.locator('input.cngx-combobox__input').first();
    await expect(input).toHaveAttribute('role', 'combobox');
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    await expect(wrapper).toHaveAttribute('role', 'group');
    // No nested <button> inside <button> — chip × lives in the div
    // wrapper, not in a nested button.
    const nested = section.locator('button button');
    await expect(nested).toHaveCount(0);
  });

  test('the focusable input carries the name, the chip strip group shares it', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const input = section.locator('input.cngx-combobox__input').first();
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const accName = async (l: Locator): Promise<string> =>
      (await l.getAttribute('aria-label')) ?? (await l.getAttribute('aria-labelledby')) ?? '';
    // The route view is in the DOM before its first update pass (zoneless tick), so the read retries.
    await expect.poll(() => accName(input)).not.toBe('');
    const name = await accName(input);
    // An unnamed role="group" is noise to AT; it takes the field's name.
    await expect.poll(() => accName(wrapper)).toBe(name);
  });

  test('typing filters options and toggles aria-expanded', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await expect(input).toHaveAttribute('aria-expanded', 'true');

    await input.fill('sig');
    const visibleRows = section.locator('[cngxOption]');
    await expect(visibleRows).toHaveCount(1);
    await expect(visibleRows.first()).toContainText('Signals');
  });

  test('clicking an option adds a chip, panel stays open', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    const chipsBefore = await section.locator('cngx-chip').count();

    // 'Signals' is the 2nd option; preload is just 'Angular'.
    const option = section.locator('[cngxOption]').filter({ hasText: 'Signals' }).first();
    await option.click();

    await expect(section.locator('cngx-chip')).toHaveCount(chipsBefore + 1);
    await expect(input).toHaveAttribute('aria-expanded', 'true');
  });

  test('Backspace on empty input removes the trailing chip', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await input.fill('');
    const chipsBefore = await section.locator('cngx-chip').count();
    expect(chipsBefore).toBeGreaterThan(0);
    await input.press('Backspace');
    await expect(section.locator('cngx-chip')).toHaveCount(chipsBefore - 1);
  });

  test('Space and Home edit the input instead of picking or jumping', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await input.fill('');
    const chipsBefore = await section.locator('cngx-chip').count();

    await input.press('a');
    await input.press('ArrowDown');
    await input.press(' ');
    await expect(input).toHaveValue('a ');
    await expect(section.locator('cngx-chip')).toHaveCount(chipsBefore);

    // Home must reach the input untouched: not prevented, highlight not moved
    // to the first option. Where the caret goes is the platform's key binding
    // (macOS WebKit maps Home to scroll, not to line start), so the spec reads
    // the default-prevented flag after every handler instead of the caret.
    // ArrowDown settled the pending term and runs after the next render, so
    // wait for the highlight before reading it.
    await expect(input).toHaveAttribute('aria-activedescendant', /.+/);
    const activeBefore = await input.getAttribute('aria-activedescendant');
    await input.evaluate((el) => {
      el.ownerDocument.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Home') {
            el.setAttribute('data-home-prevented', String(e.defaultPrevented));
          }
        },
        { once: true },
      );
    });
    await input.press('Home');
    await expect(input).toHaveAttribute('data-home-prevented', 'false');
    await expect(input).toHaveValue('a ');
    expect(await input.getAttribute('aria-activedescendant')).toBe(activeBefore);
  });

  test('click outside the trigger closes the panel', async ({ page }) => {
    await page.goto(R.basic);
    const section = ex(page);
    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await expect(input).toHaveAttribute('aria-expanded', 'true');

    // Click far outside, above the fold on the page body.
    await page.locator('body').click({ position: { x: 20, y: 20 } });
    await expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  test('skipInitial + searchTermChange: last-term row never shows the hydrate-time empty', async ({ page }) => {
    await page.goto(R.async);
    const section = ex(page);
    // On mount, Last term stays '—' because skipInitial drops the first emit.
    const lastTermRow = section
      .locator('.event-row', { hasText: 'Last term' })
      .locator('.event-value');
    await expect(lastTermRow).toHaveText('—');

    // Load options so the filter has something to match.
    await section.getByRole('button', { name: 'Set success' }).click();

    const wrapper = section.locator('.cngx-combobox__trigger').first();
    const input = section.locator('input.cngx-combobox__input').first();
    await wrapper.click();
    await input.fill('sig');
    await expect(lastTermRow).toHaveText('sig');
  });
});
