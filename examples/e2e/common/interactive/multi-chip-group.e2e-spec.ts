import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxMultiChipGroup is a listbox with aria-multiselectable=true.
// Each chip toggles independently; selectedCount exposes the live count.

test.describe('common/interactive/multi-chip-group', () => {
  test('selection-count: independent toggles drive selectedCount + caption', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/chip/multi-group/multi-select-chips-with-selection-count');

    const urgent = page.getByRole('option', { name: 'urgent' });
    const review = page.getByRole('option', { name: 'review' });
    const blocker = page.getByRole('option', { name: 'blocker' });
    const caption = page
      .locator('.event-row')
      .filter({ has: page.getByText('selected values', { exact: true }) })
      .locator('.event-value');

    // Initial selection: urgent + review.
    await expect(urgent).toHaveAttribute('aria-selected', 'true');
    await expect(review).toHaveAttribute('aria-selected', 'true');
    await expect(blocker).toHaveAttribute('aria-selected', 'false');
    await expect(caption).toContainText('urgent, review');

    await blocker.click();
    await expect(blocker).toHaveAttribute('aria-selected', 'true');
    await expect(caption).toContainText('urgent, review, blocker');

    // Deselect urgent — group reflects.
    await urgent.click();
    await expect(urgent).toHaveAttribute('aria-selected', 'false');
    await expect(caption).toContainText('review, blocker');

  });

  test('selection-count: arrows move focus only, Space and Enter toggle membership, Delete and Backspace deselect', async ({
    page,
  }) => {
    await gotoDemo(
      page,
      'common/interactive/chip/multi-group/multi-select-chips-with-selection-count',
    );

    const group = page.locator('.cngx-ex-artifact cngx-multi-chip-group');
    const urgent = group.getByRole('option', { name: 'urgent' });
    const review = group.getByRole('option', { name: 'review' });
    const blocker = group.getByRole('option', { name: 'blocker' });
    await expect(urgent).toHaveAttribute('aria-selected', 'true');
    await expect(review).toHaveAttribute('aria-selected', 'true');

    await urgent.focus();
    await urgent.press('ArrowRight');
    await expect(review).toBeFocused();
    await expect(urgent).toHaveAttribute('aria-selected', 'true');
    await expect(review).toHaveAttribute('aria-selected', 'true');

    await review.press('ArrowRight');
    await expect(blocker).toBeFocused();
    await blocker.press('Space');
    await expect(blocker).toHaveAttribute('aria-selected', 'true');
    await blocker.press('Enter');
    await expect(blocker).toHaveAttribute('aria-selected', 'false');

    await blocker.press('ArrowLeft');
    await expect(review).toBeFocused();
    await review.press('Delete');
    await expect(review).toHaveAttribute('aria-selected', 'false');

    await review.press('ArrowLeft');
    await expect(urgent).toBeFocused();
    await urgent.press('Backspace');
    await expect(urgent).toHaveAttribute('aria-selected', 'false');
  });
});
