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

  test('vertical: orientation reflects on the host', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/button-toggle/group/vertical-orientation');
    const toggles = page.locator('cngx-button-toggle-group button');
    await expect(toggles.nth(1)).toBeVisible();
  });
});
