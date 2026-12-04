import { expect, test, type Page } from '@playwright/test';

// RTL keyboard contracts for the horizontal selection groups (radio, button
// toggle, multi toggle, chip group, multi chip group): they compose
// CngxRovingTabindex, whose inline arrows flip under html[dir="rtl"] (the
// flip itself is unit-covered in roving-tabindex.directive.spec.ts). Under
// rtl ArrowLeft moves to the next item and ArrowRight back. Mirrors the
// runtime-flip pattern in e2e/rtl-keyboard-slider-reorder.spec.ts.

const RADIO = '/#/common/interactive/radio/orientation-horizontal';
const BUTTON_TOGGLE = '/#/common/interactive/button-toggle/group/basic-view-switcher';
const MULTI_TOGGLE = '/#/common/interactive/button-toggle/multi-group/basic-multi-filter-toolbar';
const CHIP_GROUP = '/#/common/interactive/chip/group/basic-pick-exactly-one-size';
const MULTI_CHIP_GROUP =
  '/#/common/interactive/chip/multi-group/multi-select-chips-with-selection-count';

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

  test('chip group: ArrowLeft moves focus to the next chip, ArrowRight back, selection unchanged', async ({
    page,
  }) => {
    await page.goto(CHIP_GROUP);
    await setRtl(page);
    const group = page.locator('.cngx-ex-artifact cngx-chip-group');
    const md = group.getByRole('option', { name: 'MD' });
    const lg = group.getByRole('option', { name: 'LG' });
    await expect(md).toHaveAttribute('aria-selected', 'true');
    // focus(), not click(): a click would toggle the selected chip off.
    await md.focus();

    await md.press('ArrowLeft');
    await expect(lg).toBeFocused();
    await expect(md).toHaveAttribute('aria-selected', 'true');
    await expect(lg).toHaveAttribute('aria-selected', 'false');

    await lg.press('ArrowRight');
    await expect(md).toBeFocused();
    await expect(md).toHaveAttribute('aria-selected', 'true');
  });

  test('multi chip group: ArrowLeft and ArrowRight move focus without toggling', async ({
    page,
  }) => {
    await page.goto(MULTI_CHIP_GROUP);
    await setRtl(page);
    const group = page.locator('.cngx-ex-artifact cngx-multi-chip-group');
    const urgent = group.getByRole('option', { name: 'urgent' });
    const review = group.getByRole('option', { name: 'review' });
    const blocker = group.getByRole('option', { name: 'blocker' });
    await expect(urgent).toHaveAttribute('aria-selected', 'true');
    await expect(review).toHaveAttribute('aria-selected', 'true');
    await urgent.focus();

    await urgent.press('ArrowLeft');
    await expect(review).toBeFocused();
    await review.press('ArrowRight');
    await expect(urgent).toBeFocused();

    await expect(urgent).toHaveAttribute('aria-selected', 'true');
    await expect(review).toHaveAttribute('aria-selected', 'true');
    await expect(blocker).toHaveAttribute('aria-selected', 'false');
  });
});
