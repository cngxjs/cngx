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

  test('disabled with reason: page renders with at least one switch', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/toggle/disabled-with-reason');
    await expect(page.getByRole('switch')).not.toHaveCount(0);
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

  test('custom thumb-glyph: glyph slot renders', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/toggle/custom-thumb-glyph');
    await expect(page.getByRole('switch')).not.toHaveCount(0);
  });

  test('label-position: variants render', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/toggle/label-position');
    await expect(page.getByRole('switch')).not.toHaveCount(0);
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
