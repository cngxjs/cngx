import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxChipGroup is a single-select listbox of chips. Re-clicking
// the active chip clears the selection. Only one chip is
// aria-selected="true" at a time.

test.describe('common/interactive/chip-group', () => {
  test('basic: click selects, re-click deselects, only one aria-selected at a time', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/chip/group/basic-pick-exactly-one-size');

    const sm = page.locator('cngx-chip[cngxchipingroup]').filter({ hasText: 'SM' });
    const md = page.locator('cngx-chip[cngxchipingroup]').filter({ hasText: 'MD' });
    const lg = page.locator('cngx-chip[cngxchipingroup]').filter({ hasText: 'LG' });

    // Initial selection is 'md'.
    await expect(md).toHaveAttribute('aria-selected', 'true');
    await expect(sm).toHaveAttribute('aria-selected', 'false');

    const caption = page
      .locator('.event-row')
      .filter({ has: page.getByText('picked', { exact: true }) })
      .locator('.event-value');
    await expect(caption).toContainText('md');

    // Click lg → lg selected, md deselected.
    await lg.click();
    await expect(lg).toHaveAttribute('aria-selected', 'true');
    await expect(md).toHaveAttribute('aria-selected', 'false');
    await expect(caption).toContainText('lg');

    // Re-click lg → deselected.
    await lg.click();
    await expect(lg).toHaveAttribute('aria-selected', 'false');
    await expect(caption).toContainText('(none)');

  });

  test('basic: Tab lands on the selected chip, arrows move focus only, Space / Enter toggle, Delete clears', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/chip/group/basic-pick-exactly-one-size');

    const group = page.locator('.cngx-ex-artifact cngx-chip-group');
    const chips = group.getByRole('option');
    const md = group.getByRole('option', { name: 'MD' });
    const lg = group.getByRole('option', { name: 'LG' });

    await expect(group).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(group.locator('[role="option"][tabindex="0"]')).toHaveCount(1);
    await expect(md).toHaveAttribute('tabindex', '0');
    await expect(md).toHaveAttribute('aria-selected', 'true');

    await md.focus();
    await md.press('ArrowRight');
    await expect(lg).toBeFocused();
    await expect(md).toHaveAttribute('aria-selected', 'true');

    await lg.press('Space');
    await expect(lg).toHaveAttribute('aria-selected', 'true');
    await expect(md).toHaveAttribute('aria-selected', 'false');

    await lg.press('Enter');
    await expect(lg).toHaveAttribute('aria-selected', 'false');

    await lg.press('ArrowLeft');
    await expect(md).toBeFocused();
    await md.press('Space');
    await expect(md).toHaveAttribute('aria-selected', 'true');
    await md.press('Delete');
    await expect(md).toHaveAttribute('aria-selected', 'false');
    await expect(chips.and(page.locator('[aria-selected="true"]'))).toHaveCount(0);
  });
});
