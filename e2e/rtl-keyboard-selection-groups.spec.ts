import { expect, test, type Page } from '@playwright/test';

// RTL keyboard contracts for the horizontal selection groups: they compose
// CngxRovingTabindex, whose inline arrows flip under html[dir="rtl"] (the
// flip itself is unit-covered in roving-tabindex.directive.spec.ts). Under
// rtl ArrowLeft moves to the next item and ArrowRight back. Mirrors the
// runtime-flip pattern in e2e/rtl-keyboard-slider-reorder.spec.ts.

const RADIO = '/#/common/interactive/radio/orientation-horizontal';
const BUTTON_TOGGLE = '/#/common/interactive/button-toggle/group/basic-view-switcher';
const MULTI_TOGGLE = '/#/common/interactive/button-toggle/multi-group/basic-multi-filter-toolbar';

function setRtl(page: Page): Promise<void> {
  return page.locator('html').evaluate((el) => el.setAttribute('dir', 'rtl'));
}

test.describe('RTL keyboard navigation: selection groups', () => {
  test('radio group: ArrowLeft checks the next radio, ArrowRight the previous one', async ({
    page,
  }) => {
    await page.goto(RADIO);
    await setRtl(page);
    const group = page.locator('.cngx-ex-artifact cngx-radio-group');
    const card = group.getByRole('radio', { name: 'Card' });
    const cash = group.getByRole('radio', { name: 'Cash' });
    await card.click();
    await expect(card).toHaveAttribute('aria-checked', 'true');

    await card.press('ArrowLeft');
    await expect(cash).toBeFocused();
    await expect(cash).toHaveAttribute('aria-checked', 'true');
    await expect(card).toHaveAttribute('aria-checked', 'false');

    await cash.press('ArrowRight');
    await expect(card).toBeFocused();
    await expect(card).toHaveAttribute('aria-checked', 'true');
  });

  test('button toggle group: ArrowLeft selects the next toggle, ArrowRight the previous one', async ({
    page,
  }) => {
    await page.goto(BUTTON_TOGGLE);
    await setRtl(page);
    const group = page.locator('.cngx-ex-artifact cngx-button-toggle-group');
    const grid = group.getByRole('radio', { name: 'Grid' });
    const list = group.getByRole('radio', { name: 'List' });
    await expect(grid).toHaveAttribute('aria-checked', 'true');
    await grid.focus();

    await grid.press('ArrowLeft');
    await expect(list).toBeFocused();
    await expect(list).toHaveAttribute('aria-checked', 'true');

    await list.press('ArrowRight');
    await expect(grid).toBeFocused();
    await expect(grid).toHaveAttribute('aria-checked', 'true');
  });

  test('multi toggle group: ArrowLeft and ArrowRight move focus without toggling', async ({
    page,
  }) => {
    await page.goto(MULTI_TOGGLE);
    await setRtl(page);
    const group = page.locator('.cngx-ex-artifact cngx-button-multi-toggle-group');
    const open = group.getByRole('button', { name: 'Open' });
    const closed = group.getByRole('button', { name: 'Closed' });
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(closed).toHaveAttribute('aria-pressed', 'false');
    await open.focus();

    await open.press('ArrowLeft');
    await expect(closed).toBeFocused();
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(closed).toHaveAttribute('aria-pressed', 'false');

    await closed.press('ArrowRight');
    await expect(open).toBeFocused();
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(closed).toHaveAttribute('aria-pressed', 'false');
  });
});
