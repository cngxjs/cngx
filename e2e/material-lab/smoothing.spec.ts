import { expect, test, type Page } from '@playwright/test';

// Text smoothing pairs of /material-lab (forms page). Material renders these
// twins with grayscale smoothing (`-webkit-font-smoothing: antialiased`,
// `-moz-osx-font-smoothing: grayscale`); without it the same weight reads
// bolder on macOS. Each bridge maps it onto the cngx element that matches the
// twin's, never onto the theme host. The pin compares the text element of
// both sides on both properties: chromium and webkit report the -webkit one,
// firefox on macOS the -moz one, and each side must report the same value.

/** Both smoothing properties of the first match of `selector`. */
function smoothing(page: Page, selector: string): Promise<string[]> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return ['-webkit-font-smoothing', '-moz-osx-font-smoothing'].map((p) =>
        style.getPropertyValue(p).trim(),
      );
    });
}

async function expectSameSmoothing(page: Page, mat: string, cngx: string): Promise<void> {
  const expected = await smoothing(page, mat);
  // The twin sets it in every engine that supports either property, so an
  // all-empty read means the engine reports neither and the pin proves nothing.
  expect(expected.some((v) => v === 'antialiased' || v === 'grayscale'), mat).toBe(true);
  expect(await smoothing(page, cngx), `${cngx} vs ${mat}`).toEqual(expected);
}

test.describe('material lab text smoothing pairs', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/material-lab');
    await expect(page.locator('cngx-select.probe-cngx').first()).toBeVisible();
    // The page links its bundle at runtime: read nothing before it is parsed.
    await page.waitForFunction(() =>
      Array.from(document.styleSheets).some((sheet) =>
        sheet.href?.endsWith('/material-lab-theme.css'),
      ),
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.evaluate(async () => {
      const finite = (): Animation[] =>
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
      for (let pending = finite(); pending.length > 0; pending = finite()) {
        await Promise.all(pending.map((a) => a.finished.catch(() => undefined)));
      }
    });
  });

  test('field: the label renders like the mat-form-field label', async ({ page }) => {
    await expectSameSmoothing(page, 'mat-form-field mat-label', 'cngx-form-field label');
  });

  test('select: the trigger renders like the mat-select trigger', async ({ page }) => {
    await expectSameSmoothing(
      page,
      'mat-select.probe-mat .mat-mdc-select-trigger',
      'cngx-select.probe-cngx .cngx-select__trigger',
    );
  });

  // The cngx panel is a DOM descendant of the select host, so its rows take
  // the smoothing of the host arm.
  test('option: the panel rows render like the mat-option rows', async ({ page }) => {
    await page.locator('mat-select.probe-mat').first().click();
    await expect(page.locator('.mat-mdc-option').first()).toBeVisible();
    const mat = await smoothing(page, '.mat-mdc-option');
    await page.keyboard.press('Escape');
    await expect(page.locator('.mat-mdc-option')).toHaveCount(0);

    await page.locator('cngx-select.probe-cngx').first().click();
    await expect(page.locator('.cngx-select__option').first()).toBeVisible();
    expect(mat.some((v) => v === 'antialiased' || v === 'grayscale')).toBe(true);
    expect(await smoothing(page, '.cngx-select__option')).toEqual(mat);
  });

  test('paginator: the page buttons render like the mat-paginator text', async ({ page }) => {
    await expectSameSmoothing(
      page,
      'mat-paginator.probe-mat .mat-mdc-paginator-range-label',
      'cngx-paginator.probe-cngx .cngx-paginator__page',
    );
  });

  test('tabs: the tab labels render like the mat-tab labels', async ({ page }) => {
    await expectSameSmoothing(
      page,
      'mat-tab-group.probe-mat .mdc-tab__text-label',
      'cngx-tab-group.probe-cngx .cngx-tabs__tab',
    );
  });
});
