import type { Page } from '@playwright/test';
import { expect, test } from '../_test';
import { gotoDemo } from '../_helpers';

// Behavioural proof that wave-1 components derive their spacing from
// `--cngx-space-*`, so a global `[data-density]` re-scales them. Each
// component is ViewEncapsulation.None, so once its route has loaded the
// (global) component CSS, a synthetic element carrying the component
// class picks up the same padding rules. We measure that synthetic
// element under a `[data-density]` ancestor. See
// examples/e2e/core/density.e2e-spec.ts for the foundation cascade.

/**
 * Resolve `paddingTop` of a freshly-inserted element with `className`,
 * optionally nested under an ancestor carrying `[data-density]` and/or a
 * host class (for tokens SET on a group ancestor and inherited down).
 */
async function paddingTopOf(
  page: Page,
  className: string,
  opts: { density?: string; hostClass?: string } = {},
) {
  return page.evaluate(
    ({ className, density, hostClass }) => {
      const outer = document.createElement('div');
      if (density) {
        outer.setAttribute('data-density', density);
      }
      let mount: HTMLElement = outer;
      if (hostClass) {
        const host = document.createElement('div');
        host.className = hostClass;
        outer.appendChild(host);
        mount = host;
      }
      const el = document.createElement('div');
      el.className = className;
      mount.appendChild(el);
      document.body.appendChild(outer);
      const v = getComputedStyle(el).paddingTop;
      outer.remove();
      return v;
    },
    { className, density: opts.density, hostClass: opts.hostClass },
  );
}

/**
 * Resolve a custom property on a synthetic element with `className`
 * (plus an optional `[data-skin]`), nested under an optional
 * `[data-density]` ancestor.
 */
async function resolveVar(
  page: Page,
  className: string,
  prop: string,
  opts: {
    density?: string;
    dataSkin?: string;
    dataPaginatorSize?: string;
    tag?: string;
    hostClass?: string;
    hostTag?: string;
  } = {},
) {
  return page.evaluate(
    ({ className, prop, density, dataSkin, dataPaginatorSize, tag, hostClass, hostTag }) => {
      const outer = document.createElement('div');
      if (density) {
        outer.setAttribute('data-density', density);
      }
      // Scoped rules (@scope (.cngx-combobox) { .cngx-combobox__trigger } or
      // @scope (cngx-filter-builder) { ... }) only match under their scope root,
      // so nest the probe under a host carrying that class / tag when passed.
      let mount: HTMLElement = outer;
      if (hostClass || hostTag) {
        const host = document.createElement(hostTag ?? 'div');
        if (hostClass) {
          host.className = hostClass;
        }
        outer.appendChild(host);
        mount = host;
      }
      // Some components (e.g. cngx-sidenav) style a custom-element tag, not a
      // class, so the probe element must be created with that tag name.
      const el = document.createElement(tag ?? 'div');
      if (className) {
        el.className = className;
      }
      if (dataSkin) {
        el.setAttribute('data-skin', dataSkin);
      }
      if (dataPaginatorSize) {
        el.setAttribute('data-paginator-size', dataPaginatorSize);
      }
      mount.appendChild(el);
      document.body.appendChild(outer);
      const v = getComputedStyle(el).getPropertyValue(prop).trim();
      outer.remove();
      return v;
    },
    {
      className,
      prop,
      density: opts.density,
      dataSkin: opts.dataSkin,
      dataPaginatorSize: opts.dataPaginatorSize,
      tag: opts.tag,
      hostClass: opts.hostClass,
      hostTag: opts.hostTag,
    },
  );
}

test.describe('ui/data-grid-accordion — row spacing derives from the density scale', () => {
  test.beforeEach(async ({ page }) => {
    // The ledger route loads the global data-grid CSS (ViewEncapsulation.None).
    await gotoDemo(page, 'ui/data-grid-accordion/ledger');
    await expect(page.locator('.cngx-data-grid-accordion').first()).toBeVisible();
  });

  const GRID = 'cngx-data-grid-accordion';

  test('unskinned default --cngx-dga-row-py tracks density (space-sm: 8 / 4)', async ({ page }) => {
    expect(await resolveVar(page, GRID, '--cngx-dga-row-py')).toBe('8px');
    expect(await resolveVar(page, GRID, '--cngx-dga-row-py', { density: 'compact' })).toBe('4px');
  });

  for (const skin of ['ledger', 'log-stream', 'master-detail', 'report'] as const) {
    test(`migrated skin '${skin}' row-py tracks density (8 -> 4)`, async ({ page }) => {
      expect(await resolveVar(page, GRID, '--cngx-dga-row-py', { dataSkin: skin })).toBe('8px');
      expect(
        await resolveVar(page, GRID, '--cngx-dga-row-py', { dataSkin: skin, density: 'compact' }),
      ).toBe('4px');
    });
  }

  test("'density' skin is exempt (deferred to Phase 6) — stays developer-driven", async ({
    page,
  }) => {
    // Its literal 0.6rem is unchanged by a root [data-density]; global density
    // deliberately does not reach it yet.
    const comfortable = await resolveVar(page, GRID, '--cngx-dga-row-py', { dataSkin: 'density' });
    const compact = await resolveVar(page, GRID, '--cngx-dga-row-py', {
      dataSkin: 'density',
      density: 'compact',
    });
    expect(comfortable).toBe(compact);
    expect(compact).not.toBe('4px');
  });
});

test.describe('ui/accordion — default padding derives from the density scale', () => {
  test.beforeEach(async ({ page }) => {
    // A panel-content route renders a default (unskinned) cngx-accordion-group,
    // loading the global accordion CSS (ViewEncapsulation.None).
    await gotoDemo(page, 'ui/accordion/panel-content/checklist');
    await expect(page.locator('.cngx-accordion-group').first()).toBeVisible();
  });

  test('unskinned default header-padding tracks density (8px 16px -> 4px 8px)', async ({
    page,
  }) => {
    const GROUP = 'cngx-accordion-group';
    expect(await resolveVar(page, GROUP, '--cngx-accordion-header-padding')).toBe('8px 16px');
    expect(
      await resolveVar(page, GROUP, '--cngx-accordion-header-padding', { density: 'compact' }),
    ).toBe('4px 8px');
  });
});

test.describe('ui/accordion - intra-header gaps derive from the density scale', () => {
  const GROUP = 'cngx-accordion-group';

  test.beforeEach(async ({ page }) => {
    // A skins route loads both accordion-group.component.css and
    // accordion-skins.css (both styleUrls on the ViewEncapsulation.None group),
    // so the unconditional-host SET and the skin @scope blocks are present.
    await gotoDemo(page, 'ui/accordion/skins/severity-spine');
    await page.locator('.cngx-accordion-group').first().waitFor({ state: 'attached' });
  });

  test('unskinned title-gap tracks a root [data-density] (shift 2->4 = space-xs: 4 -> 2)', async ({
    page,
  }) => {
    // The unconditional .cngx-accordion-group host SETs --cngx-accordion-title-gap
    // from --cngx-space-xs. Probe the SHIFTED token: comfortable reads 4 (NOT the
    // old 2px literal), compact reads 2.
    expect(await resolveVar(page, GROUP, '--cngx-accordion-title-gap')).toBe('4px');
    expect(
      await resolveVar(page, GROUP, '--cngx-accordion-title-gap', { density: 'compact' }),
    ).toBe('2px');
  });

  test('skinned header-gap still tracks density (unconditional-host reach; space-sm: 8 -> 4)', async ({
    page,
  }) => {
    // Skin-reach proof: a [data-skin] group whose skin does NOT override
    // header-gap (severity-spine) still resolves --cngx-accordion-header-gap from
    // the scale, because the SET lives on the unconditional host - matching the
    // Material bridge's :where(cngx-accordion-group) reach. This is the
    // precondition that makes the Phase-4 bridge drop value-equivalent for
    // skinned groups too.
    expect(
      await resolveVar(page, GROUP, '--cngx-accordion-header-gap', { dataSkin: 'severity-spine' }),
    ).toBe('8px');
    expect(
      await resolveVar(page, GROUP, '--cngx-accordion-header-gap', {
        dataSkin: 'severity-spine',
        density: 'compact',
      }),
    ).toBe('4px');
  });
});

test.describe('ui/paginator - spacing derives from the scale; size preset is a private axis', () => {
  test.beforeEach(async ({ page }) => {
    // A paginator skin route loads the global .cngx-paginator CSS
    // (ViewEncapsulation.None): the base file + component skins.
    await gotoDemo(page, 'ui/paginator/paginator-skins/numbered');
    await expect(page.locator('.cngx-paginator').first()).toBeVisible();
  });

  const PGN = 'cngx-paginator';

  test('default paginator gap tokens track a root [data-density] (row-gap 8/4, gap 4/2)', async ({
    page,
  }) => {
    // The base rule SETs both from the scale, so a root [data-density] compacts
    // the DEFAULT paginator (density()='default' no longer stamps [data-density]).
    expect(await resolveVar(page, PGN, '--cngx-paginator-row-gap')).toBe('8px');
    expect(await resolveVar(page, PGN, '--cngx-paginator-row-gap', { density: 'compact' })).toBe(
      '4px',
    );
    expect(await resolveVar(page, PGN, '--cngx-paginator-gap')).toBe('4px');
    expect(await resolveVar(page, PGN, '--cngx-paginator-gap', { density: 'compact' })).toBe('2px');
  });

  test('[density] size preset shrinks button-size via [data-paginator-size], independent of the scale', async ({
    page,
  }) => {
    // The private size axis no longer squats on [data-density]: a global density
    // compacts spacing but leaves the hit-target alone; [data-paginator-size]
    // shrinks it. (Root font-size is pinned to 16px on the examples app.)
    expect(await resolveVar(page, PGN, '--cngx-paginator-button-size')).toBe('36px');
    expect(
      await resolveVar(page, PGN, '--cngx-paginator-button-size', { dataPaginatorSize: 'compact' }),
    ).toBe('28px');
    expect(
      await resolveVar(page, PGN, '--cngx-paginator-button-size', { density: 'compact' }),
    ).toBe('36px');
  });
});

test.describe('ui/feedback - alert / toast spacing derives from the density scale', () => {
  test('alert padding tracks a root [data-density] (8px 16px -> 4px 8px)', async ({ page }) => {
    // The severities route loads the global .cngx-alert CSS (ViewEncapsulation.None);
    // the :scope rule SETs --cngx-alert-padding from --cngx-space-sm/md.
    await gotoDemo(page, 'ui/feedback/alert/severities');
    await expect(page.locator('.cngx-alert').first()).toBeVisible();
    expect(await resolveVar(page, 'cngx-alert', '--cngx-alert-padding')).toBe('8px 16px');
    expect(
      await resolveVar(page, 'cngx-alert', '--cngx-alert-padding', { density: 'compact' }),
    ).toBe('4px 8px');
  });

  test('toast-outlet gap tracks a root [data-density] (space-sm: 8 -> 4)', async ({ page }) => {
    // The declarative toast route mounts a cngx-toast-outlet, loading its global
    // CSS; the outlet :scope SETs --cngx-toast-gap from --cngx-space-sm.
    await gotoDemo(page, 'ui/feedback/toast/declarative-cngx-toast');
    expect(await resolveVar(page, 'cngx-toast-outlet', '--cngx-toast-gap')).toBe('8px');
    expect(
      await resolveVar(page, 'cngx-toast-outlet', '--cngx-toast-gap', { density: 'compact' }),
    ).toBe('4px');
  });
});

test.describe('ui/tab-overflow - item padding derives from the density scale', () => {
  test('overflow item padding tracks a root [data-density] (space-sm: 8/8 -> 4/4)', async ({
    page,
  }) => {
    // A tab-overflow route loads the global .cngx-tab-overflow CSS (ViewEncapsulation.None);
    // the :scope SETs --cngx-tab-overflow-item-padding from --cngx-space-sm (both axes).
    await gotoDemo(page, 'ui/tabs/tab-overflow/8-tabs-in-a-narrow-container');
    // Wait for the overflow molecule to mount so its ViewEncapsulation.None
    // styles (and the @property registration) are injected before probing.
    await page.locator('.cngx-tab-overflow').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-tab-overflow', '--cngx-tab-overflow-item-padding')).toBe(
      '8px 8px',
    );
    expect(
      await resolveVar(page, 'cngx-tab-overflow', '--cngx-tab-overflow-item-padding', {
        density: 'compact',
      }),
    ).toBe('4px 4px');
  });
});

test.describe('ui/sidenav - nav-link padding derives from the density scale', () => {
  test('nav-link padding tracks a root [data-density] (shift 10->8: 8px 16px -> 4px 8px)', async ({
    page,
  }) => {
    // A sidenav route loads the global cngx-sidenav CSS (ViewEncapsulation.None);
    // the cngx-sidenav host SETs --cngx-nav-link-padding from --cngx-space-sm/md.
    // Probe a SHIFTED token (10->8) so a mis-ranked rung is caught.
    await gotoDemo(page, 'ui/sidenav/full-navigation-sidebar');
    await page.locator('cngx-sidenav').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, '', '--cngx-nav-link-padding', { tag: 'cngx-sidenav' })).toBe(
      '8px 16px',
    );
    expect(
      await resolveVar(page, '', '--cngx-nav-link-padding', {
        tag: 'cngx-sidenav',
        density: 'compact',
      }),
    ).toBe('4px 8px');
  });
});

test.describe('ui/action-button - padding derives from the density scale', () => {
  test('action-button padding tracks a root [data-density] (sm/md: 8px 16px -> 4px 8px)', async ({
    page,
  }) => {
    // The action button renders on the button core and loads the global
    // .cngx-button sheet (ViewEncapsulation.None); its :scope SETs the block
    // and inline padding from --cngx-space-sm / --cngx-space-md.
    await gotoDemo(page, 'ui/action-button/async-button/random-outcome');
    await page.locator('button.cngx-action-button').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-button', '--cngx-button-padding-block')).toBe('8px');
    expect(await resolveVar(page, 'cngx-button', '--cngx-button-padding-inline')).toBe('16px');
    expect(
      await resolveVar(page, 'cngx-button', '--cngx-button-padding-block', { density: 'compact' }),
    ).toBe('4px');
    expect(
      await resolveVar(page, 'cngx-button', '--cngx-button-padding-inline', { density: 'compact' }),
    ).toBe('8px');
  });
});

test.describe('ui/empty-state - padding derives from the density scale', () => {
  test('empty-state padding tracks a root [data-density] (shift 48->32 = space-xl: 32 -> 16)', async ({
    page,
  }) => {
    // An empty-state route loads the global .cngx-empty-state CSS
    // (ViewEncapsulation.None); the :scope SETs --cngx-empty-padding from
    // --cngx-space-xl. Probe the SHIFTED token: compact must read 16, NOT 48/12.
    await gotoDemo(page, 'ui/empty-state/inside-a-card-grid');
    await page.locator('.cngx-empty-state').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-empty-state', '--cngx-empty-padding')).toBe('32px');
    expect(
      await resolveVar(page, 'cngx-empty-state', '--cngx-empty-padding', { density: 'compact' }),
    ).toBe('16px');
  });
});

test.describe('ui/breadcrumb - contained-skin padding derives from the density scale', () => {
  test('contained-skin padding tracks a root [data-density] (xs/sm: 4px 8px -> 2px 4px)', async ({
    page,
  }) => {
    // A breadcrumb-skins route loads the global .cngx-breadcrumb CSS
    // (ViewEncapsulation.None); the contained skin :scope SETs
    // --cngx-breadcrumb-contained-padding from --cngx-space-xs/sm.
    await gotoDemo(page, 'ui/breadcrumb/skins/variants');
    await page.locator('.cngx-breadcrumb').first().waitFor({ state: 'attached' });
    expect(
      await resolveVar(page, 'cngx-breadcrumb', '--cngx-breadcrumb-contained-padding', {
        dataSkin: 'contained',
      }),
    ).toBe('4px 8px');
    expect(
      await resolveVar(page, 'cngx-breadcrumb', '--cngx-breadcrumb-contained-padding', {
        dataSkin: 'contained',
        density: 'compact',
      }),
    ).toBe('2px 4px');
  });
});

test.describe('common/interactive - slider value-bubble spacing derives from the density scale', () => {
  test('slider bubble padding tracks a root [data-density] (xs/sm: 4px 8px -> 2px 4px)', async ({
    page,
  }) => {
    // A slider route loads the global cngx-slider CSS (ViewEncapsulation.None);
    // the cngx-slider host SETs --cngx-slider-bubble-padding from --cngx-space-xs/sm.
    // Probe the SHIFTED token (2/6.4 -> 4/8): compact reads 2px 4px, NOT the old
    // literal 0.125rem 0.4rem in every density.
    await gotoDemo(page, 'common/interactive/slider/thumb-glyph-and-bubble');
    await page.locator('cngx-slider').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, '', '--cngx-slider-bubble-padding', { tag: 'cngx-slider' })).toBe(
      '4px 8px',
    );
    expect(
      await resolveVar(page, '', '--cngx-slider-bubble-padding', {
        tag: 'cngx-slider',
        density: 'compact',
      }),
    ).toBe('2px 4px');
  });
});

test.describe('common/interactive - checkbox gap derives from the density scale', () => {
  test('checkbox gap tracks a root [data-density] (space-sm: 8 -> 4)', async ({ page }) => {
    // A checkbox route loads the global .cngx-checkbox CSS (ViewEncapsulation.None);
    // the host SET in cngx.tokens derives --cngx-checkbox-gap from --cngx-space-sm.
    await gotoDemo(page, 'common/interactive/checkbox/base/disabled');
    await page.locator('.cngx-checkbox').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-checkbox', '--cngx-checkbox-gap')).toBe('8px');
    expect(
      await resolveVar(page, 'cngx-checkbox', '--cngx-checkbox-gap', { density: 'compact' }),
    ).toBe('4px');
  });
});

test.describe('common/display - chip spacing derives from the density scale', () => {
  test('chip padding-block tracks a root [data-density] (shift 2->4 = space-xs: 4 -> 2)', async ({
    page,
  }) => {
    // A chip route loads the global .cngx-chip CSS (ViewEncapsulation.None); the
    // :scope SETs --cngx-chip-padding-block from --cngx-space-xs. Probe the
    // SHIFTED token: compact reads 2, NOT the old literal 2 in every density.
    await gotoDemo(page, 'common/display/chip/basic');
    await page.locator('.cngx-chip').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-chip', '--cngx-chip-padding-block')).toBe('4px');
    expect(
      await resolveVar(page, 'cngx-chip', '--cngx-chip-padding-block', { density: 'compact' }),
    ).toBe('2px');
  });
});

test.describe('common/display - segmented-progress gap derives from the density scale', () => {
  test('segmented-progress gap tracks a root [data-density] (space-xs: 4 -> 2)', async ({
    page,
  }) => {
    // A segmented-progress route loads the global .cngx-segmented-progress CSS
    // (ViewEncapsulation.None); the host SETs --cngx-segmented-progress-gap from
    // --cngx-space-xs. Absolute px per rung, not relative compaction.
    await gotoDemo(page, 'common/display/segmented-progress/value-total');
    await page.locator('.cngx-segmented-progress').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-segmented-progress', '--cngx-segmented-progress-gap')).toBe(
      '4px',
    );
    expect(
      await resolveVar(page, 'cngx-segmented-progress', '--cngx-segmented-progress-gap', {
        density: 'compact',
      }),
    ).toBe('2px');
  });
});

test.describe('common/popover - panel padding derives from the density scale', () => {
  test('popover-panel padding tracks a root [data-density] (space-md: 16 -> 8)', async ({
    page,
  }) => {
    // The panel-variants route renders cngx-popover-panel inline, loading the
    // global .cngx-popover-panel CSS; the :scope SETs --cngx-popover-panel-padding.
    await gotoDemo(page, 'common/popover/popover-panel/variants');
    await page.locator('.cngx-popover-panel').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-popover-panel', '--cngx-popover-panel-padding')).toBe(
      '16px',
    );
    expect(
      await resolveVar(page, 'cngx-popover-panel', '--cngx-popover-panel-padding', {
        density: 'compact',
      }),
    ).toBe('8px');
  });
});

test.describe('common/dialog - bottom-sheet padding derives from the density scale', () => {
  test('bottom-sheet padding tracks a root [data-density] (space-lg: 24 -> 12)', async ({
    page,
  }) => {
    // Dialog/bottom-sheet are Track B (@cngx/themes/cngx.css, shipped globally),
    // so dialog.cngx-bottom-sheet rules are present on any route; the :scope SETs
    // --cngx-bottom-sheet-padding from --cngx-space-lg.
    await gotoDemo(page, 'common/dialog/alert-dialog');
    expect(
      await resolveVar(page, 'cngx-bottom-sheet', '--cngx-bottom-sheet-padding', { tag: 'dialog' }),
    ).toBe('24px');
    expect(
      await resolveVar(page, 'cngx-bottom-sheet', '--cngx-bottom-sheet-padding', {
        tag: 'dialog',
        density: 'compact',
      }),
    ).toBe('12px');
  });
});

test.describe('common/card-grid - gap derives from the density scale', () => {
  test('card-grid gap tracks a root [data-density] (space-md: 16 -> 8)', async ({ page }) => {
    // A card-grid route loads the global .cngx-card-grid CSS (ViewEncapsulation.None);
    // the :scope SETs --cngx-card-grid-gap from --cngx-space-md.
    await gotoDemo(page, 'common/card/card-grid/basic-grid');
    await page.locator('.cngx-card-grid').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-card-grid', '--cngx-card-grid-gap')).toBe('16px');
    expect(
      await resolveVar(page, 'cngx-card-grid', '--cngx-card-grid-gap', { density: 'compact' }),
    ).toBe('8px');
  });
});

test.describe('ui/tabs - pill-strip spacing derives from the density scale', () => {
  test('pill tab gap tracks a root [data-density] under the pill skin (tie 6->xs: 4 -> 2)', async ({
    page,
  }) => {
    // The pill skin is @scope (.cngx-tab-group[data-skin='pill']) in the
    // ViewEncapsulation.None tab-group stylesheet; the :scope SETs
    // --cngx-tab-pill-gap from --cngx-space-xs. Probe a synthetic host carrying
    // both the class and [data-skin='pill'] so it IS the scope root. The 6->xs
    // tie means comfortable reads 4 (NOT the old 6px literal), compact reads 2.
    await gotoDemo(page, 'ui/tabs/tab-skins/pill');
    await page.locator('cngx-tab-group').first().waitFor({ state: 'attached' });
    expect(
      await resolveVar(page, 'cngx-tab-group', '--cngx-tab-pill-gap', {
        tag: 'cngx-tab-group',
        dataSkin: 'pill',
      }),
    ).toBe('4px');
    expect(
      await resolveVar(page, 'cngx-tab-group', '--cngx-tab-pill-gap', {
        tag: 'cngx-tab-group',
        dataSkin: 'pill',
        density: 'compact',
      }),
    ).toBe('2px');
  });
});

test.describe('common/tabs - tab padding derives from the density scale', () => {
  test('tab padding tracks a root [data-density] (space-sm: 8/8 -> 4/4)', async ({ page }) => {
    // cngx-tab-group (ui/tabs) loads the common tabs-base CSS; the host SETs
    // --cngx-tab-padding from --cngx-space-sm (both axes, inherits:true to the tabs).
    await gotoDemo(page, 'ui/tabs/tab-layout/fitted-and-tab-alignment');
    await page.locator('cngx-tab-group').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, '', '--cngx-tab-padding', { tag: 'cngx-tab-group' })).toBe(
      '8px 8px',
    );
    expect(
      await resolveVar(page, '', '--cngx-tab-padding', {
        tag: 'cngx-tab-group',
        density: 'compact',
      }),
    ).toBe('4px 4px');
  });
});

test.describe('common/data - metric gap derives from the density scale', () => {
  test('metric gap tracks a root [data-density] (shift 2->4 = space-xs: 4 -> 2)', async ({
    page,
  }) => {
    // A metric route loads the global .cngx-metric CSS (ViewEncapsulation.None);
    // the :scope SETs --cngx-metric-gap from --cngx-space-xs. Probe the SHIFTED
    // token: compact reads 2, NOT the old literal 2 in every density.
    await gotoDemo(page, 'common/data/metric/standalone-metrics');
    await page.locator('.cngx-metric').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-metric', '--cngx-metric-gap')).toBe('4px');
    expect(await resolveVar(page, 'cngx-metric', '--cngx-metric-gap', { density: 'compact' })).toBe(
      '2px',
    );
  });
});

test.describe('common/card — padding derives from the density scale', () => {
  test.beforeEach(async ({ page }) => {
    // Any card route loads the global .cngx-card CSS (ViewEncapsulation.None).
    await gotoDemo(page, 'common/card/title-subtitle-footer');
    await expect(page.locator('.cngx-card').first()).toBeVisible();
  });

  test('.cngx-card padding tracks [data-density] (space-md: 16 / 8 / 20)', async ({ page }) => {
    // --cngx-card-padding is intentionally unregistered, so the
    // var(--cngx-card-padding, var(--cngx-space-md)) fallback fires and
    // follows the density swap. Before the un-register it was pinned to
    // the 16px @property initial-value in every density.
    expect(await paddingTopOf(page, 'cngx-card')).toBe('16px');
    expect(await paddingTopOf(page, 'cngx-card', { density: 'compact' })).toBe('8px');
    expect(await paddingTopOf(page, 'cngx-card', { density: 'spacious' })).toBe('20px');
  });
});

test.describe('forms/input - rating spacing derives from the density scale', () => {
  test('rating item-padding tracks a root [data-density] (shift 2->4 = space-xs: 4 -> 2)', async ({
    page,
  }) => {
    // CngxRating is ViewEncapsulation.Emulated: its :host SET rule is rewritten
    // with an _nghost attribute, so the synthetic-element helper can't reach it.
    // Probe the REAL rendered host instead; --cngx-space-* (inherits:true) cascades
    // from a documentElement [data-density] into the emulated host. Probe the
    // SHIFTED token (2->4): compact reads 2, NOT the old literal 2 in every density.
    await gotoDemo(page, 'forms/input/rating/basic');
    const host = page.locator('cngx-rating').first();
    await host.waitFor({ state: 'attached' });
    expect(
      await host.evaluate((el) =>
        getComputedStyle(el).getPropertyValue('--cngx-rating-item-padding').trim(),
      ),
    ).toBe('4px');
    expect(
      await host.evaluate((el) => {
        document.documentElement.setAttribute('data-density', 'compact');
        const v = getComputedStyle(el).getPropertyValue('--cngx-rating-item-padding').trim();
        document.documentElement.removeAttribute('data-density');
        return v;
      }),
    ).toBe('2px');
  });
});

test.describe('forms/select — shared option padding derives from the density scale', () => {
  test('.cngx-select__option padding tracks a root [data-density] (xs/sm block tie xs/sm->xs = 4->2)', async ({
    page,
  }) => {
    // A select route loads the global select-base CSS (ViewEncapsulation.None);
    // the read-site rule SETs --cngx-select-option-padding from
    // --cngx-space-xs/--cngx-space-sm. The block half is the shifted xs (6->4),
    // so compact reads 2px 4px, NOT the old literal 0.375rem 0.5rem.
    // resolveVar builds its own probe element; a closed panel renders no rows.
    await gotoDemo(page, 'forms/select/single-select/clearable');
    await page.locator('cngx-select').first().waitFor({ state: 'attached' });
    expect(await resolveVar(page, 'cngx-select__option', '--cngx-select-option-padding')).toBe(
      '4px 8px',
    );
    expect(
      await resolveVar(page, 'cngx-select__option', '--cngx-select-option-padding', {
        density: 'compact',
      }),
    ).toBe('2px 4px');
  });
});

test.describe('forms/select — combobox trigger gap derives from the density scale', () => {
  test('.cngx-combobox__trigger gap tracks a root [data-density] (tie xs/sm->xs, shift 6->4)', async ({
    page,
  }) => {
    // The combobox trigger rule is @scope (.cngx-combobox)-wrapped, so the probe
    // sits under a .cngx-combobox host. The gap token stays unset so an ancestor
    // value can cascade in, and the gap reads --cngx-space-xs in its fallback:
    // comfortable reads 4 (the shifted xs, NOT the old 6px), compact reads 2 -
    // catching a mis-ranked shift, not just an exact rung.
    await gotoDemo(page, 'forms/select/combobox/combobox-basic-tag-picker-with-typeahead-filter');
    await page.locator('.cngx-combobox__trigger').first().waitFor({ state: 'attached' });
    expect(
      await resolveVar(page, 'cngx-combobox__trigger', 'column-gap', {
        hostClass: 'cngx-combobox',
      }),
    ).toBe('4px');
    expect(
      await resolveVar(page, 'cngx-combobox__trigger', 'column-gap', {
        hostClass: 'cngx-combobox',
        density: 'compact',
      }),
    ).toBe('2px');
  });
});

test.describe('forms/filter-builder — action-button padding derives from the density scale', () => {
  test('.cngx-filter-builder__action-button padding tracks [data-density] (inline shift 10->8 = sm)', async ({
    page,
  }) => {
    // The builder rules are @scope (cngx-filter-builder)-wrapped (a tag scope
    // root), so the probe sits under a <cngx-filter-builder> host. action-padding
    // SETs xs/sm; the inline half is the shifted sm (10->8), so compact reads
    // 2px 4px — catching a mis-ranked shift.
    await gotoDemo(page, 'forms/filter-builder/seeded-tree-and-or-composition');
    await page
      .locator('.cngx-filter-builder__action-button')
      .first()
      .waitFor({ state: 'attached' });
    expect(
      await resolveVar(
        page,
        'cngx-filter-builder__action-button',
        '--cngx-filter-builder-action-padding',
        { hostTag: 'cngx-filter-builder' },
      ),
    ).toBe('4px 8px');
    expect(
      await resolveVar(
        page,
        'cngx-filter-builder__action-button',
        '--cngx-filter-builder-action-padding',
        { hostTag: 'cngx-filter-builder', density: 'compact' },
      ),
    ).toBe('2px 4px');
  });
});

test.describe('forms/field — file-drop padding derives from the density scale', () => {
  test('.cngx-file-drop padding tracks a root [data-density] (space-xl: 32 / 16)', async ({
    page,
  }) => {
    // The dropzone rule is @scope (.cngx-file-drop) { :scope }, so a bare
    // .cngx-file-drop synthetic element IS the scope root and picks up the SET.
    // Track B CSS ships globally via @cngx/themes/cngx.css. padding 32 -> xl.
    await gotoDemo(page, 'forms/input/file-drop/image-upload');
    await page.locator('.cngx-file-drop').first().waitFor({ state: 'attached' });
    expect(await paddingTopOf(page, 'cngx-file-drop')).toBe('32px');
    expect(await paddingTopOf(page, 'cngx-file-drop', { density: 'compact' })).toBe('16px');
  });
});
