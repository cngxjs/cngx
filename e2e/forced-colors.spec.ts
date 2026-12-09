import { expect, test, type Locator } from '@playwright/test';

// Forced-colors (Windows High Contrast Mode) smoke. The static coverage guard
// (forced-colors-coverage.spec.ts) proves each component ships an
// `@media (forced-colors: active)` block; only a real forced-colors render
// proves the boundary actually resolves. Under `forcedColors: 'active'` the UA
// forces color / background-color / border-color / outline-color to system
// colours (including `transparent`) and `box-shadow` to `none`, so the
// computed-style reads below reflect the real forcing.
//
// Two halves, matching the re-aimed WHCM model:
//   - Re-drawn breaks: a chip (borderless tint), a radio's checked dot and a
//     badge's --dot (background-drawn), and a divider (background-drawn line)
//     all collapse to Canvas without a block; each Phase-A block re-draws the
//     boundary with a system colour, asserted here as "distinct from Canvas"
//     or "opaque forced border".
//   - Self-heal controls: a checkbox box (currentColor border) and a tag
//     (1px transparent border) need NO block - the UA forces their edge to an
//     opaque system colour on its own. Asserted so the suite documents that
//     transparent/coloured borders are deliberately left alone.
//
// Skipped on WebKit: under emulation it matches `(forced-colors: active)` but
// forces no colours (a transparent border stays `rgba(0, 0, 0, 0)`, author
// colours survive; measured 2026-11-30). Chromium and Firefox force the palette.
//
// The forcing is applied per page via `emulateMedia({ forcedColors: 'active' })`
// after navigation, NOT the context-level `use({ forcedColors })` option: in
// this Chromium build the context option leaves `matchMedia('(forced-colors:
// active)')` false (no repaint), whereas the imperative call activates both the
// media query and the system-colour repaint (verified: a transparent border
// resolves to `rgb(0, 0, 0)`, a background to an opaque system colour).

test.describe('forced-colors (WHCM) affordance survival', () => {
  test.skip(
    ({ browserName }) => browserName === 'webkit',
    'emulated WebKit matches (forced-colors: active) but forces no colours (measured 2026-11-30)',
  );

  // Force WHCM BEFORE navigating so the page renders under the forced palette
  // from first paint. emulateMedia is page-scoped and persists across the goto;
  // setting it after navigation instead leaves a recompute race that flakes
  // under the parallel worker pool.
  const openForced = async (
    page: import('@playwright/test').Page,
    url: string,
  ): Promise<void> => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(url);
  };

  // Read the element's forced computed colours plus a live Canvas / CanvasText
  // reference probed in the same document, so "distinct from Canvas" is a real
  // comparison rather than a hardcoded palette guess.
  const readAffordance = (locator: Locator) =>
    locator.evaluate((el) => {
      const cs = getComputedStyle(el as Element);
      const probe = document.createElement('span');
      probe.style.color = 'CanvasText';
      probe.style.backgroundColor = 'Canvas';
      document.body.appendChild(probe);
      const ps = getComputedStyle(probe);
      const canvas = ps.backgroundColor;
      const canvasText = ps.color;
      probe.style.backgroundColor = 'Highlight';
      const highlight = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        backgroundColor: cs.backgroundColor,
        borderTopColor: cs.borderTopColor,
        borderTopWidth: cs.borderTopWidth,
        borderTopStyle: cs.borderTopStyle,
        borderBottomColor: cs.borderBottomColor,
        borderBottomWidth: cs.borderBottomWidth,
        borderBottomStyle: cs.borderBottomStyle,
        outlineColor: cs.outlineColor,
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        fill: cs.fill,
        stroke: cs.stroke,
        canvas,
        canvasText,
        highlight,
      };
    });

  // Opaque = not `transparent` and not an `rgba(...)` whose FOURTH (alpha)
  // component is 0. A 3-component `rgb(0, 0, 0)` is fully opaque even though it
  // ends in `, 0)` (that is the blue channel, not alpha).
  const isOpaque = (color: string): boolean => {
    if (color === 'transparent') return false;
    const match = color.match(/^rgba?\(([^)]+)\)$/);
    if (!match) return true;
    const parts = match[1].split(',').map((part) => part.trim());
    return parts.length < 4 || parseFloat(parts[3]) > 0;
  };

  // A busy window is short (a 200 ms run plus its dwell), so a wait for
  // data-busy followed by a separate read can land after the run settled.
  // Arm an observer before the click and read the paint in the same task
  // data-busy turns "true": the flag and the colours are always from one state.
  // Only data-busy counts: data-pending is set at the click, before showDelay,
  // so resolving on it would read the paint before the shown-busy state.
  type BusyPaint = {
    dataBusy: string | null;
    ariaDisabled: string | null;
    color: string;
    borderTopColor: string;
    grayText: string;
  };
  const armBusyPaint = async (locator: Locator): Promise<() => Promise<BusyPaint>> => {
    await locator.evaluate((el) => {
      const host = el as Element & { cngxBusyPaint?: Promise<unknown> };
      host.cngxBusyPaint = new Promise((resolve) => {
        const observer = new MutationObserver(() => {
          const dataBusy = host.getAttribute('data-busy');
          if (dataBusy !== 'true') {
            return;
          }
          observer.disconnect();
          const probe = document.createElement('span');
          probe.style.color = 'GrayText';
          document.body.appendChild(probe);
          const grayText = getComputedStyle(probe).color;
          probe.remove();
          const cs = getComputedStyle(host);
          resolve({
            dataBusy,
            ariaDisabled: host.getAttribute('aria-disabled'),
            color: cs.color,
            borderTopColor: cs.borderTopColor,
            grayText,
          });
        });
        observer.observe(host, { attributes: true, attributeFilter: ['data-busy'] });
      });
    });
    return () =>
      locator.evaluate(
        (el) => (el as Element & { cngxBusyPaint?: Promise<BusyPaint> }).cngxBusyPaint as Promise<BusyPaint>,
      );
  };

  test('chip gains a forced boundary (borderless tint would collapse to Canvas)', async ({ page }) => {
    await openForced(page, '/#/common/display/chip/basic');
    const chip = page.locator('.cngx-ex-artifact .cngx-chip').first();
    await expect(chip).toBeVisible();
    const s = await readAffordance(chip);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    expect(s.borderTopStyle).toBe('solid');
    expect(isOpaque(s.borderTopColor)).toBe(true);
  });

  test('radio checked dot survives (the svg dot keeps its author fill unless re-drawn)', async ({ page }) => {
    await openForced(page, '/#/common/display/radio-indicator/default-unchecked-vs-checked');
    const dot = page
      .locator('.cngx-ex-artifact .cngx-radio-indicator--checked .cngx-radio-indicator__dot')
      .first();
    await expect(dot).toBeVisible();
    const s = await readAffordance(dot);
    // Exactly CanvasText, not merely "not Canvas": a coloured dot that was
    // never forced would also differ from Canvas, so the strict equality is
    // what proves the forced re-draw actually ran.
    expect(s.fill).toBe(s.canvasText);
  });

  test('badge --dot survives (textless background-only indicator would vanish)', async ({ page }) => {
    await openForced(page, '/#/common/display/badge/colors-and-dot-mode');
    const dot = page
      .locator('button.chip', { hasText: 'Live' })
      .locator('.cngx-badge-indicator--dot')
      .first();
    await expect(dot).toBeVisible();
    const s = await readAffordance(dot);
    expect(s.backgroundColor).toBe(s.canvasText);
  });

  test('divider line survives (background-drawn separator would collapse to Canvas)', async ({ page }) => {
    await openForced(page, '/#/common/display/divider/horizontal-vs-vertical');
    const divider = page.locator('.cngx-ex-artifact cngx-divider').first();
    await expect(divider).toBeVisible();
    const s = await readAffordance(divider);
    expect(s.backgroundColor).toBe(s.canvasText);
  });

  test('checkbox box self-heals via its currentColor border (no block needed)', async ({ page }) => {
    await openForced(page, '/#/common/display/checkbox-indicator/states');
    const box = page.locator('.cngx-ex-artifact .cngx-checkbox-indicator__box').first();
    await expect(box).toBeVisible();
    const s = await readAffordance(box);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    expect(isOpaque(s.borderTopColor)).toBe(true);
  });

  test('tag self-heals via its 1px transparent border (forced to an opaque system colour)', async ({ page }) => {
    await openForced(page, '/#/common/display/tag/variant-matrix');
    const tag = page.locator('.cngx-ex-artifact .cngx-tag').first();
    await expect(tag).toBeVisible();
    const s = await readAffordance(tag);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    expect(isOpaque(s.borderTopColor)).toBe(true);
  });

  // Phase B - @cngx/common selected/checked states re-signal with Highlight.
  // These exercise the two failure modes the static guard cannot see: a base
  // `:scope.MODIFIER` rule winning the scope-proximity tiebreak, and a <button>
  // whose background the UA forces to ButtonFace. Both are why the re-signals
  // carry !important (and forced-color-adjust on the button).

  test('button-toggle checked segment fills with Highlight (button UA-forcing beaten)', async ({ page }) => {
    await openForced(page, '/#/common/interactive/button-toggle/group/basic-view-switcher');
    const checked = page.locator('.cngx-ex-artifact .cngx-button-toggle--checked').first();
    await expect(checked).toBeVisible();
    // The fill transitions over 150ms; poll until it lands on Highlight.
    const { highlight } = await readAffordance(checked);
    await expect.poll(async () => (await readAffordance(checked)).backgroundColor).toBe(highlight);
  });

  test('solid primary button fills with Highlight, the other variants stay ButtonFace', async ({ page }) => {
    await openForced(page, '/#/common/button/button/variants');
    const solidPrimary = page.locator('.cngx-ex-artifact .cngx-button[data-variant="solid"][data-tone="primary"]').first();
    const outline = page.locator('.cngx-ex-artifact .cngx-button[data-variant="outline"]').first();
    await expect(solidPrimary).toBeVisible();
    // Colours transition over 150ms; settle before reading.
    await page.waitForTimeout(300);
    const solid = await readAffordance(solidPrimary);
    expect(solid.backgroundColor).toBe(solid.highlight);
    const plain = await readAffordance(outline);
    expect(plain.backgroundColor).not.toBe(plain.highlight);
    expect(isOpaque(plain.borderTopColor)).toBe(true);
  });

  test('a pressed button fills with Highlight, a solid tone keeps its fill, a disabled one never presses', async ({ page }) => {
    await openForced(page, '/#/common/button/button/variants');
    const solidPrimary = page.locator('.cngx-ex-artifact .cngx-button[data-variant="solid"][data-tone="primary"]').first();
    const outline = page.locator('.cngx-ex-artifact .cngx-button[data-variant="outline"]').first();
    await expect(outline).toBeVisible();
    await page.waitForTimeout(300);
    const press = async (button: Locator) => {
      await button.evaluate((el) => el.classList.add('cngx-pressed'));
      await page.waitForTimeout(300);
      const s = await readAffordance(button);
      await button.evaluate((el) => el.classList.remove('cngx-pressed'));
      return s;
    };
    const plain = await press(outline);
    expect(plain.backgroundColor).toBe(plain.highlight);
    const solid = await press(solidPrimary);
    expect(solid.backgroundColor).toBe(solid.highlight);
    expect(solid.borderTopColor).not.toBe(solid.highlight);
    expect(await solidPrimary.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
    await outline.evaluate((el) => el.setAttribute('aria-disabled', 'true'));
    const disabled = await press(outline);
    await outline.evaluate((el) => el.removeAttribute('aria-disabled'));
    expect(disabled.backgroundColor).not.toBe(disabled.highlight);
  });

  test('keyboard-focused button draws its focus outline in Highlight (author colour opted out)', async ({ page }) => {
    await openForced(page, '/#/common/button/button/variants');
    const buttons = page.locator('.cngx-ex-artifact .cngx-button');
    await expect(buttons.nth(1)).toBeVisible();
    // Land on the button through the keyboard so :focus-visible applies: focus
    // its predecessor, then Tab forward onto it.
    await buttons.nth(0).focus();
    await page.keyboard.press('Tab');
    const target = buttons.nth(1);
    await expect(target).toBeFocused();
    await page.waitForTimeout(300);
    const ring = await target.evaluate((el) => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'Highlight';
      document.body.appendChild(probe);
      const highlight = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const cs = getComputedStyle(el);
      return {
        focusVisible: el.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineColor: cs.outlineColor,
        highlight,
      };
    });
    expect(ring.focusVisible).toBe(true);
    expect(ring.outlineStyle).toBe('solid');
    expect(ring.outlineColor).toBe(ring.highlight);
  });

  test('a pending popover confirm keeps its busy paint and never computes GrayText', async ({ page }) => {
    await openForced(page, '/#/common/popover/popover-panel/with-footer-actions');
    await page.locator('.cngx-ex-artifact button.chip', { hasText: 'Save Confirm' }).click();
    const confirm = page.locator('button.cngx-popover-action[data-tone="primary"]').first();
    await expect(confirm).toBeVisible();
    // While the run is busy the confirm must not take the disabled GrayText.
    const readBusyPaint = await armBusyPaint(confirm);
    await confirm.click();
    const paint = await readBusyPaint();
    expect(paint.dataBusy).toBe('true');
    expect(paint.color).not.toBe(paint.grayText);
    expect(paint.borderTopColor).not.toBe(paint.grayText);
  });

  test('default popover state copy stays readable (muted and danger colours forced to system colours)', async ({ page }) => {
    await openForced(page, '/#/common/popover/popover-panel/close-and-empty-slots');
    await page.getByLabel('Use custom slot templates').uncheck();
    const trigger = page.getByRole('button', { name: 'Recent activity', exact: true });

    for (const [label, surface] of [
      ['Load error', '.cngx-popover-panel__error'],
      ['No activity (empty state)', '.cngx-popover-panel__empty'],
    ] as const) {
      const toggle = page.getByLabel(label, { exact: true });
      await toggle.check();
      await trigger.click();
      const copy = page.locator(`cngx-popover-panel ${surface}`);
      await expect(copy).toBeVisible();
      const a = await readAffordance(copy);
      const color = await copy.evaluate((el) => getComputedStyle(el).color);
      expect(color, `${surface} text colour`).not.toBe(a.canvas);
      await page.keyboard.press('Escape');
      await expect(copy).toBeHidden();
      await toggle.uncheck();
    }
  });

  test('a busy cngx-button never computes GrayText (the extended aria-disabled excludes data-busy)', async ({ page }) => {
    await openForced(page, '/#/common/button/button/async-click-busy');
    const button = page.locator('.cngx-ex-artifact .cngx-button').first();
    await expect(button).toBeVisible();
    // data-busy is set and the directive also drives aria-disabled, which must
    // not paint GrayText because the :not([data-busy], [data-pending]) rule
    // excludes it.
    const readBusyPaint = await armBusyPaint(button);
    await button.click();
    const paint = await readBusyPaint();
    expect(paint.dataBusy).toBe('true');
    expect(paint.ariaDisabled).toBe('true');
    expect(paint.color).not.toBe(paint.grayText);
  });

  // The rest of the family shares the .cngx-button forced block: every host
  // opts out of the UA forcing and paints the ButtonFace / ButtonText pair
  // itself, so the exact system pair (not just "some opaque colour") is what
  // proves no author tone or hint colour leaks through.
  const systemColours = (page: import('@playwright/test').Page) =>
    page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.appendChild(probe);
      const read = (keyword: string): string => {
        probe.style.color = keyword;
        return getComputedStyle(probe).color;
      };
      const colours = {
        buttonText: read('ButtonText'),
        buttonFace: read('ButtonFace'),
        highlight: read('Highlight'),
        highlightText: read('HighlightText'),
      };
      probe.remove();
      return colours;
    });

  const readPaint = (locator: Locator) =>
    locator.evaluate((el) => {
      const cs = getComputedStyle(el as Element);
      return {
        color: cs.color,
        backgroundColor: cs.backgroundColor,
        borderTopColor: cs.borderTopColor,
        borderTopWidth: cs.borderTopWidth,
        borderLeftColor: cs.borderLeftColor,
      };
    });

  test('button group seam: a second solid primary segment draws a HighlightText start edge', async ({ page }) => {
    await openForced(page, '/#/common/button/group/basic');
    const group = page.locator('.cngx-ex-artifact .cngx-button-group[aria-label="Review"]');
    const first = group.locator('.cngx-button', { hasText: /^\s*Approve\s*$/ });
    const second = group.locator('.cngx-button', { hasText: 'Approve all' });
    await expect(second).toBeVisible();
    const sys = await systemColours(page);
    const lead = await readPaint(first);
    const next = await readPaint(second);
    // Both segments fill with Highlight, so without the seam the two merge.
    expect(lead.backgroundColor).toBe(sys.highlight);
    expect(next.backgroundColor).toBe(sys.highlight);
    expect(lead.borderLeftColor).toBe(sys.highlight);
    expect(next.borderLeftColor).toBe(sys.highlightText);
    expect(next.borderLeftColor).not.toBe(next.backgroundColor);
  });

  test('menu button paints ButtonText on ButtonFace, caret included (outline tone forced away)', async ({ page }) => {
    await openForced(page, '/#/common/menu-button/menu-button/basic');
    const button = page.locator('.cngx-ex-artifact .cngx-menu-button').first();
    await expect(button).toBeVisible();
    const sys = await systemColours(page);
    const s = await readPaint(button);
    expect(s.backgroundColor).toBe(sys.buttonFace);
    expect(s.color).toBe(sys.buttonText);
    expect(s.borderTopColor).toBe(sys.buttonText);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    const caret = await readPaint(button.locator('.cngx-menu-button__caret'));
    expect(caret.color).toBe(sys.buttonText);
  });

  test('icon menu button (ghost) gains an opaque ButtonText border on ButtonFace', async ({ page }) => {
    await openForced(page, '/#/common/menu-button/icon-menu-button/kebab');
    const button = page.locator('.cngx-ex-artifact .cngx-icon-menu-button').first();
    await expect(button).toBeVisible();
    const sys = await systemColours(page);
    const s = await readPaint(button);
    expect(s.backgroundColor).toBe(sys.buttonFace);
    expect(s.color).toBe(sys.buttonText);
    expect(s.borderTopColor).toBe(sys.buttonText);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
  });

  test('close button glyph takes ButtonText, not the muted hint colour, inside a ButtonText border', async ({ page }) => {
    await openForced(page, '/#/common/button/close-button/basic');
    const button = page.locator('.cngx-ex-artifact .cngx-close-button').first();
    await expect(button).toBeVisible();
    const sys = await systemColours(page);
    const s = await readPaint(button);
    expect(s.color).toBe(sys.buttonText);
    expect(s.backgroundColor).toBe(sys.buttonFace);
    expect(s.borderTopColor).toBe(sys.buttonText);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
  });

  test('action button: solid primary fills with Highlight, an outline danger one stays ButtonText on ButtonFace', async ({ page }) => {
    await openForced(page, '/#/ui/action-button/async-button/string-labels');
    const solid = page
      .locator('.cngx-ex-artifact .cngx-action-button[data-variant="solid"][data-tone="primary"]')
      .first();
    const outline = page
      .locator('.cngx-ex-artifact .cngx-action-button[data-variant="outline"][data-tone="danger"]')
      .first();
    await expect(solid).toBeVisible();
    await expect(outline).toBeVisible();
    const sys = await systemColours(page);
    const primary = await readPaint(solid);
    expect(primary.backgroundColor).toBe(sys.highlight);
    expect(primary.color).toBe(sys.highlightText);
    const danger = await readPaint(outline);
    expect(danger.backgroundColor).toBe(sys.buttonFace);
    expect(danger.color).toBe(sys.buttonText);
    expect(danger.borderTopColor).toBe(sys.buttonText);
  });

  test('selected card re-signals with a Highlight border (base :scope rule beaten)', async ({ page }) => {
    await openForced(page, '/#/common/card/action-card-with-selection');
    const clickable = page.locator('.cngx-ex-artifact .cngx-card--interactive').first();
    await expect(clickable).toBeVisible();
    await clickable.click({ force: true });
    const card = page.locator('.cngx-ex-artifact .cngx-card--selected').first();
    await expect(card).toBeVisible();
    // The card animates border-color over 150ms; let it settle before reading so
    // the assertion sees the resolved Highlight, not a mid-transition frame.
    await page.waitForTimeout(300);
    const s = await readAffordance(card);
    expect(s.borderTopColor).toBe(s.highlight);
  });

  test('checked toggle track fills with Highlight (base :scope descendant rule beaten)', async ({ page }) => {
    await openForced(page, '/#/common/interactive/toggle/basic-two-way-binding');
    const toggle = page.locator('.cngx-ex-artifact .cngx-toggle').first();
    await expect(toggle).toBeVisible();
    await toggle.click({ force: true });
    const track = page.locator('.cngx-ex-artifact .cngx-toggle--checked .cngx-toggle__track').first();
    await expect(track).toBeVisible();
    // The track animates background over ~150ms; settle before reading.
    await page.waitForTimeout(300);
    const s = await readAffordance(track);
    expect(s.backgroundColor).toBe(s.highlight);
  });

  // Phase C - @cngx/forms select family. The trigger self-heals via its 1px
  // solid border; the keyboard-active option row and tree node signal only with
  // a background tint that collapses to Canvas, so each re-signals with the
  // Highlight pair (a plain two-class compound, unlayered beats layered).

  test('select trigger self-heals via its 1px border (solid border forced to an opaque system colour)', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/clearable');
    const trigger = page.locator('.cngx-ex-artifact .cngx-select__trigger').first();
    await expect(trigger).toBeVisible();
    const s = await readAffordance(trigger);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    expect(isOpaque(s.borderTopColor)).toBe(true);
  });

  test('invalid select trigger re-signals with a thicker Mark border (danger colour is forced away)', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/signal-forms-required');
    const trigger = page.locator('.cngx-ex-artifact .cngx-select__trigger').first();
    await expect(trigger).toBeVisible();
    await expect(trigger).not.toHaveAttribute('aria-invalid', 'true');
    const valid = await readAffordance(trigger);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(trigger).toHaveAttribute('aria-invalid', 'true');
    const invalid = await readAffordance(trigger);
    const mark = await trigger.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'Mark';
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(parseFloat(invalid.borderTopWidth)).toBeGreaterThan(parseFloat(valid.borderTopWidth));
    expect(invalid.borderTopColor).toBe(mark);
  });

  test('keyboard-active option row re-signals with Highlight (tint-only row would collapse to Canvas)', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/clearable');
    const trigger = page.locator('.cngx-ex-artifact .cngx-select__trigger').first();
    await expect(trigger).toBeVisible();
    await trigger.click();
    // The route pre-seeds "red", so "Red" is highlighted on open. Wait for it so
    // the keystroke lands on rendered rows, then pin the row it moves to.
    await expect(page.locator('.cngx-option--highlighted', { hasText: 'Red' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-option--highlighted', { hasText: 'Green' });
    await expect(active).toBeVisible();
    const s = await readAffordance(active);
    expect(s.backgroundColor).toBe(s.highlight);
  });

  test('radio indicator ring takes the row ink inside the keyboard-highlighted option, CanvasText elsewhere', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/selection-indicator-variant-radio');
    const trigger = page.locator('.cngx-ex-artifact .cngx-select__trigger').first();
    await expect(trigger).toBeVisible();
    await trigger.click();
    // The first open renders its rows one frame later; an arrow pressed in
    // that frame has no row to move to. Wait for the rows before driving keys.
    await expect(page.getByRole('option').first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-option--highlighted').first();
    await expect(active).toBeVisible();
    const ring = active.locator('.cngx-radio-indicator:not(.cngx-radio-indicator--checked) .cngx-radio-indicator__circle');
    const highlightText = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'HighlightText';
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    // The ring stroke transitions into the row ink, so poll past the tween.
    await expect.poll(async () => (await readAffordance(ring)).stroke).toBe(highlightText);
    const idleRing = page
      .locator('.cngx-select__option:not(.cngx-option--highlighted):not(.cngx-option--disabled) .cngx-radio-indicator__circle')
      .first();
    const idle = await readAffordance(idleRing);
    expect(idle.stroke).toBe(idle.canvasText);
  });

  test('check skin draws the outline form: clear disc, CanvasText ring and mark', async ({ page }) => {
    await openForced(page, '/#/common/display/radio-indicator/skins');
    const checked = page
      .locator(
        '.cngx-ex-artifact .cngx-radio-indicator[data-skin="check"].cngx-radio-indicator--checked:not(.cngx-radio-indicator--disabled)',
      )
      .first();
    await expect(checked).toBeVisible();
    const mark = await readAffordance(checked.locator('.cngx-radio-indicator__mark'));
    expect(mark.stroke).toBe(mark.canvasText);
    expect(isOpaque(mark.stroke)).toBe(true);
    const ring = await readAffordance(checked.locator('.cngx-radio-indicator__circle'));
    expect(ring.stroke).toBe(ring.canvasText);
    expect(ring.fill).toBe('none');
  });

  test('check skin ring and mark take the row ink inside the keyboard-highlighted option', async ({ page }) => {
    await openForced(page, '/#/forms/select/single-select/selection-indicator-variant-radio-check-skin');
    const trigger = page.locator('.cngx-ex-artifact .cngx-select__trigger').first();
    await expect(trigger).toBeVisible();
    await trigger.click();
    // A pointer open highlights the selected option (Team); wait for the rows,
    // then Home walks the highlight from the first row.
    await expect(page.getByRole('option', { name: 'Starter' })).toBeVisible();
    const highlightedOption = page.locator('.cngx-option--highlighted');
    const highlightText = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'HighlightText';
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    const indicator = highlightedOption.locator('.cngx-radio-indicator');
    const circleStroke = async () =>
      (await readAffordance(indicator.locator('.cngx-radio-indicator__circle'))).stroke;
    const markStroke = async () =>
      (await readAffordance(indicator.locator('.cngx-radio-indicator__mark'))).stroke;

    // Paints transition, so poll each row once the highlight has landed on it.
    await page.keyboard.press('Home');
    await expect(highlightedOption).toHaveText('Starter');
    await expect(indicator).not.toHaveClass(/cngx-radio-indicator--checked/);
    await expect.poll(circleStroke).toBe(highlightText);

    await page.keyboard.press('ArrowDown');
    await expect(highlightedOption).toHaveText('Team');
    await expect(indicator).toHaveClass(/cngx-radio-indicator--checked/);
    await expect.poll(circleStroke).toBe(highlightText);
    await expect.poll(markStroke).toBe(highlightText);
  });

  test('keyboard-active tree node re-signals with Highlight (tint-only node would collapse to Canvas)', async ({ page }) => {
    await openForced(page, '/#/forms/select/tree-select/basic-single-level-toggle');
    const trigger = page.locator('.cngx-ex-artifact .cngx-tree-select__trigger').first();
    await expect(trigger).toBeVisible();
    await trigger.click();
    await page.keyboard.press('ArrowDown');
    const active = page.locator('.cngx-tree-select__node--active').first();
    await expect(active).toBeVisible();
    // The active paint transitions in, so poll until it lands.
    const { highlight } = await readAffordance(active);
    await expect.poll(async () => (await readAffordance(active)).backgroundColor).toBe(highlight);
  });

  // Phase D - @cngx/ui organisms. The dialog re-draws its shadow-lost boundary
  // with ButtonBorder; the selected tab re-signals via the common tabs-base
  // Highlight underline (box-shadow ink-bar forced to none); the active step
  // indicator's background tint would collapse to Canvas, so it fills with
  // Highlight (the indicator span is not a form control, so the fill paints).

  test('open dialog re-draws a ButtonBorder boundary (box-shadow elevation forced to none)', async ({ page }) => {
    await openForced(page, '/#/common/dialog/alert-dialog');
    await page.getByRole('button', { name: 'Show Alert' }).first().click();
    const dialog = page.locator('dialog[cngxDialog]').first();
    await expect(dialog).toBeVisible();
    const s = await readAffordance(dialog);
    expect(parseFloat(s.borderTopWidth)).toBeGreaterThan(0);
    expect(s.borderTopStyle).toBe('solid');
    expect(isOpaque(s.borderTopColor)).toBe(true);
  });

  test('selected tab re-signals with a Highlight underline (base ink-bar box-shadow forced to none)', async ({ page }) => {
    await openForced(page, '/#/ui/tabs/tab-layout/fitted-and-tab-alignment');
    const tab = page.locator('.cngx-ex-artifact .cngx-tabs__tab[aria-selected="true"]').first();
    await expect(tab).toBeVisible();
    const s = await readAffordance(tab);
    expect(parseFloat(s.borderBottomWidth)).toBeGreaterThan(0);
    expect(s.borderBottomColor).toBe(s.highlight);
  });

  test('active step indicator fills with Highlight (background tint would collapse to Canvas)', async ({ page }) => {
    await openForced(page, '/#/ui/stepper/stepper-footer/back-continue');
    const indicator = page
      .locator('.cngx-ex-artifact .cngx-stepper__step[aria-current="step"] .cngx-stepper__indicator')
      .first();
    await expect(indicator).toBeVisible();
    const s = await readAffordance(indicator);
    expect(s.backgroundColor).toBe(s.highlight);
  });

  // Bare @cngx/common lists and menus: selection and cursor are background
  // tints that flatten to Canvas, so the skins re-draw them.

  test('bare listbox: the selection fills with Highlight, the cursor draws a CanvasText ring', async ({ page }) => {
    await openForced(page, '/#/common/interactive/listbox/base/single-select');
    const listbox = page.getByRole('listbox', { name: 'Fruits (single)' });
    await listbox.focus();
    // autoHighlightFirst is off: the first ArrowDown lands on Apple.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    // Cherry is disabled and skipped.
    await page.keyboard.press('ArrowDown');
    const banana = listbox.getByRole('option', { name: 'Banana' });
    const date = listbox.getByRole('option', { name: 'Date' });
    await expect(banana).toHaveAttribute('aria-selected', 'true');
    await expect(listbox).toHaveAttribute('aria-activedescendant', (await date.getAttribute('id'))!);

    const selected = await readAffordance(banana);
    expect(selected.backgroundColor).toBe(selected.highlight);
    const cursor = await readAffordance(date);
    expect(cursor.outlineStyle).toBe('solid');
    expect(cursor.outlineWidth).toBe('2px');
    expect(cursor.outlineColor).toBe(cursor.canvasText);
  });

  test('bare menu: the cursor fills with Highlight, the separator draws in CanvasText', async ({ page }) => {
    await openForced(page, '/#/common/interactive/menu/base/action-menu-with-separator');
    const menu = page.getByRole('menu', { name: 'File actions' });
    await menu.focus();
    await page.keyboard.press('ArrowDown');
    const active = menu.locator('.cngx-menu-item--highlighted');
    await expect(active).toHaveCount(1);
    await expect(menu).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);

    const cursor = await readAffordance(active);
    expect(cursor.backgroundColor).toBe(cursor.highlight);
    const separator = await readAffordance(menu.getByRole('separator').first());
    expect(separator.backgroundColor).toBe(separator.canvasText);
  });
});
