import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxFilterChips is a bridge between a multi-select chip strip
// and a parent CngxFilter. Toggling chips re-runs the filter predicate.

test.describe('common/data/filter-chips', () => {
  test('multi-role: toggling chips filters the list', async ({ page }) => {
    await gotoDemo(page, 'common/data/filter-chips/multi-role-filter-wired-to-a-list');

    // The chip strip is itself a <ul>, so `.first()` grabbed the wrong list.
    const list = page.locator('ul[aria-label="Tagged items"]');
    // Initially no filter — all 5 items visible.
    const items = list.locator('li');
    await expect(items).toHaveCount(5);

    // Select "Urgent" chip — list narrows.
    const urgent = page.getByRole('option', { name: 'Urgent' });
    await urgent.click();
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('Urgent');

    // Add Review — count grows to 2.
    await page.getByRole('option', { name: 'Review' }).click();
    await expect(items).toHaveCount(2);

    // Leaving the route tears down filter and strip in one view; the console
    // guard fails the test on an NG0953 late emit.
    await gotoDemo(page, 'common/data/filter-chips/custom-chip-decoration-via-cngxfilterchip');
    await expect(page.locator('ul[aria-label="Tagged items"]')).toHaveCount(0);
  });

  test('custom-chip-decoration: renders the chip strip with consumer decoration', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/data/filter-chips/custom-chip-decoration-via-cngxfilterchip');

    const chips = page.getByRole('option');
    await expect(chips).not.toHaveCount(0);

  });
});
