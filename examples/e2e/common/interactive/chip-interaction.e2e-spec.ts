import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxChipInteraction upgrades a CngxChip with role=checkbox,
// aria-checked, click/Space/Enter toggling, and an optional remove flow.

test.describe('common/interactive/chip-interaction', () => {
  test('basic: click + Space + Enter all flip aria-checked', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/chip/interaction/basic-toggle-on-click-space-or-enter');

    const favourite = page.locator('cngx-chip[cngxchipinteraction]').filter({ hasText: 'Favourite' });
    const featured = page.locator('cngx-chip[cngxchipinteraction]').filter({ hasText: 'Featured' });

    // Initial state from signals: favourite=false, featured=true.
    await expect(favourite).toHaveAttribute('role', 'checkbox');
    await expect(favourite).toHaveAttribute('aria-checked', 'false');
    await expect(featured).toHaveAttribute('aria-checked', 'true');

    await favourite.click();
    await expect(favourite).toHaveAttribute('aria-checked', 'true');

    // Space toggles back off.
    await favourite.focus();
    await page.keyboard.press('Space');
    await expect(favourite).toHaveAttribute('aria-checked', 'false');

    // Enter toggles on.
    await page.keyboard.press('Enter');
    await expect(favourite).toHaveAttribute('aria-checked', 'true');

  });

  test('disabled state: toggle locks the chip; clicks no longer flip selection', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/chip/interaction/disabled-state');

    const chip = page.locator('cngx-chip[cngxchipinteraction]').first();
    // Demo starts NOT disabled (locked=false); pressing the toggle locks it.
    await expect(chip).not.toHaveAttribute('aria-disabled', 'true');
    await expect(chip).toHaveAttribute('aria-checked', /.+/);
    const initialSelected = await chip.getAttribute('aria-checked');

    await page.getByRole('button', { name: 'toggle disabled' }).click();
    await expect(chip).toHaveAttribute('aria-disabled', 'true');

    // Disabled chip must ignore click - aria-checked stays the same.
    await chip.click({ force: true });
    expect(await chip.getAttribute('aria-checked')).toBe(initialSelected);

  });

  test('removable: Backspace fires removeRequest and increments the counter', async ({ page }) => {
    await gotoDemo(
      page,
      'common/interactive/chip/interaction/removable-with-removerequest-on-backspace-delete',
    );

    const chip = page.locator('cngx-chip[cngxchipinteraction]').first();
    await chip.focus();

    const counter = page
      .locator('.event-row')
      .filter({ has: page.getByText('remove fired', { exact: true }) })
      .locator('.event-value');
    await expect(counter).toHaveText('0');

    await page.keyboard.press('Backspace');
    await expect(counter).toHaveText('1');

  });

  test('removable: the close button is pointer-only and never toggles the chip', async ({
    page,
  }) => {
    await gotoDemo(
      page,
      'common/interactive/chip/interaction/removable-with-removerequest-on-backspace-delete',
    );

    const chip = page.locator('cngx-chip[cngxchipinteraction]').first();
    const closeBtn = chip.locator('.cngx-chip__remove');
    const counter = page
      .locator('.event-row')
      .filter({ has: page.getByText('remove fired', { exact: true }) })
      .locator('.event-value');

    await expect(chip).toHaveAttribute('aria-keyshortcuts', 'Delete Backspace');
    await expect(closeBtn).toHaveAttribute('tabindex', '-1');
    await expect(closeBtn).toHaveAttribute('aria-hidden', 'true');

    await chip.focus();
    await page.keyboard.press('Tab');
    await expect(closeBtn).not.toBeFocused();
    await expect(chip).not.toBeFocused();

    const selectedBefore = await chip.getAttribute('aria-checked');
    await closeBtn.click();
    await expect(counter).toHaveText('1');
    await expect(chip).toHaveAttribute('aria-checked', selectedBefore ?? 'false');
  });
});
