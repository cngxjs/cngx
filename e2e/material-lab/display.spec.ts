import { expect, test, type Page } from '@playwright/test';

import { computedValue } from '../support/material-bridge-page';

// Display pairs of /material-lab/display: only the axes that measure equal
// against the Material twin are pinned. Every other axis is a numbered row in
// the material-fixes roadmap (items 11 to 16) and stays unpinned until fixed.
// The unchecked toggle text also matches without its component bridge (system
// bridge); the group corner pin carries the button-toggle.theme proof. The ripple
// wave follows currentColor by design (the bridge sets no colour), so the colour
// pin proves the M3 rule "state layer = content colour"; the peak opacity pin
// carries the ripple.theme proof.

const mat = (pair: string, part = ''): string => `[data-pair=${pair}] .probe-mat ${part}`.trim();
const cngx = (pair: string, part = ''): string => `[data-pair=${pair}] .probe-cngx ${part}`.trim();

// [r, g, b, alpha] on the 0-255 scale for rgb()/rgba() and color(srgb ...).
function rgba(value: string): number[] {
  const srgb = value.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
  if (srgb) {
    return [...srgb.slice(1, 4).map((c) => Math.round(Number(c) * 255)), Number(srgb[4] ?? 1)];
  }
  const [r, g, b, a] = (value.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a ?? 1];
}

async function expectSame(
  page: Page,
  matSelector: string,
  cngxSelector: string,
  properties: readonly string[],
  matProperties: readonly string[] = properties,
): Promise<void> {
  for (const [i, property] of properties.entries()) {
    const expected = await computedValue(page, matSelector, matProperties[i]);
    expect(await computedValue(page, cngxSelector, property), `${cngxSelector} ${property}`).toBe(expected);
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`material lab display pairs (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/#/material-lab/display');
      await expect(page.locator(cngx('badge', '.cngx-badge-indicator'))).toBeVisible();
      // mat-badge renders at scale(0.6) and adds mat-badge-active in a
      // requestAnimationFrame; until then the settle loop below cannot see
      // its transform transition, and a stalled frame let it measure 0.6.
      await expect(page.locator(mat('badge', '.mat-badge-content'))).toHaveClass(/\bmat-badge-active\b/);
      // The page links its bundle at runtime: read nothing before it is
      // parsed, then let the transitions it starts settle.
      await page.waitForFunction(() =>
        Array.from(document.styleSheets).some((sheet) => sheet.href?.endsWith('/material-lab-display-theme.css')),
      );
      // A late webfont swap shifts rows by sub-pixel amounts: read nothing
      // before the fonts this page requested are loaded.
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      // A transition restarted by a later style change rejects its finished
      // promise with AbortError and leaves a replacement behind, so wait in a
      // loop until no finite animation is left.
      await page.evaluate(async () => {
        const finite = (): Animation[] =>
          document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
        for (let pending = finite(); pending.length > 0; pending = finite()) {
          await Promise.all(pending.map((a) => a.finished.catch(() => undefined)));
        }
      });
    });

    test('badge: the error indicator matches mat-badge in colour, box and type', async ({ page }) => {
      await expectSame(page, mat('badge', '.mat-badge-content'), cngx('badge', '.cngx-badge-indicator'), [
        'background-color',
        'color',
        'width',
        'height',
        'border-top-left-radius',
        'padding-left',
        'font-size',
        'font-weight',
        'line-height',
      ]);
    });

    test('badge: the indicator overhangs its host like mat-badge', async ({ page }) => {
      // mat-badge sits 4px outside the top end corner; cngx translated half
      // its size out before the bridge wrote the offset.
      const overhang = (host: string, indicator: string) =>
        page.evaluate(
          ([h, i]) => {
            const hostRect = document.querySelector(h)!.getBoundingClientRect();
            const rect = document.querySelector(i)!.getBoundingClientRect();
            return { top: rect.top - hostRect.top, end: rect.right - hostRect.right };
          },
          [host, indicator] as const,
        );
      expect(await overhang(cngx('badge'), cngx('badge', '.cngx-badge-indicator'))).toEqual(
        await overhang(mat('badge'), mat('badge', '.mat-badge-content')),
      );
    });

    test('button-toggle: the visible outer corner matches mat-button-toggle-group', async ({ page }) => {
      // mat clips its segments with the group corner; cngx paints the outer
      // corners on the first and last segment, the group itself paints nothing.
      await expectSame(
        page,
        mat('button-toggle'),
        cngx('button-toggle', 'button:first-child'),
        ['border-top-left-radius', 'border-bottom-left-radius'],
        ['border-top-left-radius', 'border-bottom-left-radius'],
      );
      await expectSame(
        page,
        mat('button-toggle'),
        cngx('button-toggle', 'button:last-child'),
        ['border-top-right-radius', 'border-bottom-right-radius'],
      );
    });

    test('button-toggle: the unchecked segment text matches mat-button-toggle', async ({ page }) => {
      await expectSame(
        page,
        mat('button-toggle', '.mat-button-toggle:not(.mat-button-toggle-checked) button'),
        cngx('button-toggle', 'button[aria-checked=false]'),
        ['color'],
      );
    });

    test('button-toggle: the group height and edge match mat-button-toggle-group', async ({ page }) => {
      // mat draws one 1px outline around 40px segments; cngx draws it on each
      // segment, so the group box is 42px on both sides.
      const height = (sel: string) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().height);
      expect(await height(cngx('button-toggle'))).toBe(await height(mat('button-toggle')));
      await expectSame(
        page,
        mat('button-toggle'),
        cngx('button-toggle', 'button[aria-checked=false]'),
        ['border-top-color'],
      );
    });

    test('button-toggle: each seam paints one line like mat-button-toggle-group', async ({ page }) => {
      // mat draws the group outline plus a start divider per later segment,
      // cngx draws the segment borders with every shared seam collapsed; the
      // vertical lines across the row add up to the same width.
      const lines = (group: string, parts: string) =>
        page.evaluate(
          ([g, p]) => {
            const width = (el: Element, side: 'Left' | 'Right') =>
              parseFloat(getComputedStyle(el)[`border${side}Width`]);
            const els = [document.querySelector(g)!, ...Array.from(document.querySelectorAll(p))];
            return els.reduce((sum, el) => sum + width(el, 'Left') + width(el, 'Right'), 0);
          },
          [group, parts] as const,
        );
      expect(await lines(cngx('button-toggle'), cngx('button-toggle', 'button'))).toBe(
        await lines(mat('button-toggle'), mat('button-toggle', '.mat-button-toggle')),
      );
    });

    test('button-toggle: the checked segment paints the mat secondary-container pair', async ({ page }) => {
      await expectSame(
        page,
        mat('button-toggle', '.mat-button-toggle-checked'),
        cngx('button-toggle', 'button[aria-checked=true]'),
        ['background-color', 'color'],
      );
      await expectSame(
        page,
        mat('button-toggle'),
        cngx('button-toggle', 'button[aria-checked=true]'),
        ['border-top-color'],
      );
    });

    test('button-toggle: the unchecked segment rests transparent like mat-button-toggle', async ({ page }) => {
      await expectSame(
        page,
        mat('button-toggle', '.mat-button-toggle:not(.mat-button-toggle-checked)'),
        cngx('button-toggle', 'button[aria-checked=false]'),
        ['background-color'],
      );
    });

    test('button-toggle: hover lays the mat on-surface state layer over the segment', async ({ page }) => {
      // mat paints its hover as a translucent overlay on the segment. cngx
      // must lay the same layer over its own resting segment colour; both
      // rests are pinned equal (unchecked just above, checked further up).
      for (const [toggle, segment] of [
        ['.mat-button-toggle:not(.mat-button-toggle-checked)', 'button[aria-checked=false]'],
        ['.mat-button-toggle-checked', 'button[aria-checked=true]'],
      ] as const) {
        const cngxSegment = page.locator(cngx('button-toggle', segment)).first();
        const rest = await cngxSegment.evaluate((el) => getComputedStyle(el).backgroundColor);
        await page.locator(mat('button-toggle', `${toggle} button`)).first().hover();
        const overlay = page.locator(mat('button-toggle', `${toggle} .mat-button-toggle-focus-overlay`)).first();
        await expect.poll(() => overlay.evaluate((el) => getComputedStyle(el).opacity)).not.toBe('0');
        const expected = await overlay.evaluate((el, base) => {
          const style = getComputedStyle(el);
          const probe = document.createElement('div');
          probe.style.background = `color-mix(in srgb, ${style.backgroundColor} ${Number(style.opacity) * 100}%, ${base})`;
          document.body.append(probe);
          const value = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return value;
        }, rest);
        await cngxSegment.hover();
        await expect
          .poll(() => cngxSegment.evaluate((el) => getComputedStyle(el).backgroundColor), { message: segment })
          .toBe(expected);
      }
    });

    test('button-toggle: keyboard focus lays the mat on-surface focus layer over the checked segment', async ({
      page,
    }) => {
      // Tab into each group, then arrow onto the checked segment (mat roves
      // onto it, cngx enters at its first segment). mat paints the focus
      // overlay only for keyboard focus (cdk-keyboard-focused).
      const tabInto = async (group: string, side: string): Promise<void> => {
        await page.locator('[data-pair=badge] h3').click();
        const inside = (s: string): Promise<boolean> =>
          page.evaluate((sel) => !!document.activeElement?.closest(sel), s);
        for (let presses = 0; presses < 20 && !(await inside(group)); presses++) {
          await page.keyboard.press('Tab');
        }
        for (let presses = 0; presses < 3 && !(await inside(side)); presses++) {
          await page.keyboard.press('ArrowRight');
        }
        expect(await inside(side), side).toBe(true);
      };
      await tabInto(mat('button-toggle'), mat('button-toggle', '.mat-button-toggle-checked'));
      const toggle = mat('button-toggle', '.mat-button-toggle-checked');
      const overlay = page.locator(`${toggle} .mat-button-toggle-focus-overlay`);
      await expect.poll(() => overlay.evaluate((el) => getComputedStyle(el).opacity)).toBe('0.12');
      const rest = await computedValue(page, toggle, 'background-color');
      const expected = await overlay.evaluate((el, base) => {
        const style = getComputedStyle(el);
        const probe = document.createElement('div');
        probe.style.background = `color-mix(in srgb, ${style.backgroundColor} ${Number(style.opacity) * 100}%, ${base})`;
        document.body.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      }, rest);
      await tabInto(cngx('button-toggle'), cngx('button-toggle', 'button[aria-checked=true]'));
      const segment = page.locator(cngx('button-toggle', 'button[aria-checked=true]'));
      await expect(segment).toBeFocused();
      await expect.poll(() => segment.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(expected);
      expect(await segment.evaluate((el) => getComputedStyle(el).outlineOffset)).toBe('-2px');
    });

    test('button-toggle: the label sits at the mat inset in label-large type', async ({ page }) => {
      // mat pads the label content, cngx the segment; the text paints in
      // both with the tracking the inner button resets to normal.
      await expectSame(
        page,
        mat('button-toggle', '.mat-button-toggle:not(.mat-button-toggle-checked) .mat-button-toggle-label-content'),
        cngx('button-toggle', 'button[aria-checked=false]'),
        ['padding-left', 'font-size', 'font-weight', 'letter-spacing'],
      );
      await expectSame(
        page,
        mat('button-toggle', '.mat-button-toggle:not(.mat-button-toggle-checked) button'),
        cngx('button-toggle', 'button[aria-checked=false]'),
        ['line-height'],
      );
    });

    test('button-toggle: the checked segment draws the check and starts the label like mat-button-toggle', async ({
      page,
    }) => {
      // Offsets from the inner edge of the segment: the shared seam is the
      // start border of the mat segment and the end border of the cngx one.
      const layout = (segment: string, check: string) =>
        page.evaluate(
          ([s, c]) => {
            const host = document.querySelector(s)!;
            const start = host.getBoundingClientRect().left + host.clientLeft;
            const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, {
              acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
            });
            const range = document.createRange();
            range.selectNodeContents(walker.nextNode()!);
            const mark = document.querySelector(c)!.getBoundingClientRect();
            return {
              check: Math.round(mark.left - start),
              box: [mark.width, mark.height],
              text: Math.round(range.getBoundingClientRect().left - start),
              width: host.clientWidth,
            };
          },
          [segment, check] as const,
        );
      const matChecked = mat('button-toggle', '.mat-button-toggle-checked');
      const cngxChecked = cngx('button-toggle', 'button[aria-checked=true]');
      expect(await layout(cngxChecked, `${cngxChecked} > .cngx-button-toggle__indicator svg`)).toEqual(
        await layout(matChecked, `${matChecked} .mat-pseudo-checkbox`),
      );
      // The minimal pseudo-checkbox draws its mark with ::after borders.
      const markColor = await page
        .locator(`${matChecked} .mat-pseudo-checkbox`)
        .evaluate((el) => getComputedStyle(el, '::after').borderBottomColor);
      expect(await computedValue(page, `${cngxChecked} > .cngx-button-toggle__indicator`, 'color')).toBe(markColor);
    });

    test('card: the surface, corner and body type match the raised mat-card', async ({ page }) => {
      await expectSame(page, mat('card'), cngx('card'), ['background-color', 'color', 'border-top-left-radius']);
      await expectSame(page, mat('card', '.mat-mdc-card-title'), cngx('card', '[cngxCardTitle]'), ['color']);
      await expectSame(page, mat('card', '.mat-mdc-card-content'), cngx('card', '[cngxCardBody]'), [
        'color',
        'font-size',
        'line-height',
        'font-weight',
      ]);
    });

    test('card: the parts stack flush inside the mat-card inset', async ({ page }) => {
      // clientHeight excludes the border: the cngx 1px border belongs to the
      // parked raised vs outlined decision, mat-card raised has none.
      const inner = (sel: string) => page.locator(sel).evaluate((el) => el.clientHeight);
      expect(await inner(cngx('card'))).toBe(await inner(mat('card')));
      for (const property of ['padding-top', 'padding-bottom', 'row-gap']) {
        expect(await computedValue(page, cngx('card', '[cngxCardHeader]'), property), property).toBe('0px');
      }
      expect(await computedValue(page, cngx('card', '[cngxCardBody]'), 'padding-top')).toBe('0px');
    });

    test('card: title and subtitle take the mat-card type and colour', async ({ page }) => {
      const type = ['color', 'font-size', 'line-height', 'font-weight', 'letter-spacing'];
      await expectSame(page, mat('card', '.mat-mdc-card-title'), cngx('card', '[cngxCardTitle]'), type);
      await expectSame(page, mat('card', '.mat-mdc-card-subtitle'), cngx('card', '[cngxCardSubtitle]'), type);
    });

    test('divider: the rule paints the mat-divider colour at 1px with no block margin', async ({ page }) => {
      await expectSame(
        page,
        mat('divider'),
        cngx('divider'),
        ['background-color', 'height', 'margin-top', 'margin-bottom'],
        ['border-top-color', 'border-top-width', 'margin-top', 'margin-bottom'],
      );
    });

    test('chip: height, corner and surface match mat-chip', async ({ page }) => {
      await expectSame(page, mat('chip'), cngx('chip'), ['height', 'border-top-left-radius', 'background-color']);
    });

    test('chip: the edge paints the mat-chip outline', async ({ page }) => {
      // mat-chip draws its outline on the primary action's ::before.
      const outline = await page
        .locator(mat('chip', '.mdc-evolution-chip__action--primary'))
        .evaluate((el) => {
          const before = getComputedStyle(el, '::before');
          return [before.borderTopWidth, before.borderTopColor];
        });
      expect([
        await computedValue(page, cngx('chip'), 'border-top-width'),
        await computedValue(page, cngx('chip'), 'border-top-color'),
      ]).toEqual(outline);
    });

    test('chip: the label sits at the mat-chip inset in its colour and type', async ({ page }) => {
      const inset = (host: string, label: string) =>
        page.evaluate(
          ([h, l]) =>
            document.querySelector(l)!.getBoundingClientRect().left -
            document.querySelector(h)!.getBoundingClientRect().left,
          [host, label] as const,
        );
      expect(await inset(cngx('chip'), cngx('chip', '.cngx-chip__label'))).toBe(
        await inset(mat('chip'), mat('chip', '.mdc-evolution-chip__text-label')),
      );
      await expectSame(page, mat('chip', '.mdc-evolution-chip__text-label'), cngx('chip', '.cngx-chip__label'), [
        'color',
        'font-family',
        'font-size',
        'line-height',
        'font-weight',
        'letter-spacing',
      ]);
    });

    test('selectable chip: the unselected option rests like mat-chip-option', async ({ page }) => {
      await expectSame(page, mat('chip-option'), cngx('chip-option'), [
        'height',
        'border-top-left-radius',
        'background-color',
      ]);
      const outline = await page
        .locator(mat('chip-option', '.mdc-evolution-chip__action--primary'))
        .first()
        .evaluate((el) => {
          const before = getComputedStyle(el, '::before');
          return [before.borderTopWidth, before.borderTopColor];
        });
      expect([
        await computedValue(page, cngx('chip-option'), 'border-top-width'),
        await computedValue(page, cngx('chip-option'), 'border-top-color'),
      ]).toEqual(outline);
    });

    test('selectable chip: hover lays the mat-chip-option state layer and keeps the label ink', async ({
      page,
    }) => {
      // mat-chip-option paints its state layer on a focus overlay (colour plus
      // opacity), cngx in the chip background (colour with alpha).
      await page.hover(mat('chip-option'));
      const overlay = mat('chip-option', '.mat-mdc-chip-focus-overlay');
      await expect.poll(() => computedValue(page, overlay, 'opacity')).toBe('0.08');
      const layer = rgba(await computedValue(page, overlay, 'background-color'));
      const matLabel = await computedValue(page, mat('chip-option', '.mdc-evolution-chip__text-label'), 'color');
      await page.hover(cngx('chip-option'));
      await expect
        .poll(async () => rgba(await computedValue(page, cngx('chip-option'), 'background-color')))
        .toEqual([...layer.slice(0, 3), 0.08]);
      expect(await computedValue(page, cngx('chip-option', '.cngx-chip__label'), 'color')).toBe(matLabel);
    });

    test('selectable chip: the selected option takes the mat-chip-option fill, ink and no edge', async ({
      page,
    }) => {
      const selected = '.probe-selected';
      await expectSame(
        page,
        `[data-pair=chip-option] .probe-mat${selected}`,
        `[data-pair=chip-option] .probe-cngx${selected}`,
        ['height', 'background-color'],
      );
      // ::before carries the mat outline; the selected width is 0. The cngx
      // chip keeps a 1px edge for its box (the padding subtracts it), so the
      // edge must paint nothing.
      const outlineWidth = await page
        .locator(`[data-pair=chip-option] .probe-mat${selected} .mdc-evolution-chip__action--primary`)
        .evaluate((el) => getComputedStyle(el, '::before').borderTopWidth);
      expect(outlineWidth).toBe('0px');
      const edge = rgba(
        await computedValue(page, `[data-pair=chip-option] .probe-cngx${selected}`, 'border-top-color'),
      );
      expect(edge[3]).toBe(0);
      await expectSame(
        page,
        `[data-pair=chip-option] .probe-mat${selected} .mdc-evolution-chip__text-label`,
        `[data-pair=chip-option] .probe-cngx${selected} .cngx-chip__label`,
        ['color'],
      );
    });

    test('selectable chip: hover keeps the selected fill under the mat-chip-option state layer', async ({
      page,
    }) => {
      // mat composites its overlay (colour at opacity) over the selected
      // fill; cngx mixes the same layer into one opaque fill.
      const matChip = '[data-pair=chip-option] .probe-mat.probe-selected';
      const cngxChip = '[data-pair=chip-option] .probe-cngx.probe-selected';
      await page.hover(matChip);
      const overlay = `${matChip} .mat-mdc-chip-focus-overlay`;
      await expect.poll(() => computedValue(page, overlay, 'opacity')).toBe('0.08');
      const fill = rgba(await computedValue(page, matChip, 'background-color'));
      const layer = rgba(await computedValue(page, overlay, 'background-color'));
      const expected = fill.slice(0, 3).map((c, i) => c * 0.92 + layer[i] * 0.08);
      await page.hover(cngxChip);
      await expect
        .poll(async () => {
          const painted = rgba(await computedValue(page, cngxChip, 'background-color'));
          return painted.slice(0, 3).every((c, i) => Math.abs(c - expected[i]) <= 1) && painted[3] === 1;
        })
        .toBe(true);
    });

    test('selectable chip: the selected check sits like the mat-chip-option checkmark', async ({ page }) => {
      // Inline offsets from the chip's border-box edge, so the pair can sit
      // anywhere in the row.
      const inset = (chip: string, part: string): Promise<number[]> =>
        page.locator(chip).evaluate((host, sel) => {
          const box = host.querySelector(sel)!.getBoundingClientRect();
          return [box.left - host.getBoundingClientRect().left, box.width, box.height];
        }, part);
      const matChip = '[data-pair=chip-option] .probe-mat.probe-selected';
      const cngxChip = '[data-pair=chip-option] .probe-cngx.probe-selected';
      expect(await inset(cngxChip, '.cngx-chip__check')).toEqual(
        await inset(matChip, '.mdc-evolution-chip__checkmark'),
      );
      const [cngxLabel] = await inset(cngxChip, '.cngx-chip__label');
      const [matLabel] = await inset(matChip, '.mdc-evolution-chip__text-label');
      expect(cngxLabel).toBe(matLabel);
      expect(await computedValue(page, `${cngxChip} .cngx-chip__check`, 'stroke')).toBe(
        await computedValue(page, `${matChip} .mdc-evolution-chip__checkmark`, 'color'),
      );
    });

    test('disabled selectable chip: label, outline and fill match the disabled mat-chip-option', async ({
      page,
    }) => {
      const pair = '[data-pair=chip-option-disabled]';
      const matOutline = (chip: string): Promise<string[]> =>
        page
          .locator(`${pair} .probe-mat${chip} .mdc-evolution-chip__action--primary`)
          .evaluate((el) => {
            const before = getComputedStyle(el, '::before');
            return [before.borderTopWidth, before.borderTopColor];
          });
      for (const chip of ['.probe-disabled', '.probe-disabled-selected']) {
        await expectSame(
          page,
          `${pair} .probe-mat${chip} .mdc-evolution-chip__text-label`,
          `${pair} .probe-cngx${chip} .cngx-chip__label`,
          ['color'],
        );
        await expectSame(page, `${pair} .probe-mat${chip}`, `${pair} .probe-cngx${chip}`, [
          'height',
          'background-color',
          'opacity',
        ]);
      }
      const [restWidth, restColor] = await matOutline('.probe-disabled');
      expect([
        await computedValue(page, `${pair} .probe-cngx.probe-disabled`, 'border-top-width'),
        await computedValue(page, `${pair} .probe-cngx.probe-disabled`, 'border-top-color'),
      ]).toEqual([restWidth, restColor]);
      // Disabled selected: mat draws no outline (width 0); the cngx edge stays
      // 1px for the box and paints nothing.
      const [selectedWidth] = await matOutline('.probe-disabled-selected');
      expect(selectedWidth).toBe('0px');
      const edge = rgba(
        await computedValue(page, `${pair} .probe-cngx.probe-disabled-selected`, 'border-top-color'),
      );
      expect(edge[3]).toBe(0);
    });

    test('ripple: the wave paints the on-surface colour of matRipple, round', async ({ page }) => {
      // matRipple carries its 10% in the colour alpha, cngx in an opacity
      // token (roadmap item 16): compare the colour channels only.
      const channels = (value: string): string =>
        value.startsWith('color(')
          ? value
              .replace(/^color\(srgb /, '')
              .split(' ')
              .slice(0, 3)
              .map((c) => Math.round(Number(c) * 255))
              .join(',')
          : (value.match(/\d+/g) ?? []).slice(0, 3).join(',');
      // Each wave is read while its own press is held: matRipple fades out as
      // soon as the pointer leaves its host.
      const pressAndRead = async (side: string, wave: string): Promise<[string, string]> => {
        const box = await page.locator(`[data-pair=ripple] ${side}`).boundingBox();
        expect(box).not.toBeNull();
        await page.mouse.move(box!.x + 20, box!.y + 20);
        await page.mouse.down();
        await expect(page.locator(wave)).toHaveCount(1);
        const read: [string, string] = [
          await computedValue(page, wave, 'background-color'),
          await computedValue(page, wave, 'border-top-left-radius'),
        ];
        await page.mouse.up();
        return read;
      };
      const [matColor, matRadius] = await pressAndRead('.probe-mat', mat('ripple', '.mat-ripple-element'));
      const [cngxColor, cngxRadius] = await pressAndRead('.probe-cngx', cngx('ripple', '.cngx-ripple__wave'));
      expect(channels(cngxColor)).toBe(channels(matColor));
      expect(cngxRadius).toBe(matRadius);
    });

    test('ripple: the wave peaks at the matRipple 10% opacity', async ({ page }) => {
      // matRipple carries its peak in the colour alpha, cngx in the opacity token.
      const box = await page.locator('[data-pair=ripple] .probe-mat').boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.move(box!.x + 20, box!.y + 20);
      await page.mouse.down();
      const matWave = mat('ripple', '.mat-ripple-element');
      await expect(page.locator(matWave)).toHaveCount(1);
      const matColor = await computedValue(page, matWave, 'background-color');
      await page.mouse.up();
      const alpha = Number(matColor.match(/\/\s*([\d.]+)\)$|,\s*([\d.]+)\)$/)?.slice(1).find(Boolean));
      const cngxOpacity = await computedValue(page, cngx('ripple'), '--cngx-ripple-opacity');
      expect(Number(cngxOpacity)).toBe(alpha);
    });
  });
}

test('the display page links its own lab bundle and swaps it back on the lab', async ({ page }) => {
  const labLinks = (): Promise<string[]> =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('link[rel=stylesheet]'))
        .map((l) => l.getAttribute('href') ?? '')
        .filter((href) => href.includes('material-lab')),
    );
  await page.goto('/#/material-lab/display');
  await expect(page.locator(cngx('badge'))).toBeVisible();
  expect(await labLinks()).toEqual(['material-lab-display-theme.css']);

  await page.getByRole('link', { name: 'Forms and overlays' }).click();
  await expect(page.locator('mat-hint').first()).toBeVisible();
  expect(await labLinks()).toEqual(['material-lab-theme.css']);
});
