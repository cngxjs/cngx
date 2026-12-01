import { expect, test } from '../../_test';
import { describedText, gotoDemo } from '../../_helpers';

// Story: CngxToggle is a switch atom. role=switch, aria-checked toggles.

test.describe('common/interactive/toggle', () => {
  test('basic two-way: click flips aria-checked', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/toggle/basic-two-way-binding');
    const toggle = page.getByRole('switch').first();
    await expect(toggle).toHaveAttribute('aria-checked', /.+/);
    const initial = await toggle.getAttribute('aria-checked');
    await toggle.click();
    await expect(toggle).not.toHaveAttribute('aria-checked', initial!);
  });

  test('basic two-way: switch derives its accessible name from the projected label', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/toggle/basic-two-way-binding');
    // Real-browser AccName check: Chrome does not recurse name-from-contents
    // into the nested label span for role=switch, so this is empty without the
    // aria-labelledby wiring. jsdom cannot compute this — the unit spec only
    // proves the wiring.
    const toggle = page.getByRole('switch').first();
    await expect(toggle).toHaveAccessibleName('Receive e-mail notifications');
  });

  test('disabled with reason: unlocking drops aria-disabled and restores activation', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/toggle/disabled-with-reason');
    const toggle = page.getByRole('switch', { name: 'Dark mode' });
    await page.getByRole('button', { name: 'Lock OS preference' }).click();
    await expect(toggle).toHaveAttribute('aria-disabled', 'true');

    await page.getByRole('button', { name: 'Unlock OS preference' }).click();
    await expect(toggle).not.toHaveAttribute('aria-disabled', 'true');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(await describedText(page, toggle)).toBeNull();
  });

  test('disabled with reason: the locked switch stays focusable and refuses activation', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/toggle/disabled-with-reason');
    await page.getByRole('button', { name: 'Lock OS preference' }).click();

    const toggle = page.getByRole('switch', { name: 'Dark mode' });
    await expect(toggle).toHaveAttribute('aria-disabled', 'true');
    await expect(toggle).toHaveAttribute('tabindex', '0');
    const checked = await toggle.getAttribute('aria-checked');

    await toggle.focus();
    await expect(toggle).toBeFocused();
    await toggle.click({ force: true });
    await toggle.press('Space');
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-checked', checked!);
    expect(await describedText(page, toggle)).toBe('Locked by your OS preference');
  });

  test('custom thumb-glyph: each glyph renders inside its thumb, the default thumb stays empty', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/toggle/custom-thumb-glyph');
    const thumbs = page.locator('.cngx-ex-artifact cngx-toggle .cngx-toggle__thumb');
    await expect(thumbs).toHaveCount(3);
    await expect(thumbs.nth(0)).toHaveText('\u2605');
    await expect(thumbs.nth(1)).toHaveText('\u2713');
    await expect(thumbs.nth(2).locator('*')).toHaveCount(0);
  });

  test('label-position: "before" puts the label left of the track, the default right of it', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/toggle/label-position');
    const before = page.locator('.cngx-ex-artifact cngx-toggle.cngx-toggle--label-before');
    const after = page.locator('.cngx-ex-artifact cngx-toggle:not(.cngx-toggle--label-before)');
    await expect(before).toHaveCount(1);
    await expect(after).toHaveCount(1);

    const boxes = async (toggle: typeof before) => {
      const label = await toggle.locator('.cngx-toggle__label').boundingBox();
      const track = await toggle.locator('.cngx-toggle__track').boundingBox();
      if (!label || !track) {
        throw new Error('cngx-toggle label or track has no box');
      }
      return { label, track };
    };
    const b = await boxes(before);
    expect(b.label.x + b.label.width).toBeLessThanOrEqual(b.track.x);
    const a = await boxes(after);
    expect(a.track.x + a.track.width).toBeLessThanOrEqual(a.label.x);
  });

  // Regression: the thumb inset is the geometric centring inset
  // ((track-height - thumb-size) / 2 = 2px), NOT a density spacing rung. A
  // density sweep once anchored it to --cngx-space-xs (4px at comfortable),
  // which pushed the thumb off-centre to the track's bottom edge (empty space
  // above it). This guard measures the real geometry: the thumb sits centred in
  // the track, and a density swap does NOT move it.
  test('thumb stays vertically centred in the track at any density', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/toggle/basic-two-way-binding');
    await expect(page.getByRole('switch').first()).toBeVisible();

    const readGaps = () =>
      page.evaluate(() => {
        const host = document.querySelector('.cngx-toggle')!;
        const track = host.querySelector('.cngx-toggle__track')!;
        const thumb = host.querySelector('.cngx-toggle__thumb')!;
        const t = track.getBoundingClientRect();
        const h = thumb.getBoundingClientRect();
        return {
          topGap: Number((h.top - t.top).toFixed(2)),
          bottomGap: Number((t.bottom - h.bottom).toFixed(2)),
        };
      });

    // Comfortable (default): 20px track, 16px thumb -> 2px inset top and bottom.
    const comfortable = await readGaps();
    expect(comfortable.topGap, 'thumb block-start inset != 2px (off-centre)').toBeCloseTo(2, 1);
    expect(
      Math.abs(comfortable.topGap - comfortable.bottomGap),
      'thumb not vertically centred in the track',
    ).toBeLessThanOrEqual(0.5);

    // The inset is geometric, so a density swap must leave it unchanged - the
    // bug was it tracked the density scale and grew at comfortable/spacious.
    await page.evaluate(() => document.documentElement.setAttribute('data-density', 'spacious'));
    const spacious = await readGaps();
    expect(spacious.topGap, 'thumb inset drifted under [data-density=spacious]').toBeCloseTo(2, 1);
    expect(
      Math.abs(spacious.topGap - spacious.bottomGap),
      'thumb off-centre at spacious density',
    ).toBeLessThanOrEqual(0.5);
    await page.evaluate(() => document.documentElement.removeAttribute('data-density'));
  });
});
