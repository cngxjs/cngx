import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: two CngxListbox instances share one value signal through [(value)],
// so a pick in either list selects the same option in the other.

test.describe('common/interactive/listbox', () => {
  test('synced-listboxes: a pick in either list selects the same option in the other', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/listbox/base/synced-listboxes');

    const a = page.getByRole('listbox', { name: 'Size A' });
    const b = page.getByRole('listbox', { name: 'Size B' });
    const pick = page
      .locator('.event-row')
      .filter({ has: page.getByText('shared pick()', { exact: true }) })
      .locator('.event-value');

    await a.getByRole('option', { name: 'Medium' }).click();
    await expect(b.getByRole('option', { name: 'Medium' })).toHaveAttribute('aria-selected', 'true');
    await expect(pick).toHaveText('m');

    await b.focus();
    await page.keyboard.press('ArrowDown');
    await expect(b).toHaveAttribute(
      'aria-activedescendant',
      (await b.getByRole('option', { name: 'Small' }).getAttribute('id'))!,
    );
    await page.keyboard.press('Enter');
    await expect(pick).toHaveText('s');
    await expect(a.getByRole('option', { name: 'Small' })).toHaveAttribute('aria-selected', 'true');
    await expect(a.getByRole('option', { name: 'Medium' })).toHaveAttribute('aria-selected', 'false');
  });
});
