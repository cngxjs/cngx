import { expect, test } from '../../_test';

import { gotoDemo } from '../../_helpers';

// Story: CngxReorder paired with createChipStripRoving. Alt+Arrow moves the
// focused chip; focus follows the chip into its new slot once the @for has
// re-rendered, so successive presses keep moving the same chip.
test.describe('common/interactive/reorder', () => {
  test('with-chip-strip-roving: focus stays on the moved chip across two Alt+ArrowRight presses', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/reorder/with-chip-strip-roving');

    const chips = page.locator('.cngx-ex-artifact cngx-chip');
    const alice = chips.filter({ hasText: 'Alice' });
    const order = page
      .locator('.event-row')
      .filter({ has: page.getByText('order', { exact: true }) })
      .locator('.event-value');
    await expect(order).toHaveText('Alice, Bob, Charlie, Dani');

    await chips.first().focus();
    await expect(alice).toBeFocused();

    await page.keyboard.press('Alt+ArrowRight');
    await expect(order).toHaveText('Bob, Alice, Charlie, Dani');
    await expect(alice).toBeFocused();
    await expect(alice).toHaveAttribute('data-reorder-index', '1');
    await expect(alice).toHaveAttribute('tabindex', '0');

    await page.keyboard.press('Alt+ArrowRight');
    await expect(order).toHaveText('Bob, Charlie, Alice, Dani');
    await expect(alice).toBeFocused();
    await expect(alice).toHaveAttribute('data-reorder-index', '2');
  });
});

test.describe('common/interactive/reorder pointer-and-keyboard', () => {
  test('pointer-and-keyboard: Alt+ArrowRight moves the focused handle, a handle drag moves its chip', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/reorder/pointer-and-keyboard');

    const readout = (label: string) =>
      page
        .locator('.event-row')
        .filter({ has: page.getByText(label, { exact: true }) })
        .locator('.event-value');
    const order = readout('order');
    const lastMove = readout('last move');
    await expect(order).toHaveText('Alice, Bob, Charlie, Dani, Erin');
    await expect(lastMove).toHaveText('-');

    const moveAlice = page.getByRole('button', { name: 'Move Alice' });
    await moveAlice.focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect(order).toHaveText('Bob, Alice, Charlie, Dani, Erin');
    await expect(lastMove).toHaveText('0 → 1');
    await expect(moveAlice).toBeFocused();

    // CngxReorder captures the pointer and resolves the drop target through
    // document.elementFromPoint on every move, so the gesture steps through
    // the target instead of jumping onto it.
    const source = page.getByRole('button', { name: 'Move Erin' });
    const target = page.locator('.cngx-ex-artifact cngx-chip').first();
    await source.scrollIntoViewIfNeeded();
    await target.scrollIntoViewIfNeeded();
    const from = (await source.boundingBox())!;
    const to = (await target.boundingBox())!;
    const sx = from.x + from.width / 2;
    const sy = from.y + from.height / 2;
    const dx = to.x + to.width / 2;
    const dy = to.y + to.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(sx + ((dx - sx) * i) / steps, sy + ((dy - sy) * i) / steps, { steps: 4 });
    }
    await page.mouse.up();

    await expect(order).toHaveText('Erin, Bob, Alice, Charlie, Dani');
    await expect(lastMove).toHaveText('4 → 0');
  });
});
