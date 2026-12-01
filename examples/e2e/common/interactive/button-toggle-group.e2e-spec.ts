import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxButtonToggleGroup applies the W3C radiogroup APG. Only one
// toggle is aria-checked=true at a time; clicking another switches.

test.describe('common/interactive/button-toggle-group', () => {
  test('basic view-switcher: only one toggle is aria-checked at a time', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/button-toggle/group/basic-view-switcher');

    const grid = page.getByRole('radio', { name: 'Grid' });
    const list = page.getByRole('radio', { name: 'List' });
    const table = page.getByRole('radio', { name: 'Table' });

    await expect(grid).toHaveAttribute('aria-checked', 'true');
    await list.click();
    await expect(list).toHaveAttribute('aria-checked', 'true');
    await expect(grid).toHaveAttribute('aria-checked', 'false');

    await table.click();
    await expect(table).toHaveAttribute('aria-checked', 'true');
    await expect(list).toHaveAttribute('aria-checked', 'false');

    const caption = page.locator('p.demo-button-toggle-caption');
    await expect(caption).toContainText('table');

  });

  test('basic view-switcher: Space and Enter pick through the native button click', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/button-toggle/group/basic-view-switcher');

    const grid = page.getByRole('radio', { name: 'Grid' });
    const list = page.getByRole('radio', { name: 'List' });
    const table = page.getByRole('radio', { name: 'Table' });
    await expect(grid).toHaveAttribute('aria-checked', 'true');

    await list.focus();
    await list.press('Space');
    await expect(list).toHaveAttribute('aria-checked', 'true');
    await expect(grid).toHaveAttribute('aria-checked', 'false');

    await table.focus();
    await table.press('Enter');
    await expect(table).toHaveAttribute('aria-checked', 'true');
    await expect(list).toHaveAttribute('aria-checked', 'false');
  });

  test('disabled cascade: group [disabled] reflects aria-disabled on every leaf', async ({
    page,
  }) => {
    await gotoDemo(
      page,
      'common/interactive/button-toggle/group/disabled-group-cascade-vs-per-toggle',
    );
    const toggles = page.locator('cngx-button-toggle-group button');
    const disableBtn = page.getByRole('button', { name: /Disable group|Enable group/ });
    await disableBtn.click();
    await expect(toggles.first()).toHaveAttribute('aria-disabled', 'true');

    // aria-disabled only: the leaf stays focusable and refuses every activation path.
    const grid = page.getByRole('radio', { name: 'Grid' });
    const list = page.getByRole('radio', { name: 'List' });
    for (const leaf of [list, page.getByRole('radio', { name: 'Table (locked)' })]) {
      await expect(leaf).not.toHaveAttribute('disabled');
      await leaf.focus();
      await expect(leaf).toBeFocused();
      await leaf.click({ force: true });
      await leaf.press('Space');
      await leaf.press('Enter');
      await expect(leaf).toHaveAttribute('aria-checked', 'false');
      await expect(grid).toHaveAttribute('aria-checked', 'true');
    }
  });

  test('vertical: the toggles stack in a column and ArrowDown moves the selection down', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/button-toggle/group/vertical-orientation');
    const group = page.locator('.cngx-ex-artifact cngx-button-toggle-group');
    await expect(group).toHaveAttribute('aria-orientation', 'vertical');

    const toggles = group.getByRole('radio');
    await expect(toggles).toHaveCount(3);
    const boxes = await Promise.all([0, 1, 2].map((i) => toggles.nth(i).boundingBox()));
    for (let i = 1; i < boxes.length; i++) {
      const prev = boxes[i - 1];
      const box = boxes[i];
      if (!prev || !box) {
        throw new Error('button toggle has no box');
      }
      expect(Math.abs(box.x - prev.x)).toBeLessThanOrEqual(1);
      expect(box.y).toBeGreaterThan(prev.y);
    }

    const grid = group.getByRole('radio', { name: 'Grid' });
    const list = group.getByRole('radio', { name: 'List' });
    await grid.focus();
    await grid.press('ArrowDown');
    await expect(list).toBeFocused();
    await expect(list).toHaveAttribute('aria-checked', 'true');
  });
});
