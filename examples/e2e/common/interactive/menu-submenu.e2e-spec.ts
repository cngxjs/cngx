import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxMenu with a nested submenu via CngxMenuItemSubmenu. A root
// leaf reports its value and closes the File menu; hovering Open Recent
// reveals the Recent files menu, and a pick there reports its value and
// closes both menus.

test.describe('common/interactive/menu-submenu', () => {
  test('two-level: a root leaf reports new and closes the File menu', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/menu/submenu/two-level-submenu');

    const fileBtn = page.getByRole('button', { name: 'File' });
    await fileBtn.click();
    const fileMenu = page.getByRole('menu', { name: 'File' });
    await expect(fileMenu).toBeVisible();

    await page.getByRole('menuitem', { name: /New/ }).click();

    const lastAction = page
      .locator('.event-row')
      .filter({ has: page.getByText('Last action', { exact: true }) })
      .locator('.event-value');
    // Web-first: retries until the readout settles. The previous soft-match
    // read the count first and silently asserted '' when the row had not
    // rendered yet, which made this spec flaky rather than strict.
    await expect(lastAction).toHaveText('new');
    await expect(fileMenu).toBeHidden();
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

  test('pointer: hover reveals the Recent files menu, a file pick reports it and closes both menus', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/menu/submenu/two-level-submenu');

    await page.getByRole('button', { name: 'File' }).click();
    const fileMenu = page.getByRole('menu', { name: 'File' });
    await expect(fileMenu).toBeVisible();
    await page.getByRole('menuitem', { name: /Open Recent/ }).hover();
    const recentMenu = page.getByRole('menu', { name: 'Recent files' });
    await expect(recentMenu).toBeVisible();
    const file = page.getByRole('menuitem', { name: 'notes.txt' });
    await expect(file).toBeVisible();
    await file.click();

    const lastAction = page
      .locator('.event-row')
      .filter({ has: page.getByText('Last action', { exact: true }) })
      .locator('.event-value');
    await expect(lastAction).toHaveText('recent:notes.txt');
    await expect(recentMenu).toBeHidden();
    await expect(fileMenu).toBeHidden();
  });
});
