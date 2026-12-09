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

test.describe('common/interactive/menu-trigger dismissal and placement', () => {
  test('esc-only-dismissal: an outside click keeps the menu open, Escape closes it and focuses the trigger', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/menu/trigger/esc-only-dismissal');

    const readout = (label: string) =>
      page
        .locator('.event-row')
        .filter({ has: page.getByText(label, { exact: true }) })
        .locator('.event-value');
    const trigger = page.getByRole('button', { name: 'Tutorial menu' });
    await trigger.click();
    const menu = page.getByRole('menu', { name: 'Tutorial steps' });
    await expect(menu).toBeVisible();

    await page
      .locator('h1, body')
      .first()
      .click({ position: { x: 5, y: 5 } });
    await expect(readout('Open')).toHaveText('yes');
    await expect(menu).toBeVisible();

    // The outside click leaves focus on the page, not in the menu; Escape
    // still closes it.
    await expect(menu).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(readout('Open')).toHaveText('no');
    await expect(readout('Last dismissal source')).toHaveText('escape');
    await expect(trigger).toBeFocused();
  });

  test('flip-opt-out: near the bottom edge the bound chain flips, the scoped opt-out keeps its placement', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await gotoDemo(page, 'common/interactive/menu/trigger/flip-opt-out');

    const flipTrigger = page.getByRole('button', { name: 'Binding: flips' });
    const stayTrigger = page.getByRole('button', { name: 'Config: no flip' });
    // Pin both buttons to the bottom edge; click() auto-scroll may centre them.
    await flipTrigger.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const viewportHeight = page.viewportSize()!.height;

    await flipTrigger.click();
    const share = page.getByRole('menu', { name: 'Share' });
    await expect(share).toBeVisible();
    await expect(share.locator('xpath=..')).toHaveClass(/cngx-popover--open/);
    const flipBox = (await flipTrigger.boundingBox())!;
    const shareBox = (await share.boundingBox())!;
    expect(viewportHeight - (flipBox.y + flipBox.height)).toBeLessThan(shareBox.height);
    expect(shareBox.y + shareBox.height).toBeLessThanOrEqual(flipBox.y + 1);
    await page.keyboard.press('Escape');
    await expect(share).toBeHidden();

    await stayTrigger.click();
    const exportMenu = page.getByRole('menu', { name: 'Export' });
    await expect(exportMenu).toBeVisible();
    await expect(exportMenu.locator('xpath=..')).toHaveClass(/cngx-popover--open/);
    const stayBox = (await stayTrigger.boundingBox())!;
    const exportBox = (await exportMenu.boundingBox())!;
    expect(exportBox.y).toBeGreaterThanOrEqual(stayBox.y - 1);
  });
});
