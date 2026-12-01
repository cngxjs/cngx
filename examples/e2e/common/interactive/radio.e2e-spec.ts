import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxRadio + CngxRadioGroup — radiogroup APG. Only one radio is
// aria-checked at a time; arrow keys cycle within the group.

test.describe('common/interactive/radio', () => {
  test('basic vertical: click selects, ArrowDown moves focus and selection to the next radio', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/radio/basic-vertical-group');

    const cash = page.getByRole('radio', { name: 'Cash on delivery' });
    const invoice = page.getByRole('radio', { name: 'Invoice' });
    await cash.click();
    await expect(cash).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Credit card' })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    await cash.press('ArrowDown');
    await expect(invoice).toBeFocused();
    await expect(invoice).toHaveAttribute('aria-checked', 'true');
    await expect(cash).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('p.demo-radio-bound')).toContainText('invoice');
  });

  test('orientation horizontal: the radios sit in a row and ArrowRight moves the selection right', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/radio/orientation-horizontal');
    const group = page.locator('.cngx-ex-artifact cngx-radio-group');
    await expect(group).toHaveAttribute('aria-orientation', 'horizontal');

    const radios = group.getByRole('radio');
    await expect(radios).toHaveCount(3);
    const boxes = await Promise.all([0, 1, 2].map((i) => radios.nth(i).boundingBox()));
    for (let i = 1; i < boxes.length; i++) {
      const prev = boxes[i - 1];
      const box = boxes[i];
      if (!prev || !box) {
        throw new Error('radio has no box');
      }
      expect(Math.abs(box.y - prev.y)).toBeLessThanOrEqual(1);
      expect(box.x).toBeGreaterThanOrEqual(prev.x + prev.width);
    }

    const card = group.getByRole('radio', { name: 'Card' });
    const cash = group.getByRole('radio', { name: 'Cash' });
    await card.click();
    await expect(card).toHaveAttribute('aria-checked', 'true');
    await card.press('ArrowRight');
    await expect(cash).toBeFocused();
    await expect(cash).toHaveAttribute('aria-checked', 'true');
    await expect(card).toHaveAttribute('aria-checked', 'false');
  });

  test('disabled cascade: the per-radio disabled one is skipped, the group toggle locks all three', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/radio/disabled-group-cascades-per-radio-overrides');
    const card = page.getByRole('radio', { name: 'Card' });
    const cash = page.getByRole('radio', { name: 'Cash' });
    const invoice = page.getByRole('radio', { name: 'Invoice (per-radio disabled)' });

    await expect(invoice).toHaveAttribute('aria-disabled', 'true');
    await expect(card).not.toHaveAttribute('aria-disabled', 'true');
    await expect(cash).not.toHaveAttribute('aria-disabled', 'true');
    await invoice.click({ force: true });
    await expect(invoice).toHaveAttribute('aria-checked', 'false');

    await cash.click();
    await expect(cash).toHaveAttribute('aria-checked', 'true');
    await cash.press('ArrowDown');
    await expect(card).toBeFocused();
    await expect(card).toHaveAttribute('aria-checked', 'true');
    await expect(invoice).toHaveAttribute('aria-checked', 'false');

    await page.getByRole('button', { name: 'Disable group' }).click();
    for (const radio of [card, cash, invoice]) {
      await expect(radio).toHaveAttribute('aria-disabled', 'true');
    }
    await cash.click({ force: true });
    await expect(card).toHaveAttribute('aria-checked', 'true');
    await expect(cash).toHaveAttribute('aria-checked', 'false');
    await expect(invoice).toHaveAttribute('aria-checked', 'false');

    await page.getByRole('button', { name: 'Enable group' }).click();
    await cash.click();
    await expect(cash).toHaveAttribute('aria-checked', 'true');
  });

  test('custom dot-glyph: a checked radio shows its glyph instead of the dot, the default one scales its dot in', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/radio/custom-dot-glyph');
    const indicatorOf = (name: string) =>
      page.getByRole('radio', { name }).locator('cngx-radio-indicator');

    await page.getByRole('radio', { name: 'Card' }).click();
    await expect(indicatorOf('Card').locator('.cngx-radio-indicator__glyph')).toHaveText('\u2605');
    await expect(indicatorOf('Card').locator('.cngx-radio-indicator__dot')).toHaveCount(0);

    await page.getByRole('radio', { name: 'Cash' }).click();
    await expect(indicatorOf('Cash').locator('.cngx-radio-indicator__glyph')).toHaveText('\u2713');
    await expect(indicatorOf('Cash').locator('.cngx-radio-indicator__dot')).toHaveCount(0);

    const invoiceDot = indicatorOf('Invoice (default dot)').locator('.cngx-radio-indicator__dot');
    await page.getByRole('radio', { name: 'Invoice (default dot)' }).click();
    await expect.poll(async () => (await invoiceDot.boundingBox())?.width ?? 0).toBeGreaterThan(0);
  });

  test('group skin: the group skin reaches each indicator, a per-radio skin overrides it', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/radio/group-skin');
    const indicatorOf = (name: string) =>
      page.getByRole('radio', { name }).locator('cngx-radio-indicator');

    await expect(indicatorOf('Starter')).toHaveAttribute('data-skin', 'tinted');
    await expect(indicatorOf('Team')).toHaveAttribute('data-skin', 'tinted');
    await expect(indicatorOf('Business')).toHaveAttribute('data-skin', 'check');

    await page.getByRole('radio', { name: 'Starter' }).click();
    await expect(page.locator('p.demo-radio-bound')).toContainText('starter');
  });
});
