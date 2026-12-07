import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxMenu with a nested submenu via CngxMenuItemSubmenu. Clicking
// the parent item reveals the child menu; activating an item closes both.

test.describe('common/interactive/menu-submenu', () => {
  test('two-level: opening File reveals Open Recent submenu', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/menu/submenu/two-level-submenu');

    const fileBtn = page.getByRole('button', { name: 'File' });
    await fileBtn.click();
    const fileMenu = page.getByRole('menu', { name: 'File' });
    await expect(fileMenu).toBeVisible();

    // Hover the parent submenu item to reveal the child.
    const openRecent = page.getByRole('menuitem', { name: /Open Recent/ });
    await openRecent.hover();

    // Activate a leaf — both menus close, lastAction updates.
    const newItem = page.getByRole('menuitem', { name: /New/ });
    await newItem.click();

    const lastAction = page
      .locator('.event-row')
      .filter({ has: page.getByText('Last action', { exact: true }) })
      .locator('.event-value');
    // Web-first: retries until the readout settles. The previous soft-match
    // read the count first and silently asserted '' when the row had not
    // rendered yet, which made this spec flaky rather than strict.
    await expect(lastAction).toHaveText('new');

  });

  test('keyboard: ArrowRight focuses the Recent files menu, ArrowLeft returns to File', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/menu/submenu/two-level-submenu');

    await page.getByRole('button', { name: 'File' }).focus();
    await page.keyboard.press('ArrowDown');
    const fileMenu = page.getByRole('menu', { name: 'File' });
    await expect(fileMenu).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    const recentMenu = page.getByRole('menu', { name: 'Recent files' });
    await expect(recentMenu).toBeFocused();
    const firstFileId = await page.getByRole('menuitem', { name: 'plan.md' }).getAttribute('id');
    await expect(recentMenu).toHaveAttribute('aria-activedescendant', firstFileId ?? '');

    await page.keyboard.press('ArrowLeft');
    await expect(recentMenu).toBeHidden();
    await expect(fileMenu).toBeFocused();
  });

  test('pointer: a click on a file in the sibling submenu panel activates it', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/menu/submenu/two-level-submenu');

    await page.getByRole('button', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: /Open Recent/ }).hover();
    const file = page.getByRole('menuitem', { name: 'notes.txt' });
    await expect(file).toBeVisible();
    await file.click();

    const lastAction = page
      .locator('.event-row')
      .filter({ has: page.getByText('Last action', { exact: true }) })
      .locator('.event-value');
    await expect(lastAction).toHaveText('recent:notes.txt');
  });
});
