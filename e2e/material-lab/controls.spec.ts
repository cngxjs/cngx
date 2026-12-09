import { expect, test, type Page } from '@playwright/test';

// Selection-control pairs of /material-lab/controls: only the axes that
// measure equal against the Material twin are pinned. Every other axis is a
// numbered row in the material-fixes roadmap and stays unpinned until fixed.
// The toggle twin is `<mat-slide-toggle hideIcon>`.
//
// Material fades its disabled parts with `opacity` on the element or an
// ancestor and writes colours as `color(srgb ...)`; cngx mixes in oklab into
// one colour. So the pins compare the colour each side PAINTS: the computed
// colour resolved to sRGB, its alpha times every opacity up the tree, laid
// over the page surface. One channel of rounding is tolerated.

type Side = 'mat' | 'cngx';
type State = 'off' | 'on' | 'disabled-off' | 'disabled-on';

const probe = (pair: string, side: Side, state: State, part = ''): string =>
  `[data-pair=${pair}] .probe-${side}[data-state=${state}] ${part}`.trim();

/**
 * The colour `property` of `selector` paints over the page surface, as
 * [r, g, b] on the 0-255 scale. `selector|::before` reads a pseudo-element.
 */
function painted(page: Page, selector: string, property: string): Promise<number[]> {
  return page.evaluate(
    ([spec, prop]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const resolve = (value: string): number[] => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = value;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const lab = document.querySelector('.lab')!;
      const surfaceProbe = document.createElement('div');
      surfaceProbe.style.background = 'var(--mat-sys-surface)';
      lab.append(surfaceProbe);
      const surface = resolve(getComputedStyle(surfaceProbe).backgroundColor);
      surfaceProbe.remove();

      const [selector, pseudo] = spec.split('|');
      const el = document.querySelector(selector);
      if (!el) {
        throw new Error(`no element for ${selector}`);
      }
      const style = getComputedStyle(el, pseudo ?? null);
      let alpha = Number(style.opacity);
      for (let node = pseudo ? el : el.parentElement; node; node = node.parentElement) {
        alpha *= Number(getComputedStyle(node).opacity);
      }
      const [r, g, b, a] = resolve(style.getPropertyValue(prop));
      const t = a * alpha;
      return [r, g, b].map((c, i) => Math.round(c * t + surface[i] * (1 - t)));
    },
    [selector, property] as const,
  );
}

async function expectSamePaint(
  page: Page,
  matSelector: string,
  matProperty: string,
  cngxSelector: string,
  cngxProperty: string,
): Promise<void> {
  const expected = await painted(page, matSelector, matProperty);
  const actual = await painted(page, cngxSelector, cngxProperty);
  const drift = Math.max(...actual.map((c, i) => Math.abs(c - expected[i])));
  expect(
    drift,
    `${cngxSelector} ${cngxProperty}: ${actual} vs mat ${expected}`,
  ).toBeLessThanOrEqual(1);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`material lab selection-control pairs (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/#/material-lab/controls');
      await expect(
        page.locator('[data-pair=button-toggle] .probe-cngx button').first(),
      ).toBeVisible();
      // The page links its bundle at runtime: read nothing before it is
      // parsed, then let the transitions it starts settle.
      await page.waitForFunction(() =>
        Array.from(document.styleSheets).some((sheet) =>
          sheet.href?.endsWith('/material-lab-controls-theme.css'),
        ),
      );
      // A late webfont swap shifts rows by sub-pixel amounts: read nothing
      // before the fonts this page requested are loaded.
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

    test('checkbox: the box keeps the 2px corner of mat-checkbox', async ({ page }) => {
      for (const state of ['off', 'on', 'disabled-off', 'disabled-on'] as const) {
        const box = page.locator(probe('checkbox', 'cngx', state, '.cngx-checkbox-indicator__box'));
        const matBox = page.locator(probe('checkbox', 'mat', state, '.mdc-checkbox__background'));
        const radius = await matBox.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
        await expect(box).toHaveCSS('border-top-left-radius', radius);
      }
    });

    test('checkbox: the box takes the 18px size and 2px edge of mat-checkbox', async ({ page }) => {
      for (const state of ['off', 'on', 'disabled-off', 'disabled-on'] as const) {
        const box = page.locator(probe('checkbox', 'cngx', state, '.cngx-checkbox-indicator__box'));
        const matBox = page.locator(probe('checkbox', 'mat', state, '.mdc-checkbox__background'));
        const metrics = (el: Element): string[] => {
          const { width, height, borderTopWidth } = getComputedStyle(el);
          return [width, height, borderTopWidth];
        };
        expect(await box.evaluate(metrics), state).toEqual(await matBox.evaluate(metrics));
      }
      // The mark box: size and inset inside the box. The stroke (3 vs 3.12
      // grid units) is a roadmap row, not pinned. mat's absolutely placed
      // mark can land on a sub-pixel offset of a box at a fractional x, so a
      // quarter pixel is tolerated.
      const markBox = async (mark: string, boxSelector: string): Promise<number[]> => {
        const outer = await page.locator(boxSelector).boundingBox();
        const inner = await page.locator(mark).boundingBox();
        return [inner!.width, inner!.height, inner!.x - outer!.x, inner!.y - outer!.y];
      };
      const cngxMark = await markBox(
        probe('checkbox', 'cngx', 'on', '.cngx-checkbox-indicator__check'),
        probe('checkbox', 'cngx', 'on', '.cngx-checkbox-indicator__box'),
      );
      const matMark = await markBox(
        probe('checkbox', 'mat', 'on', '.mdc-checkbox__checkmark'),
        probe('checkbox', 'mat', 'on', '.mdc-checkbox__background'),
      );
      const drift = Math.max(...cngxMark.map((v, i) => Math.abs(v - matMark[i])));
      expect(drift, `mark ${cngxMark} vs mat ${matMark}`).toBeLessThanOrEqual(0.25);
    });

    test('checkbox: the unchecked box edge paints the mat-checkbox outline', async ({ page }) => {
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'off', '.mdc-checkbox__background'),
        'border-top-color',
        probe('checkbox', 'cngx', 'off', '.cngx-checkbox-indicator__box'),
        'border-top-color',
      );
    });

    test('checkbox: the checked box and mark paint the mat-checkbox colours', async ({ page }) => {
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'on', '.mdc-checkbox__background'),
        'background-color',
        probe('checkbox', 'cngx', 'on', '.cngx-checkbox-indicator__box'),
        'background-color',
      );
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'on', '.mdc-checkbox__checkmark'),
        'color',
        probe('checkbox', 'cngx', 'on', '.cngx-checkbox-indicator__check'),
        'color',
      );
    });

    test('checkbox: the disabled box, mark and label paint the mat-checkbox disabled colours', async ({
      page,
    }) => {
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'disabled-off', '.mdc-checkbox__background'),
        'border-top-color',
        probe('checkbox', 'cngx', 'disabled-off', '.cngx-checkbox-indicator__box'),
        'border-top-color',
      );
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'disabled-on', '.mdc-checkbox__background'),
        'background-color',
        probe('checkbox', 'cngx', 'disabled-on', '.cngx-checkbox-indicator__box'),
        'background-color',
      );
      // No darker rim: the edge of the disabled checked box is clear on both
      // sides, so the 38% fill shows once across the whole box.
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'disabled-on', '.mdc-checkbox__background'),
        'border-top-color',
        probe('checkbox', 'cngx', 'disabled-on', '.cngx-checkbox-indicator__box'),
        'border-top-color',
      );
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'disabled-on', '.mdc-checkbox__checkmark'),
        'color',
        probe('checkbox', 'cngx', 'disabled-on', '.cngx-checkbox-indicator__check'),
        'color',
      );
      await expectSamePaint(
        page,
        probe('checkbox', 'mat', 'disabled-off', 'label'),
        'color',
        probe('checkbox', 'cngx', 'disabled-off', '.cngx-checkbox__label'),
        'color',
      );
    });

    test('radio: the unselected ring, the selected ring and the dot paint the mat-radio-button colours', async ({
      page,
    }) => {
      await expectSamePaint(
        page,
        probe('radio', 'mat', 'on', 'mat-radio-button:first-child .mdc-radio__outer-circle'),
        'border-top-color',
        probe('radio', 'cngx', 'on', 'cngx-radio:first-child .cngx-radio-indicator__circle'),
        'stroke',
      );
      await expectSamePaint(
        page,
        probe('radio', 'mat', 'on', 'mat-radio-button:last-child .mdc-radio__outer-circle'),
        'border-top-color',
        probe('radio', 'cngx', 'on', 'cngx-radio:last-child .cngx-radio-indicator__circle'),
        'stroke',
      );
      await expectSamePaint(
        page,
        probe('radio', 'mat', 'on', 'mat-radio-button:last-child .mdc-radio__inner-circle'),
        'background-color',
        probe('radio', 'cngx', 'on', 'cngx-radio:last-child .cngx-radio-indicator__dot'),
        'fill',
      );
    });

    test('radio: the disabled rings, dot and label paint the mat-radio-button disabled colours', async ({
      page,
    }) => {
      for (const item of ['first-child', 'last-child'] as const) {
        await expectSamePaint(
          page,
          probe('radio', 'mat', 'disabled-on', `mat-radio-button:${item} .mdc-radio__outer-circle`),
          'border-top-color',
          probe('radio', 'cngx', 'disabled-on', `cngx-radio:${item} .cngx-radio-indicator__circle`),
          'stroke',
        );
      }
      await expectSamePaint(
        page,
        probe(
          'radio',
          'mat',
          'disabled-on',
          'mat-radio-button:last-child .mdc-radio__inner-circle',
        ),
        'background-color',
        probe('radio', 'cngx', 'disabled-on', 'cngx-radio:last-child .cngx-radio-indicator__dot'),
        'fill',
      );
      await expectSamePaint(
        page,
        probe('radio', 'mat', 'disabled-on', 'mat-radio-button:last-child label'),
        'color',
        probe('radio', 'cngx', 'disabled-on', 'cngx-radio:last-child .cngx-radio__label'),
        'color',
      );
    });

    test('radio: the circle, ring and dot take the mat-radio-button metrics, enabled and disabled', async ({
      page,
    }) => {
      const rect = (selector: string): Promise<number[]> =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            return [r.width, r.height].map((n) => Math.round(n * 100) / 100);
          });
      for (const state of ['on', 'disabled-on'] as const) {
        const mat = (part: string): string =>
          probe('radio', 'mat', state, `mat-radio-button:last-child ${part}`);
        const cngx = (part: string): string =>
          probe('radio', 'cngx', state, `cngx-radio:last-child ${part}`);
        expect(await rect(cngx('.cngx-radio-indicator')), state).toEqual(
          await rect(mat('.mdc-radio__background')),
        );
        // The ring width in px: stroke-width in grid units of the 24 viewBox.
        const ringPx = await page
          .locator(cngx('.cngx-radio-indicator__circle'))
          .first()
          .evaluate((el) => {
            const host = el.closest('.cngx-radio-indicator')!.getBoundingClientRect().width;
            return (parseFloat(getComputedStyle(el).strokeWidth) * host) / 24;
          });
        const matRing = await page
          .locator(mat('.mdc-radio__outer-circle'))
          .first()
          .evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
        expect(ringPx, state).toBeCloseTo(matRing, 2);
        const dot = await rect(cngx('.cngx-radio-indicator__dot'));
        const matDot = await rect(mat('.mdc-radio__inner-circle'));
        for (const [i, side] of dot.entries()) {
          expect(Math.abs(side - matDot[i]), `${state} dot`).toBeLessThanOrEqual(0.05);
        }
      }
    });

    test('toggle: the enabled track and thumb paint the mat-slide-toggle colours', async ({
      page,
    }) => {
      // mat-slide-toggle layers the unselected track in ::before and the
      // selected one in ::after; the handle colour sits in its ::after.
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'off', '.mdc-switch__track')}|::before`,
        'background-color',
        probe('toggle', 'cngx', 'off', '.cngx-toggle__track'),
        'background-color',
      );
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'on', '.mdc-switch__track')}|::after`,
        'background-color',
        probe('toggle', 'cngx', 'on', '.cngx-toggle__track'),
        'background-color',
      );
      for (const state of ['off', 'on'] as const) {
        await expectSamePaint(
          page,
          `${probe('toggle', 'mat', state, '.mdc-switch__handle')}|::after`,
          'background-color',
          probe('toggle', 'cngx', state, '.cngx-toggle__thumb'),
          'background-color',
        );
      }
    });

    test('toggle: the disabled track and thumb paint the mat-slide-toggle disabled colours', async ({
      page,
    }) => {
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'disabled-off', '.mdc-switch__track')}|::before`,
        'background-color',
        probe('toggle', 'cngx', 'disabled-off', '.cngx-toggle__track'),
        'background-color',
      );
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'disabled-on', '.mdc-switch__track')}|::after`,
        'background-color',
        probe('toggle', 'cngx', 'disabled-on', '.cngx-toggle__track'),
        'background-color',
      );
      for (const state of ['disabled-off', 'disabled-on'] as const) {
        await expectSamePaint(
          page,
          `${probe('toggle', 'mat', state, '.mdc-switch__handle')}|::after`,
          'background-color',
          probe('toggle', 'cngx', state, '.cngx-toggle__thumb'),
          'background-color',
        );
      }
    });

    test('toggle: the track and thumb take the mat-slide-toggle metrics in every state', async ({
      page,
    }) => {
      // Track size, then the thumb box relative to the track: centred at both
      // ends, 16px off and 24px on. Both boxes are read in one task: the
      // Roboto swap can shift the row between two separate reads.
      const geometry = (track: string, thumb: string): Promise<number[]> =>
        page.evaluate(
          ([trackSel, thumbSel]) => {
            const t = document.querySelector(trackSel)!.getBoundingClientRect();
            const h = document.querySelector(thumbSel)!.getBoundingClientRect();
            return [t.width, t.height, h.x - t.x, h.y - t.y, h.width, h.height];
          },
          [track, thumb] as const,
        );
      for (const state of ['off', 'on', 'disabled-off', 'disabled-on'] as const) {
        expect(
          await geometry(
            probe('toggle', 'cngx', state, '.cngx-toggle__track'),
            probe('toggle', 'cngx', state, '.cngx-toggle__thumb'),
          ),
          state,
        ).toEqual(
          await geometry(
            probe('toggle', 'mat', state, '.mdc-switch__track'),
            probe('toggle', 'mat', state, '.mdc-switch__handle'),
          ),
        );
      }
    });

    test('toggle: the track outline paints the mat-slide-toggle outline in every state', async ({
      page,
    }) => {
      const outlineWidth = (selector: string, pseudo: string | null): Promise<string> =>
        page.evaluate(
          ([sel, ps]) => getComputedStyle(document.querySelector(sel)!, ps).borderTopWidth,
          [selector, pseudo] as const,
        );
      for (const state of ['off', 'disabled-off'] as const) {
        const cngxTrack = probe('toggle', 'cngx', state, '.cngx-toggle__track');
        await expect(page.locator(cngxTrack)).toHaveCSS('--cngx-toggle-track-outline-width', '2px');
        expect(await outlineWidth(probe('toggle', 'mat', state, '.mdc-switch__track'), '::before')).toBe(
          '2px',
        );
        await expectSamePaint(
          page,
          `${probe('toggle', 'mat', state, '.mdc-switch__track')}|::before`,
          'border-top-color',
          cngxTrack,
          '--cngx-toggle-track-outline-color',
        );
      }
      // Selected: mat clears the outline; disabled, it paints the fill colour
      // over the fill, so the edge reads as the fill on both sides.
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'on', '.mdc-switch__track')}|::after`,
        'border-top-color',
        probe('toggle', 'cngx', 'on', '.cngx-toggle__track'),
        '--cngx-toggle-track-outline-color',
      );
      await expect(
        page.locator(probe('toggle', 'cngx', 'disabled-on', '.cngx-toggle__track')),
      ).toHaveCSS('--cngx-toggle-track-outline-color', 'rgba(0, 0, 0, 0)');
      await expectSamePaint(
        page,
        `${probe('toggle', 'mat', 'disabled-on', '.mdc-switch__track')}|::after`,
        'border-top-color',
        probe('toggle', 'cngx', 'disabled-on', '.cngx-toggle__track'),
        'background-color',
      );
    });

    test('checkbox, radio and toggle: the labels take the body-medium type and smoothing of their twins', async ({
      page,
    }) => {
      const LABELS = [
        [
          probe('checkbox', 'mat', 'off', 'label'),
          probe('checkbox', 'cngx', 'off', '.cngx-checkbox__label'),
        ],
        [
          probe('radio', 'mat', 'on', 'mat-radio-button:first-child label'),
          probe('radio', 'cngx', 'on', 'cngx-radio:first-child .cngx-radio__label'),
        ],
        [
          probe('toggle', 'mat', 'off', 'label'),
          probe('toggle', 'cngx', 'off', '.cngx-toggle__label'),
        ],
      ] as const;
      for (const [mat, cngx] of LABELS) {
        // The twin row renders with grayscale smoothing: -webkit- in chromium
        // and webkit, -moz-osx- in firefox on macOS. Both sides must report the
        // same value for both.
        for (const property of [
          'font-size',
          'line-height',
          'font-weight',
          'letter-spacing',
          '-webkit-font-smoothing',
          '-moz-osx-font-smoothing',
        ]) {
          const expected = await page
            .locator(mat)
            .first()
            .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property);
          await expect(page.locator(cngx).first(), `${cngx} ${property}`).toHaveCSS(
            property,
            expected,
          );
        }
      }
    });

    test('checkbox, radio and toggle: the rows take the twin height, inset and indicator-to-label gap, LTR and RTL', async ({
      page,
    }) => {
      // Row block size, the distance from the painted indicator edge to the
      // label text, then the inset of that edge from the row start, read in
      // one task. The mat row is its form field.
      const PAIRS = [
        [
          probe('checkbox', 'mat', 'off'),
          '.mdc-checkbox__background',
          'label',
          probe('checkbox', 'cngx', 'off'),
          '.cngx-checkbox-indicator__box',
          '.cngx-checkbox__label',
        ],
        [
          probe('radio', 'mat', 'on', 'mat-radio-button:first-child'),
          '.mdc-radio__background',
          'label',
          probe('radio', 'cngx', 'on', 'cngx-radio:first-child'),
          '.cngx-radio-indicator',
          '.cngx-radio__label',
        ],
        [
          probe('toggle', 'mat', 'off'),
          '.mdc-switch__track',
          'label',
          probe('toggle', 'cngx', 'off'),
          '.cngx-toggle__track',
          '.cngx-toggle__label',
        ],
      ] as const;
      for (const dir of ['ltr', 'rtl'] as const) {
        const rows = await page.evaluate(
          ([pairs, direction]) => {
            document.documentElement.dir = direction;
            const measure = (host: string, indicator: string, label: string): number[] => {
              const el = document.querySelector(host)!;
              const row = el.querySelector('.mat-internal-form-field') ?? el;
              const box = el.querySelector(indicator)!.getBoundingClientRect();
              const text = Array.from(el.querySelector(label)!.childNodes).find((n) =>
                n.textContent?.trim(),
              )!;
              const range = document.createRange();
              range.selectNodeContents(text);
              const t = range.getBoundingClientRect();
              const r = row.getBoundingClientRect();
              const gap = direction === 'rtl' ? box.left - t.right : t.left - box.right;
              const inset = direction === 'rtl' ? r.right - box.right : box.left - r.left;
              return [r.height, gap, inset].map((n) => Math.round(n * 100) / 100);
            };
            const out = pairs.map(([mh, mi, ml, ch, ci, cl]) => [
              measure(mh, mi, ml),
              measure(ch, ci, cl),
            ]);
            document.documentElement.dir = '';
            return out;
          },
          [PAIRS, dir] as const,
        );
        for (const [i, [mat, cngx]] of rows.entries()) {
          expect(cngx, `${PAIRS[i][3]} ${dir}`).toEqual(mat);
        }
      }
    });

    test('checkbox and radio: neighbour rows sit like the twin rows, LTR and RTL', async ({
      page,
    }) => {
      // Two neighbours per side: the checkbox rows of the lab row, the radios
      // of the horizontal group. Row box to the next row box, then the first
      // label's text to the next painted indicator.
      const PAIRS = [
        [
          [probe('checkbox', 'mat', 'off'), probe('checkbox', 'mat', 'on')],
          '.mdc-checkbox__background',
          'label',
          [probe('checkbox', 'cngx', 'off'), probe('checkbox', 'cngx', 'on')],
          '.cngx-checkbox-indicator__box',
          '.cngx-checkbox__label',
        ],
        [
          [
            probe('radio', 'mat', 'on', 'mat-radio-button:first-child'),
            probe('radio', 'mat', 'on', 'mat-radio-button:nth-child(2)'),
          ],
          '.mdc-radio__background',
          'label',
          [
            probe('radio', 'cngx', 'on', 'cngx-radio:first-child'),
            probe('radio', 'cngx', 'on', 'cngx-radio:nth-child(2)'),
          ],
          '.cngx-radio-indicator',
          '.cngx-radio__label',
        ],
      ] as const;
      for (const dir of ['ltr', 'rtl'] as const) {
        const rows = await page.evaluate(
          ([pairs, direction]) => {
            document.documentElement.dir = direction;
            const rtl = direction === 'rtl';
            const measure = (hosts: readonly string[], indicator: string, label: string): number[] => {
              const [a, b] = hosts.map((h) => document.querySelector(h)!);
              const rowOf = (el: Element): DOMRect =>
                (el.querySelector('.mat-internal-form-field') ?? el).getBoundingClientRect();
              const [ra, rb] = [rowOf(a), rowOf(b)];
              const text = Array.from(a.querySelector(label)!.childNodes).find((n) =>
                n.textContent?.trim(),
              )!;
              const range = document.createRange();
              range.selectNodeContents(text);
              const t = range.getBoundingClientRect();
              const next = b.querySelector(indicator)!.getBoundingClientRect();
              const rowToRow = rtl ? ra.left - rb.right : rb.left - ra.right;
              const textToNext = rtl ? t.left - next.right : next.left - t.right;
              return [rowToRow, textToNext].map((n) => Math.round(n * 100) / 100);
            };
            const out = pairs.map(([mh, mi, ml, ch, ci, cl]) => [
              measure(mh, mi, ml),
              measure(ch, ci, cl),
            ]);
            document.documentElement.dir = '';
            return out;
          },
          [PAIRS, dir] as const,
        );
        for (const [i, [mat, cngx]] of rows.entries()) {
          expect(cngx, `${PAIRS[i][3][0]} ${dir}`).toEqual(mat);
        }
      }
    });

    test('checkbox, radio and toggle: the attribute hosts render like the element hosts, LTR and RTL', async ({
      page,
    }) => {
      // `.probe-attr[data-host=attr]` hosts are `<label cngxCheckbox>`, a group
      // of `<label cngxRadio>` and `<label cngxToggle>`, keyed by the bridge on
      // the same host classes. Row height, inset and indicator-to-label gap,
      // the label type and smoothing, and the toggle track size.
      const attr = (pair: string, state: State, part = ''): string =>
        `[data-pair=${pair}] .probe-attr[data-host=attr][data-state=${state}] ${part}`.trim();
      const PAIRS = [
        [
          probe('checkbox', 'cngx', 'off'),
          attr('checkbox', 'off'),
          '.cngx-checkbox-indicator__box',
          '.cngx-checkbox__label',
        ],
        [
          probe('radio', 'cngx', 'on', '.cngx-radio:nth-child(2)'),
          attr('radio', 'on', '.cngx-radio:nth-child(2)'),
          '.cngx-radio-indicator',
          '.cngx-radio__label',
        ],
        [
          probe('toggle', 'cngx', 'off'),
          attr('toggle', 'off'),
          '.cngx-toggle__track',
          '.cngx-toggle__label',
        ],
      ] as const;
      for (const dir of ['ltr', 'rtl'] as const) {
        const rows = await page.evaluate(
          ([pairs, direction]) => {
            document.documentElement.dir = direction;
            const rtl = direction === 'rtl';
            const measure = (host: string, indicator: string, label: string): (number | string)[] => {
              const el = document.querySelector(host)!;
              const r = el.getBoundingClientRect();
              const box = el.querySelector(indicator)!.getBoundingClientRect();
              const labelEl = el.querySelector(label)!;
              const text = Array.from(labelEl.childNodes).find((n) => n.textContent?.trim())!;
              const range = document.createRange();
              range.selectNodeContents(text);
              const t = range.getBoundingClientRect();
              const type = getComputedStyle(labelEl);
              const round = (n: number): number => Math.round(n * 100) / 100;
              return [
                round(r.height),
                round(rtl ? r.right - box.right : box.left - r.left),
                round(rtl ? box.left - t.right : t.left - box.right),
                round(box.width),
                round(box.height),
                ...[
                  'font-size',
                  'line-height',
                  'font-weight',
                  'letter-spacing',
                  '-webkit-font-smoothing',
                  '-moz-osx-font-smoothing',
                ].map((prop) => type.getPropertyValue(prop)),
              ];
            };
            const out = pairs.map(([element, attribute, indicator, label]) => [
              measure(element, indicator, label),
              measure(attribute, indicator, label),
            ]);
            document.documentElement.dir = '';
            return out;
          },
          [PAIRS, dir] as const,
        );
        for (const [i, [element, attribute]] of rows.entries()) {
          expect(attribute, `${PAIRS[i][1]} ${dir}`).toEqual(element);
        }
      }
    });

    test('slider: the disabled thumb paints the mat-slider disabled handle', async ({ page }) => {
      // mat-slider fades the handle with opacity; the cngx thumb is one opaque
      // sRGB mix over the surface.
      await expectSamePaint(
        page,
        probe('slider', 'mat', 'disabled-on', '.mdc-slider__thumb-knob'),
        'background-color',
        probe('slider', 'cngx', 'disabled-on', '.cngx-slider__thumb'),
        'background-color',
      );
    });

    test('button-toggle: the checked and the disabled segments match mat-button-toggle', async ({
      page,
    }) => {
      const mat = (state: State): string =>
        `[data-pair=button-toggle] .probe-mat [data-state=${state}]`;
      const cngx = (state: State): string =>
        `[data-pair=button-toggle] .probe-cngx [data-state=${state}]`;
      await expectSamePaint(page, mat('on'), 'background-color', cngx('on'), 'background-color');
      await expectSamePaint(page, `${mat('on')} button`, 'color', cngx('on'), 'color');
      for (const state of ['disabled-off', 'disabled-on'] as const) {
        await expectSamePaint(
          page,
          mat(state),
          'background-color',
          cngx(state),
          'background-color',
        );
        await expectSamePaint(page, `${mat(state)} button`, 'color', cngx(state), 'color');
      }
      await expectSamePaint(
        page,
        mat('disabled-on'),
        'border-left-color',
        cngx('disabled-on'),
        'border-left-color',
      );
    });
  });
}
