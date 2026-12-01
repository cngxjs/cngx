import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxCheckbox is a single-value boolean atom with tristate ARIA.

test.describe('common/interactive/checkbox', () => {
  test('basic two-way: click toggles aria-checked and the bound signal', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/checkbox/base/basic-two-way-binding');

    const checkbox = page.locator('cngx-checkbox').first();
    await expect(checkbox).toHaveAttribute('aria-checked', 'false');
    await checkbox.click();
    await expect(checkbox).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('p.demo-checkbox-caption')).toContainText('true');

  });

  test('disabled: all three states carry aria-disabled, stay out of the tab order and ignore clicks', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/checkbox/base/disabled');
    const checkboxes = page.locator('.cngx-ex-artifact cngx-checkbox');
    await expect(checkboxes).toHaveCount(3);
    const states = ['true', 'false', 'mixed'];
    for (const [i, state] of states.entries()) {
      const checkbox = checkboxes.nth(i);
      await expect(checkbox).toHaveAttribute('aria-disabled', 'true');
      await expect(checkbox).toHaveAttribute('aria-checked', state);
      await expect(checkbox).toHaveAttribute('tabindex', '-1');
      await checkbox.click({ force: true });
      await expect(checkbox).toHaveAttribute('aria-checked', state);
    }
  });

  test('disabled without a reason: leaves the tab order and a click changes nothing', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/checkbox/base/disabled');
    const checkbox = page.locator('cngx-checkbox').first();
    await expect(checkbox).toHaveAttribute('tabindex', '-1');
    const checked = await checkbox.getAttribute('aria-checked');
    await checkbox.click({ force: true });
    await expect(checkbox).toHaveAttribute('aria-checked', checked!);
  });

  test('custom-check-dash-glyphs: the glyphs replace the default check and dash', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/checkbox/base/custom-check-dash-glyphs');
    const indicators = page.locator('.cngx-ex-artifact cngx-checkbox cngx-checkbox-indicator');
    await expect(indicators).toHaveCount(2);
    await expect(indicators.nth(0)).toHaveText('\u2605');
    await expect(indicators.nth(0).locator('.cngx-checkbox-indicator__check')).toHaveCount(0);
    await expect(indicators.nth(1)).toHaveText('~');
    await expect(indicators.nth(1).locator('.cngx-checkbox-indicator__dash')).toHaveCount(0);
  });

  test('tri-state select-all: master + leaves render with valid aria-checked values', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/checkbox/base/tri-state-select-all-pattern');
    const checkboxes = page.locator('cngx-checkbox');
    await expect(checkboxes.nth(1)).toBeVisible();

    // Each checkbox carries one of the valid aria-checked values.
    // evaluateAll does not retry; wait for the render first.
    await expect(checkboxes.first()).toBeVisible();
    const states = await checkboxes.evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).getAttribute('aria-checked')),
    );
    for (const v of states) {
      expect(['true', 'false', 'mixed']).toContain(v);
    }

  });
});
