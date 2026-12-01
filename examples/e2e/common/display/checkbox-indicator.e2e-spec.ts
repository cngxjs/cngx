import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxCheckboxIndicator is a decorative, input-driven atom. The state
// lives in its modifier classes; every indicator is aria-hidden.

test.describe('common/display/checkbox-indicator', () => {
  test('states: each column carries its state class in both variants', async ({ page }) => {
    await gotoDemo(page, 'common/display/checkbox-indicator/states');
    const indicators = page.locator('.cngx-ex-artifact cngx-checkbox-indicator');
    await expect(indicators).toHaveCount(8);

    for (const [row, variant] of ['checkbox', 'checkmark'].entries()) {
      const at = (column: number) => indicators.nth(row * 4 + column);
      for (let column = 0; column < 4; column++) {
        await expect(at(column)).toHaveClass(new RegExp(`cngx-checkbox-indicator--${variant}\\b`));
        await expect(at(column)).toHaveAttribute('aria-hidden', 'true');
      }
      await expect(at(0)).not.toHaveClass(/--checked|--indeterminate|--disabled/);
      await expect(at(1)).toHaveClass(/cngx-checkbox-indicator--checked/);
      await expect(at(1)).not.toHaveClass(/--indeterminate|--disabled/);
      await expect(at(2)).toHaveClass(/cngx-checkbox-indicator--indeterminate/);
      await expect(at(2)).not.toHaveClass(/--checked|--disabled/);
      await expect(at(3)).toHaveClass(/cngx-checkbox-indicator--checked/);
      await expect(at(3)).toHaveClass(/cngx-checkbox-indicator--disabled/);
    }
  });

  test('sizes: rendered width grows from sm to md to lg', async ({ page }) => {
    await gotoDemo(page, 'common/display/checkbox-indicator/sizes');
    const indicators = page.locator('.cngx-ex-artifact cngx-checkbox-indicator');
    await expect(indicators).toHaveCount(3);
    const widths = await Promise.all(
      [0, 1, 2].map(async (i) => (await indicators.nth(i).boundingBox())?.width ?? 0),
    );
    expect(widths[0]).toBeGreaterThan(0);
    expect(widths[1]).toBeGreaterThan(widths[0]);
    expect(widths[2]).toBeGreaterThan(widths[1]);
  });

  test('variant-matrix: one indicator per variant, both checked', async ({ page }) => {
    await gotoDemo(page, 'common/display/checkbox-indicator/variant-matrix');
    const indicators = page.locator('.cngx-ex-artifact cngx-checkbox-indicator');
    await expect(indicators).toHaveCount(2);
    await expect(indicators.nth(0)).toHaveClass(/cngx-checkbox-indicator--checkbox\b/);
    await expect(indicators.nth(0)).not.toHaveClass(/--checkmark/);
    await expect(indicators.nth(1)).toHaveClass(/cngx-checkbox-indicator--checkmark\b/);
    await expect(indicators.nth(1)).not.toHaveClass(/--checkbox\b/);
    for (const i of [0, 1]) {
      await expect(indicators.nth(i)).toHaveClass(/cngx-checkbox-indicator--checked/);
      await expect(indicators.nth(i)).toHaveAttribute('aria-hidden', 'true');
    }
  });

  test('custom-glyph: the heart replaces the check, the ellipsis replaces the dash', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/display/checkbox-indicator/custom-glyph');
    const indicators = page.locator('.cngx-ex-artifact cngx-checkbox-indicator');
    await expect(indicators).toHaveCount(2);
    const [check, dash] = [indicators.nth(0), indicators.nth(1)];

    await expect(check.locator('svg path')).toHaveCount(1);
    await expect(check.locator('.cngx-checkbox-indicator__check')).toHaveCount(0);
    await expect(dash.locator('svg circle')).toHaveCount(3);
    await expect(dash.locator('.cngx-checkbox-indicator__dash')).toHaveCount(0);
    await expect(check).toHaveAttribute('aria-hidden', 'true');
    await expect(dash).toHaveAttribute('aria-hidden', 'true');
  });
});
