import { expect, test } from '@playwright/test';

// Chromium fires focusout when the focused node is removed, Firefox and WebKit
// fire none; CngxRovingTabindex must hand focus to the successor in both shapes.
// The unit specs only simulate the split, so this runs in every project.

const ROUTE = '/#/common/a11y/roving-tabindex/remove-focused-item';

test.describe('CngxRovingTabindex: removing the focused item', () => {
  test('moves focus to the next item, and to the new last item at the end', async ({ page }) => {
    await page.goto(ROUTE);
    const toolbar = page.locator('.cngx-ex-artifact [role="toolbar"]');
    const items = toolbar.getByRole('button');
    await expect(items).toHaveCount(4);

    await items.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(toolbar.getByRole('button', { name: 'Remove Backend' })).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toHaveAccessibleName('Remove Design');
    await expect(items.nth(1)).toBeFocused();
    await expect(items.nth(1)).toHaveAttribute('tabindex', '0');

    await page.keyboard.press('End');
    await expect(toolbar.getByRole('button', { name: 'Remove Docs' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(items).toHaveCount(2);
    await expect(toolbar.getByRole('button', { name: 'Remove Design' })).toBeFocused();
  });
});
