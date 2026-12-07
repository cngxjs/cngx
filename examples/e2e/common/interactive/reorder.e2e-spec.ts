import { expect, test } from '../../_test';

import { gotoDemo } from '../../_helpers';

// Story: CngxReorder paired with createChipStripRoving. Alt+Arrow moves the
// focused chip; focus follows the chip into its new slot once the @for has
// re-rendered, so successive presses keep moving the same chip.
test.describe('common/interactive/reorder', () => {
  test('with-chip-strip-roving: focus stays on the moved chip across two Alt+ArrowRight presses', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/reorder/with-chip-strip-roving');

    const chips = page.locator('.cngx-ex-artifact cngx-chip');
    const alice = chips.filter({ hasText: 'Alice' });
    const order = page
      .locator('.event-row')
      .filter({ has: page.getByText('order', { exact: true }) })
      .locator('.event-value');
    await expect(order).toHaveText('Alice, Bob, Charlie, Dani');

    await chips.first().focus();
    await expect(alice).toBeFocused();

    await page.keyboard.press('Alt+ArrowRight');
    await expect(order).toHaveText('Bob, Alice, Charlie, Dani');
    await expect(alice).toBeFocused();
    await expect(alice).toHaveAttribute('data-reorder-index', '1');
    await expect(alice).toHaveAttribute('tabindex', '0');

    await page.keyboard.press('Alt+ArrowRight');
    await expect(order).toHaveText('Bob, Charlie, Alice, Dani');
    await expect(alice).toBeFocused();
    await expect(alice).toHaveAttribute('data-reorder-index', '2');
  });
});
