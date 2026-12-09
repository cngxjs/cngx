import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: a search input drives a popover listbox through CngxListboxSearch.
// The term filters the rendered options, an empty result shows the empty
// copy, and ArrowDown + Enter from the input picks the highlighted option.

test.describe('common/interactive/listbox-search', () => {
  test('inline-filter: the term narrows the options, ArrowDown + Enter picks from the input', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/listbox/search/inline-filter');

    const readout = (label: string) =>
      page
        .locator('.event-row')
        .filter({ has: page.getByText(label, { exact: true }) })
        .locator('.event-value');
    const input = page.getByRole('combobox', { name: 'Filter fruit' });
    const listbox = page.getByRole('listbox', { name: 'Fruit' });

    await input.click();
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole('option')).toHaveCount(10);

    await input.fill('ap');
    await expect(readout('Term')).toHaveText('ap');
    await expect(listbox.getByRole('option')).toHaveText(['Apple', 'Apricot', 'Grape']);

    await input.fill('xyz');
    await expect(listbox.getByRole('option')).toHaveCount(0);
    await expect(page.locator('.cngx-ex-artifact').getByText('No matches.', { exact: true })).toBeVisible();

    await input.fill('ban');
    await expect(listbox.getByRole('option')).toHaveText(['Banana']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(readout('Picked')).toHaveText('Banana');
    // The listbox trigger closes on every pick.
    await expect(readout('Open')).toHaveText('no');
    await expect(listbox).toBeHidden();
  });
});
