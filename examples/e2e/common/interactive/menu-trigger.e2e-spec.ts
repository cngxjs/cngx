import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxMenuTrigger wires a button to a popover-hosted CngxMenu.
// Clicking the trigger opens the menu; the keyboard moves the highlight and
// Enter activates the highlighted item and closes the menu.

test.describe('common/interactive/menu-trigger', () => {
  test('dropdown-menu: click opens, ArrowDown navigates, Enter activates', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/menu/trigger/dropdown-menu');

    const trigger = page.getByRole('button', { name: 'Actions' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await trigger.click();

    const menu = page.getByRole('menu', { name: 'File actions' });
    await expect(menu).toBeVisible();
    const idOf = async (name: string) =>
      (await menu.getByRole('menuitem', { name, exact: true }).getAttribute('id'))!;

    // A pointer open highlights nothing; the first ArrowDown lands on New.
    await expect(menu).not.toHaveAttribute('aria-activedescendant', /.+/);
    await page.keyboard.press('ArrowDown');
    await expect(menu).toHaveAttribute('aria-activedescendant', await idOf('New'));
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(menu).toHaveAttribute('aria-activedescendant', await idOf('Save'));
    await page.keyboard.press('Enter');

    const lastAction = page
      .locator('.event-row')
      .filter({ has: page.getByText('Last action', { exact: true }) })
      .locator('.event-value');
    await expect(lastAction).toHaveText('save');
    await expect(menu).toBeHidden();
  });

  test('dropdown-menu: an outside click on another control closes the menu and keeps focus there', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/menu/trigger/dropdown-menu');

    await page.getByRole('button', { name: 'Actions' }).click();
    const menu = page.getByRole('menu', { name: 'File actions' });
    await expect(menu).toBeVisible();

    const density = page.getByRole('button', { name: /Cycle density/ });
    await density.click();
    await expect(menu).toBeHidden();
    await expect(density).toBeFocused();
  });

  test('dropdown-menu: a click on a non-focusable area closes the menu and focuses the trigger', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/menu/trigger/dropdown-menu');

    const trigger = page.getByRole('button', { name: 'Actions' });
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    const menu = page.getByRole('menu', { name: 'File actions' });
    await expect(menu).toBeFocused();

    await page.getByText('Last action', { exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
