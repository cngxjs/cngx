import type { Locator } from '@playwright/test';
import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxRadioIndicator is a decorative dot-in-circle atom. Mirrors
// CngxCheckboxIndicator. Pure visual — aria-hidden, no outputs.

// The default dot is always in the DOM (unless a dotGlyph replaces it):
// unchecked it is scale(0), checked it scales in through a transition, so its
// painted width is the observable, polled while the transition runs.
function dotWidth(indicator: Locator): Promise<number> {
  return indicator
    .locator('.cngx-radio-indicator__dot')
    .boundingBox()
    .then((box) => box?.width ?? 0);
}

test.describe('common/display/radio-indicator', () => {
  test('default unchecked vs checked: only the checked indicator paints its dot', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/display/radio-indicator/default-unchecked-vs-checked');

    const indicators = page.locator('.cngx-ex-artifact cngx-radio-indicator');
    await expect(indicators).toHaveCount(2);
    const [unchecked, checked] = [indicators.nth(0), indicators.nth(1)];
    await expect(checked).toHaveClass(/cngx-radio-indicator--checked/);
    await expect(unchecked).not.toHaveClass(/cngx-radio-indicator--checked/);
    await expect.poll(() => dotWidth(checked)).toBeGreaterThan(0);
    await expect.poll(() => dotWidth(unchecked)).toBe(0);
    await expect(checked).toHaveAttribute('aria-hidden', 'true');
    await expect(unchecked).toHaveAttribute('aria-hidden', 'true');
  });

  test('sizes: rendered width grows from sm to md to lg', async ({ page }) => {
    await gotoDemo(page, 'common/display/radio-indicator/sizes');
    const indicators = page.locator('.cngx-ex-artifact cngx-radio-indicator');
    await expect(indicators).toHaveCount(3);
    const widths = await Promise.all(
      [0, 1, 2].map(async (i) => (await indicators.nth(i).boundingBox())?.width ?? 0),
    );
    expect(widths[0]).toBeGreaterThan(0);
    expect(widths[1]).toBeGreaterThan(widths[0]);
    expect(widths[2]).toBeGreaterThan(widths[1]);
  });

  test('disabled: both carry --disabled, only the checked one is checked and paints its dot', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/display/radio-indicator/disabled');
    const indicators = page.locator('.cngx-ex-artifact cngx-radio-indicator');
    await expect(indicators).toHaveCount(2);
    const [checked, unchecked] = [indicators.nth(0), indicators.nth(1)];
    await expect(checked).toHaveClass(/cngx-radio-indicator--disabled/);
    await expect(unchecked).toHaveClass(/cngx-radio-indicator--disabled/);
    await expect(checked).toHaveClass(/cngx-radio-indicator--checked/);
    await expect(unchecked).not.toHaveClass(/cngx-radio-indicator--checked/);
    await expect.poll(() => dotWidth(checked)).toBeGreaterThan(0);
    await expect.poll(() => dotWidth(unchecked)).toBe(0);
  });

  test('custom-dotglyph: the checked indicator renders the glyph, the unchecked one none', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/display/radio-indicator/custom-dotglyph');
    const indicators = page.locator('.cngx-ex-artifact cngx-radio-indicator');
    await expect(indicators).toHaveCount(2);
    await expect(indicators.nth(0).locator('.cngx-radio-indicator__glyph')).toHaveText('\u2605');
    await expect(indicators.nth(1).locator('.cngx-radio-indicator__glyph')).toHaveCount(0);
  });

  test('theming-via-css-custom-properties: each checked indicator paints its own dot colour', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/display/radio-indicator/theming-via-css-custom-properties');
    const dots = page.locator('.cngx-ex-artifact cngx-radio-indicator .cngx-radio-indicator__dot');
    await expect(dots).toHaveCount(3);
    const fills = await dots.evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
    expect(new Set(fills).size).toBe(3);
  });
});
