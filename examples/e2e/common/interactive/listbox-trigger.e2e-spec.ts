import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

test.describe('common/interactive/listbox-trigger', () => {
  test('select-dropdown: click opens listbox, choosing closes and updates label', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/listbox/trigger/select-dropdown');

    const trigger = page.getByRole('combobox', { name: 'Color' });
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    await expect(trigger).toHaveText('Choose a color');

    await trigger.click();

    const listbox = page.getByRole('listbox', { name: 'Color' });
    await expect(listbox).toBeVisible();

    await page.getByRole('option', { name: 'Green' }).click();

    // valueChange wires the selection to the demo signal: trigger label
    // and event-grid both reflect the new value.
    await expect(trigger).toHaveText('Green');
    const selected = page
      .locator('.event-row')
      .filter({ has: page.getByText('Selected', { exact: true }) })
      .locator('.event-value');
    await expect(selected).toHaveText('green');

    // A pointer pick closes like Enter does and hands focus back to the trigger.
    await expect(listbox).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('select-dropdown: aria-controls names the listbox element', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/listbox/trigger/select-dropdown');
    const trigger = page.getByRole('combobox', { name: 'Color' });
    const id = await trigger.getAttribute('aria-controls');
    expect(id).toBeTruthy();
    await expect(page.locator(`[id="${id}"]`)).toHaveAttribute('role', 'listbox');
  });

  test('select-dropdown: a click outside the panel closes it', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/listbox/trigger/select-dropdown');
    const trigger = page.getByRole('combobox', { name: 'Color' });
    await trigger.click();
    const listbox = page.getByRole('listbox', { name: 'Color' });
    await expect(listbox).toBeVisible();

    await page.mouse.click(5, 5);
    await expect(listbox).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
