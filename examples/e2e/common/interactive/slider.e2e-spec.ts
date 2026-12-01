import type { Locator } from '@playwright/test';
import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxSlider / CngxRangeSlider and their headless track directives.
// role=slider with aria-valuenow, APG keyboard, pointer input on the track.

async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('element has no box');
  }
  return box;
}

test.describe('common/interactive/slider', () => {
  test('single-basic: a click at 75% sets the value under the pointer, Home and End reach the bounds', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/single-basic');
    const slider = page.locator('.cngx-ex-artifact cngx-slider');
    const readout = page.locator('.status-row .event-value');
    await expect(slider).toHaveAttribute('aria-valuenow', '40');

    const box = await boxOf(slider);
    await page.mouse.click(box.x + 0.75 * box.width, box.y + box.height / 2);
    await expect
      .poll(async () => Number(await slider.getAttribute('aria-valuenow')))
      .toBeGreaterThanOrEqual(74);
    const value = Number(await slider.getAttribute('aria-valuenow'));
    expect(value).toBeLessThanOrEqual(76);
    await expect(readout).toHaveText(String(value));

    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
    await slider.press('End');
    await expect(slider).toHaveAttribute('aria-valuenow', '100');
    await expect(readout).toHaveText('100');
  });

  test('keyboard-and-steps: Arrow steps by 5, PageUp jumps 10, End reaches the max', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/keyboard-and-steps');
    const slider = page.getByRole('slider', { name: 'Brightness' });
    await expect(slider).toHaveAttribute('aria-valuenow', '60');

    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '65');
    await slider.press('PageUp');
    await expect(slider).toHaveAttribute('aria-valuenow', '75');
    await slider.press('End');
    await expect(slider).toHaveAttribute('aria-valuenow', '100');
    await expect(slider).toHaveAttribute('aria-valuetext', '100 percent');
  });

  test('vertical-and-ticks: the vertical slider rises on ArrowUp, both sliders label every tick', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/vertical-and-ticks');
    const gain = page.getByRole('slider', { name: 'Gain' });
    const level = page.getByRole('slider', { name: 'Level (ticked)' });
    await expect(gain).toHaveAttribute('aria-orientation', 'vertical');
    await expect(gain).toHaveAttribute('aria-valuenow', '60');

    await gain.press('ArrowUp');
    await expect(gain).toHaveAttribute('aria-valuenow', '70');

    await expect(gain.locator('.cngx-slider__tick-label')).toHaveCount(11);
    await expect(level.locator('.cngx-slider__tick-label')).toHaveCount(11);
  });

  test('thumb-glyph-and-bubble: the grip renders in the thumb, the bubble shows only on focus', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/thumb-glyph-and-bubble');
    const slider = page.getByRole('slider', { name: 'Volume' });
    await expect(slider.locator('.cngx-slider__thumb')).toHaveText('||');

    const bubble = slider.locator('.cngx-slider__bubble');
    await expect(bubble).toHaveCSS('opacity', '0');
    await slider.focus();
    await expect(bubble).toHaveCSS('opacity', '1');
  });

  test('headless-custom-skin: ArrowRight on the track moves the readout by one', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/headless-custom-skin');
    const slider = page.locator('.cngx-ex-artifact [cngxSliderTrack]');
    const readout = page.locator('.status-row .event-value');
    await expect(readout).toHaveText('30');

    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '31');
    await expect(readout).toHaveText('31');
  });

  test('range-two-thumb: each thumb steps by keyboard, cannot cross, and follows a pointer drag', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/range-two-thumb');
    const start = page.getByRole('slider', { name: 'Minimum price' });
    const end = page.getByRole('slider', { name: 'Maximum price' });
    const min = page.locator('.event-grid .event-row').nth(0).locator('.event-value');
    await expect(start).toHaveAttribute('aria-valuenow', '200');
    await expect(end).toHaveAttribute('aria-valuenow', '800');

    await start.press('ArrowRight');
    await expect(start).toHaveAttribute('aria-valuenow', '210');
    await expect(min).toHaveText('210');

    await start.press('End');
    await expect(start).toHaveAttribute('aria-valuenow', '800');
    await expect(end).toHaveAttribute('aria-valuenow', '800');

    await start.press('Home');
    await expect(start).toHaveAttribute('aria-valuenow', '0');

    const track = await boxOf(page.locator('.cngx-ex-artifact cngx-range-slider'));
    const thumb = await boxOf(start);
    const y = thumb.y + thumb.height / 2;
    await page.mouse.move(thumb.x + thumb.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(track.x + 0.4 * track.width, y, { steps: 5 });
    await page.mouse.up();

    await expect
      .poll(async () => Number(await start.getAttribute('aria-valuenow')))
      .toBeGreaterThanOrEqual(390);
    const dragged = Number(await start.getAttribute('aria-valuenow'));
    expect(dragged).toBeLessThanOrEqual(410);
    await expect(min).toHaveText(String(dragged));
    await expect(end).toHaveAttribute('aria-valuenow', '800');
  });

  test('headless-range-custom-skin: ArrowRight on the start thumb moves the min readout', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/headless-range-custom-skin');
    const start = page.getByRole('slider', { name: 'Minimum price' });
    const min = page.locator('.event-grid .event-row').nth(0).locator('.event-value');
    await expect(min).toHaveText('200');

    await start.press('ArrowRight');
    await expect(start).toHaveAttribute('aria-valuenow', '210');
    await expect(min).toHaveText('210');
  });

  test('range-thumb-glyph: the grip renders in both thumbs, the bubble shows only on focus', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/slider/range-thumb-glyph');
    const start = page.getByRole('slider', { name: 'Minimum price' });
    await expect(start).toHaveText('||');
    await expect(page.getByRole('slider', { name: 'Maximum price' })).toHaveText('||');

    const bubble = page.locator('.cngx-ex-artifact cngx-range-slider .cngx-slider__bubble');
    await expect(bubble).toHaveCSS('opacity', '0');
    await start.focus();
    await expect(bubble).toHaveCSS('opacity', '1');
  });
});
