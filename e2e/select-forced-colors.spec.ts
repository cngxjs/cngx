import { expect, test, type Locator, type Page } from '@playwright/test';

// Forced-colors (Windows High Contrast Mode) smoke for the select family's I5
// and further-C findings. Runs the real forced palette, not the static
// coverage guard. `e2e/forced-colors.spec.ts` (strand A) owns the trigger and
// the active-row Highlight plate; this spec owns:
//   - I5: a selected-but-not-active option must stay distinguishable from the
//     active row - a 2px CanvasText inline-start bar - and the active row
//     carries a HighlightText outline inside its plate.
//   - the select family's own forced-colors rule paints the highlighted flat
//     option and the shell's declarative option in the Highlight pair, keyed on
//     the atom class so it does not rely on the common listbox stylesheet.
// The disabled reorder move button (further C) is a touch-floor-only button, so
// its GrayText check lives in a direct component mount at
// shared/internal/reorder-list/reorder-list-forced-colors.geometry.spec.ts.
//
// Skipped on WebKit: under emulation it matches `(forced-colors: active)` but
// forces no colours (measured 2026-11-30), so the UA repaint these rows rely
// on is unverifiable there. Chromium and Firefox force the palette.

test.describe('select forced-colors (WHCM) row paint', () => {
  test.skip(
    ({ browserName }) => browserName === 'webkit',
    'emulated WebKit matches (forced-colors: active) but forces no colours (measured 2026-11-30)',
  );

  const openForced = async (page: Page, url: string): Promise<void> => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(url);
  };

  // Resolve the system-colour palette once in the page, so assertions compare
  // against live keywords rather than hardcoded values.
  const systemColours = (page: Page) =>
    page.evaluate(() => {
      const read = (value: string): string => {
        const probe = document.createElement('span');
        probe.style.color = value;
        document.body.appendChild(probe);
        const resolved = getComputedStyle(probe).color;
        probe.remove();
        return resolved;
      };
      return {
        canvasText: read('CanvasText'),
        grayText: read('GrayText'),
        highlightText: read('HighlightText'),
        highlight: (() => {
          const probe = document.createElement('span');
          probe.style.backgroundColor = 'Highlight';
          document.body.appendChild(probe);
          const value = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return value;
        })(),
      };
    });

  const style = (locator: Locator, properties: readonly string[]) =>
    locator.evaluate((el, props) => {
      const cs = getComputedStyle(el as Element);
      return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
    }, properties);

  async function openPanel(page: Page, triggerSelector = '.cngx-select__trigger'): Promise<void> {
    const trigger = page.locator(`.cngx-ex-artifact ${triggerSelector}`).first();
    await expect(trigger).toBeVisible();
    await trigger.click();
  }

  // I5 - selected-but-not-active option keeps a 2px CanvasText inline-start
  // bar. The route pre-seeds several values, so a selected-not-active row is on
  // screen as soon as the panel opens (no fragile click sequence).
  test('a selected, not active option keeps a CanvasText inline-start bar', async ({ page }) => {
    await openForced(page, '/#/forms/select/multi-select/multi-chip-overflow-truncate');
    await openPanel(page, '.cngx-multi-select__trigger');
    const selected = page
      .locator('.cngx-ex-artifact .cngx-select__option--selected:not(.cngx-option--highlighted)')
      .first();
    await expect(selected).toBeVisible();
    const sys = await systemColours(page);
    const s = await style(selected, ['border-inline-start-width', 'border-inline-start-color']);
    expect(parseFloat(s['border-inline-start-width'])).toBeGreaterThanOrEqual(2);
    expect(s['border-inline-start-color']).toBe(sys.canvasText);
  });

  // I5 - the active row carries a HighlightText outline inside its Highlight plate.
  test('the active option row draws a HighlightText outline inside its plate', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/clearable');
    await openPanel(page);
    // The route pre-seeds "red", so "Red" is highlighted on open. Wait for it so
    // the keystroke lands on rendered rows, then pin the row it moves to.
    await expect(
      page.locator('.cngx-ex-artifact .cngx-option--highlighted', { hasText: 'Red' }),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-ex-artifact .cngx-option--highlighted', {
      hasText: 'Green',
    });
    await expect(active).toBeVisible();
    const sys = await systemColours(page);
    const s = await style(active, ['outline-style', 'outline-color']);
    expect(s['outline-style']).toBe('solid');
    expect(s['outline-color']).toBe(sys.highlightText);
  });

  // The bare checkmark paints the primary through the indicator token, and a
  // selected row opts out of forcing for its bar, so the primary leaked onto
  // the glyph. Once the cursor leaves "Red", its glyph takes the row ink. The
  // examples app loads the listbox skin, which paints a selected row as a
  // Highlight plate, so the ink is HighlightText; without the skin it is
  // CanvasText (select-forced-cursor.geometry.spec.ts pins both).
  test('a selected, not active option paints its check glyph in the row ink', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/clearable');
    await openPanel(page);
    await expect(
      page.locator('.cngx-ex-artifact .cngx-option--highlighted', { hasText: 'Red' }),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(
      page.locator('.cngx-ex-artifact .cngx-option--highlighted', { hasText: 'Green' }),
    ).toBeVisible();
    const row = page.locator(
      '.cngx-ex-artifact .cngx-select__option--selected:not(.cngx-option--highlighted)',
      { hasText: 'Red' },
    );
    const glyph = row.locator('.cngx-checkbox-indicator__check');
    await expect(glyph).toBeVisible();
    const sys = await systemColours(page);
    const rowInk = await style(row, ['color']);
    const s = await style(glyph, ['color']);
    expect(rowInk['color']).toBe(sys.highlightText);
    expect(s['color']).toBe(sys.highlightText);
  });

  // further C - a disabled reorder move button fades to GrayText: the keyboard
  // move buttons only render under the touch floor, so that check lives in a
  // direct component mount at
  // shared/internal/reorder-list/reorder-list-forced-colors.geometry.spec.ts.

  // verify first - the select family's own rule paints the highlighted flat
  // option in the Highlight pair (ownership independent of the listbox CSS).
  test('a flat select option highlights with the Highlight pair', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/clearable');
    await openPanel(page);
    // The route pre-seeds "red", so "Red" is highlighted on open. Wait for it so
    // the keystroke lands on rendered rows, then pin the row it moves to.
    await expect(
      page.locator('.cngx-ex-artifact .cngx-option--highlighted', { hasText: 'Red' }),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-ex-artifact .cngx-option--highlighted', {
      hasText: 'Green',
    });
    await expect(active).toBeVisible();
    const sys = await systemColours(page);
    const s = await style(active, ['background-color', 'color']);
    expect(s['background-color']).toBe(sys.highlight);
    expect(s['color']).toBe(sys.highlightText);
  });

  // The shell projects declarative `<cngx-option>` hosts; the forced-colors
  // highlight rule keys on the atom class `cngx-option--highlighted`, so the
  // row paints the Highlight pair like a data-mode row.
  test('a shell option highlights with the Highlight pair', async ({ page }) => {
    await openForced(page, '/#/forms/select/select-shell/basic-flat-declarative-options');
    await openPanel(page, '.cngx-select-shell__trigger');
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-ex-artifact .cngx-option--highlighted').first();
    await expect(active).toBeVisible();
    const sys = await systemColours(page);
    const s = await style(active, ['background-color', 'color']);
    expect(s['background-color']).toBe(sys.highlight);
    expect(s['color']).toBe(sys.highlightText);
  });
});
