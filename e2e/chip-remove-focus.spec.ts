import { expect, test } from '@playwright/test';

// Inside an interactive leaf the chip's close button is tabindex="-1" and
// aria-hidden. A mouse click on it must not move DOM focus onto that hidden
// button: CngxChip prevents its mousedown. Runs on every engine of the root
// config, the focus-on-mousedown behaviour differs per engine.

const REMOVABLE =
  '/#/common/interactive/chip/interaction/removable-with-removerequest-on-backspace-delete';

test.describe('chip close button inside an interactive leaf', () => {
  test('a mouse click on the close button keeps focus on the chip', async ({ page }) => {
    await page.goto(REMOVABLE);
    const chip = page.locator('.cngx-ex-artifact cngx-chip[cngxchipinteraction]').first();
    const closeBtn = chip.locator('.cngx-chip__remove');
    const counter = page
      .locator('.event-row')
      .filter({ has: page.getByText('remove fired', { exact: true }) })
      .locator('.event-value');
    await expect(counter).toHaveText('0');

    await chip.focus();
    await expect(chip).toBeFocused();
    await closeBtn.click();

    await expect(counter).toHaveText('1');
    await expect(chip).toBeFocused();
    await expect(closeBtn).not.toBeFocused();
  });
});
