import { expect, test, type Locator, type Page } from '@playwright/test';

/* A panel opened by keyboard under a resting pointer keeps the keyboard
   highlight. With the gate bypassed (Playwright 1.64.1) the native case fails
   on Chromium and Firefox for every surface and on WebKit for CngxSelect: the
   engines fire `pointerenter` on an item that appears under a parked pointer.
   The synthetic case (an enter without movement) fails on every engine, so it
   pins the gate where an engine sends no boundary event on show. */

interface Surface {
  readonly name: string;
  readonly route: string;
  /** Element that carries `aria-activedescendant`. */
  adHolder(page: Page): Locator;
  items(page: Page): Locator;
  /** Opens the panel by pointer, from a closed state. */
  openByPointer(page: Page): Promise<void>;
  /** Opens the panel by keyboard, from a closed state, focus on the trigger. */
  openByKeyboard(page: Page): Promise<void>;
  /** Item picked by mouse before the keyboard reopen. */
  readonly pickIndex: number;
  /** Item the pointer rests over during the keyboard reopen. */
  readonly parkIndex: number;
  /** Item the keyboard open highlights, or `null` for no highlight. */
  readonly keyboardIndex: number | null;
}

const SELECT: Surface = {
  // CngxSelect re-highlights the selected option on every open
  // (`handlePanelOpened`), so the keyboard expectation is the pick.
  name: 'CngxSelect',
  route: '/#/forms/select/single-select/signal-forms-required',
  adHolder: (page) => page.locator('cngx-select').first().locator('[role="combobox"]'),
  items: (page) => page.locator('cngx-select').first().locator('[role="option"]'),
  openByPointer: (page) => page.locator('cngx-select').first().locator('[role="combobox"]').click(),
  openByKeyboard: async (page) => {
    await page.locator('cngx-select').first().locator('[role="combobox"]').focus();
    await page.keyboard.press('Alt+ArrowDown');
  },
  pickIndex: 0,
  parkIndex: 2,
  keyboardIndex: 0,
};

const SURFACES: readonly Surface[] = [
  SELECT,
  {
    name: 'CngxListboxTrigger',
    route: '/#/common/interactive/listbox/trigger/select-dropdown',
    adHolder: (page) => page.locator('button.demo-listbox-trigger'),
    items: (page) => page.locator('#color-listbox [role="option"]'),
    openByPointer: (page) => page.locator('button.demo-listbox-trigger').click(),
    openByKeyboard: async (page) => {
      await page.locator('button.demo-listbox-trigger').focus();
      await page.keyboard.press('Alt+ArrowDown');
    },
    pickIndex: 1,
    parkIndex: 1,
    keyboardIndex: null,
  },
  {
    name: 'CngxMenuTrigger',
    route: '/#/common/interactive/menu/trigger/dropdown-menu',
    adHolder: (page) => page.locator('[role="menu"]'),
    items: (page) => page.locator('[role="menu"] [role="menuitem"]'),
    openByPointer: (page) => page.locator('.cngx-ex-artifact button').first().click(),
    openByKeyboard: async (page) => {
      await page.locator('.cngx-ex-artifact button').first().focus();
      await page.keyboard.press('Enter');
    },
    pickIndex: 1,
    parkIndex: 1,
    keyboardIndex: 0,
  },
];

interface Point {
  readonly x: number;
  readonly y: number;
}

async function centerOf(item: Locator): Promise<Point> {
  const box = await item.boundingBox();
  if (!box) {
    throw new Error('item has no layout box');
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Picks `pickIndex` by mouse and leaves the pointer parked over `parkIndex`. */
async function pickAndPark(page: Page, surface: Surface): Promise<Point> {
  await page.goto(surface.route);
  const items = surface.items(page);
  await surface.openByPointer(page);
  await expect(items.nth(surface.parkIndex)).toBeVisible();
  const park = await centerOf(items.nth(surface.parkIndex));
  const pick = await centerOf(items.nth(surface.pickIndex));
  await page.mouse.click(pick.x, pick.y);
  await expect(items.nth(surface.parkIndex)).toBeHidden();
  await page.mouse.move(park.x, park.y);
  return park;
}

async function expectKeyboardHighlight(page: Page, surface: Surface): Promise<void> {
  const holder = surface.adHolder(page);
  if (surface.keyboardIndex === null) {
    await expect(holder).not.toHaveAttribute('aria-activedescendant', /.+/);
    return;
  }
  const id = await surface.items(page).nth(surface.keyboardIndex).getAttribute('id');
  await expect(holder).toHaveAttribute('aria-activedescendant', id ?? '');
}

async function settle(page: Page): Promise<void> {
  // Boundary events for a layout change arrive on the next frames.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

test.describe('a panel opened by keyboard under a resting pointer keeps the keyboard highlight', () => {
  for (const surface of SURFACES) {
    test(`${surface.name}: native resting pointer, then a real move`, async ({ page }) => {
      const park = await pickAndPark(page, surface);
      await surface.openByKeyboard(page);
      const parked = surface.items(page).nth(surface.parkIndex);
      await expect(parked).toBeVisible();
      await settle(page);
      await expectKeyboardHighlight(page, surface);

      await page.mouse.move(park.x + 1, park.y + 1);
      const parkedId = await parked.getAttribute('id');
      await expect(surface.adHolder(page)).toHaveAttribute('aria-activedescendant', parkedId ?? '');
    });

    test(`${surface.name}: synthetic enter without movement`, async ({ page }) => {
      await pickAndPark(page, surface);
      await surface.openByKeyboard(page);
      const parked = surface.items(page).nth(surface.parkIndex);
      await expect(parked).toBeVisible();
      await settle(page);
      await parked.dispatchEvent('pointerover', { pointerType: 'mouse', bubbles: true });
      await parked.dispatchEvent('pointerenter', { pointerType: 'mouse' });
      await settle(page);
      await expectKeyboardHighlight(page, surface);
    });
  }

  // No mouse pick before the open: the options mount with the panel, so no
  // key press on this page reached the gate before they did.
  test('CngxSelect: first keyboard open on a fresh page under a resting pointer', async ({
    page,
  }) => {
    const surface = SELECT;
    await page.goto(surface.route);
    await surface.openByKeyboard(page);
    const parked = surface.items(page).nth(surface.parkIndex);
    await expect(parked).toBeVisible();
    const park = await centerOf(parked);
    await page.reload();
    await page.mouse.move(park.x, park.y);
    await surface.openByKeyboard(page);
    await expect(parked).toBeVisible();
    await settle(page);
    const parkedId = await parked.getAttribute('id');
    await expect(surface.adHolder(page)).not.toHaveAttribute(
      'aria-activedescendant',
      parkedId ?? '',
    );
  });

  test('submenu: records whether a resting pointer opens a submenu (informational)', async ({
    page,
  }) => {
    await page.goto('/#/common/interactive/menu/submenu/two-level-submenu');
    const trigger = page.locator('.cngx-ex-artifact button').first();
    const submenuItem = page.locator('[role="menuitem"][aria-haspopup="menu"]').first();
    const submenu = page.locator('[role="menu"][aria-label="Recent files"]');
    await trigger.click();
    await expect(submenuItem).toBeVisible();
    const park = await centerOf(submenuItem);
    await page.keyboard.press('Escape');
    await expect(submenuItem).toBeHidden();
    await page.mouse.move(park.x, park.y);
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(submenuItem).toBeVisible();
    // The window is longer than the hover-intent open dwell.
    const opened = await submenu.waitFor({ state: 'visible', timeout: 1000 }).then(
      () => true,
      () => false,
    );
    test.info().annotations.push({
      type: 'resting-pointer-submenu',
      description: `submenu visible after a keyboard open under a resting pointer: ${opened}`,
    });
  });
});
