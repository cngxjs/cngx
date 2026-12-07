import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

test.describe('common/interactive/listbox-trigger', () => {
  test('select-dropdown: click opens listbox, choosing closes and updates label', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/listbox/trigger/select-dropdown');

    const trigger = page.getByRole('button', { name: 'Choose a color' });
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');

    await trigger.click();

    // The listbox lives inside the popover — it must become visible.
    const listbox = page.getByRole('listbox', { name: 'Color' });
    await expect(listbox).toBeVisible();

    const green = page.getByRole('option', { name: 'Green' });
    await green.click();

    // valueChange wires the selection to the demo signal — trigger label
    // and event-grid both reflect the new value.
    await expect(page.getByRole('button', { name: 'Green' })).toBeVisible();
    const selected = page
      .locator('.event-row')
      .filter({ has: page.getByText('Selected', { exact: true }) })
      .locator('.event-value');
    await expect(selected).toHaveText('green');

    // A pointer pick closes like Enter does and hands focus back to the trigger.
    const renamedTrigger = page.getByRole('button', { name: 'Green' });
    await expect(listbox).toBeHidden();
    await expect(renamedTrigger).toBeFocused();
    await expect(renamedTrigger).toHaveAttribute('aria-expanded', 'false');
  });
});
