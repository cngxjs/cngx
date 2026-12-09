import { expect, test, type Locator } from '@playwright/test';

const ROUTE = '/#/common/interactive/context-menu/right-click-target-zone';

// `toBeVisible()` also passes during the 200 ms close transition. Checking the
// closing class first means a close that starts between the two checks fails
// the positive one instead of passing a retried negation. A parent that a
// submenu pick wrongly dismisses still reads open right after the click and
// starts closing about 100 ms later, so check the parents only once the
// deeper panel has settled open too.
async function expectSettledOpen(popover: Locator): Promise<void> {
  await expect(popover).not.toHaveClass(/cngx-popover--closing/);
  await expect(popover).toHaveClass(/cngx-popover--open/);
}

test.describe('CngxContextMenuTrigger demo', () => {
  test('right-click opens the popover and anchors it at pointer', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.scrollIntoViewIfNeeded();
    const zoneBox = (await zone.boundingBox())!;
    const popover = page.locator('[cngxPopover]');
    const menu = page.locator('[role="menu"]');

    const openAt = async (position: { x: number; y: number }) => {
      await zone.click({ button: 'right', position });
      await expect(menu).toBeVisible();
      await expectSettledOpen(popover);
      return (await popover.boundingBox())!;
    };

    const first = await openAt({ x: 30, y: 20 });
    // A role-less zone allows no aria-expanded (ARIA 1.2); the trigger gates it.
    await expect(zone).not.toHaveAttribute('aria-expanded');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    const second = await openAt({ x: 150, y: 60 });

    // bottom-start: the start edge sits on the pointer and follows it.
    expect(Math.abs(first.x - (zoneBox.x + 30))).toBeLessThanOrEqual(4);
    expect(Math.abs(second.x - first.x - 120)).toBeLessThanOrEqual(2);
    expect(Math.abs(second.y - first.y - 40)).toBeLessThanOrEqual(2);
  });

  test('Shift+F10 opens the popover from keyboard', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.locator('[role="menu"]')).toBeVisible();
  });

  test('Escape closes and restores focus to the zone', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="menu"]')).toBeHidden();
    await expect(zone).toBeFocused();
  });

  test('pointerdown outside dismisses the menu', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.click({ button: 'right' });
    await expect(page.locator('[role="menu"]')).toBeVisible();

    await page
      .locator('h1, body')
      .first()
      .click({ position: { x: 5, y: 5 } });
    await expect(page.locator('[role="menu"]')).toBeHidden();
  });

  test('window blur dismisses the menu', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.click({ button: 'right' });
    await expect(page.locator('[role="menu"]')).toBeVisible();

    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.locator('[role="menu"]')).toBeHidden();
  });

  test('CngxMenuTrigger (dropdown) backdrop-click dismisses', async ({ page }) => {
    await page.goto('/#/common/interactive/menu/trigger/dropdown-menu');
    const trigger = page.getByRole('button', { name: 'Actions menu' });
    await trigger.click();
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await page
      .locator('h1, body')
      .first()
      .click({ position: { x: 5, y: 5 } });
    await expect(page.locator('[role="menu"]')).toBeHidden();
  });

  test('scroll-dismiss demo: scrolling closes the opt-in menu', async ({ page }) => {
    await page.goto('/#/common/interactive/context-menu/scroll-dismisses-menu');
    const zone = page.locator('.demo-scroll-zone');
    await zone.click({ button: 'right' });
    await expect(page.locator('[role="menu"]')).toBeVisible();

    await page.evaluate(() => window.dispatchEvent(new Event('scroll')));
    await expect(page.locator('[role="menu"]')).toBeHidden();
  });

  test('Shift+F10 then ArrowDown + Enter activates a menu item', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.locator('[role="menu"]')).toBeVisible();

    // The menu opens with the first item (cut) highlighted per the APG menu
    // pattern, so a single ArrowDown lands on copy.
    await page.keyboard.press('ArrowDown'); // cut -> copy
    await page.keyboard.press('Enter');

    const lastAction = page.locator('.event-row', { hasText: 'Last action' });
    await expect(lastAction.locator('.event-value')).toHaveText('copy');
    // The activation routing closes on a leaf; the story no longer hides it.
    await expect(page.locator('[role="menu"]')).toBeHidden();
    await expect(zone).toBeFocused();
  });

  test('typeahead jumps to the matching item', async ({ page }) => {
    await page.goto(ROUTE);
    const zone = page.locator('.demo-context-menu-zone');
    await zone.click({ button: 'right' });
    await expect(page.locator('[role="menu"]')).toBeVisible();

    await page.keyboard.press('d'); // jump to "delete"
    await page.keyboard.press('Enter');

    const lastAction = page.locator('.event-row', { hasText: 'Last action' });
    await expect(lastAction.locator('.event-value')).toHaveText('delete');
  });
});

test.describe('CngxContextMenu leaf activation', () => {
  test('with reduced motion, Enter on a leaf runs the action and hides the menu', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/ui/context-menu/basic/static-items');
    const zone = page.locator('.demo-ctx-zone');
    await zone.focus();
    await page.keyboard.press('Shift+F10');
    const menu = page.getByRole('menu', { name: 'Clipboard actions' });
    await expect(menu).toBeVisible();

    await page.keyboard.press('Enter');

    const lastAction = page.locator('.event-row', { hasText: 'Last action' });
    await expect(lastAction.locator('.event-value')).toHaveText('Copy');
    await expect(menu).toBeHidden();
  });
});

test.describe('CngxContextMenu three-level submenu', () => {
  const THREE_LEVEL = '/#/ui/context-menu/submenu/three-level-menu';

  test('click opens two submenu levels, parents stay open, the third panel highlights its first item', async ({
    page,
  }) => {
    await page.goto(THREE_LEVEL);
    await page.locator('.demo-ctx-zone').click({ button: 'right' });
    const root = page.getByRole('menu', { name: 'Document actions' });
    await expect(root).toBeVisible();

    await root.getByRole('menuitem', { name: 'Export as' }).click();
    const exportMenu = page.getByRole('menu', { name: 'Export format' });
    await expect(exportMenu).toBeVisible();

    await exportMenu.getByRole('menuitem', { name: 'Image' }).click();
    const imageMenu = page.getByRole('menu', { name: 'Image format' });
    await expectSettledOpen(imageMenu);
    await expectSettledOpen(root);
    await expectSettledOpen(exportMenu);
    // The third panel highlights its first item through its own
    // aria-activedescendant.
    const png = imageMenu.getByRole('menuitem', { name: 'PNG' });
    await expect(imageMenu).toHaveAttribute(
      'aria-activedescendant',
      (await png.getAttribute('id'))!,
    );
  });

  test('Enter opens two submenu levels, parents stay open, the third panel highlights its first item', async ({
    page,
  }) => {
    await page.goto(THREE_LEVEL);
    const zone = page.locator('.demo-ctx-zone');
    await zone.focus();
    await page.keyboard.press('Shift+F10');
    const root = page.getByRole('menu', { name: 'Document actions' });
    await expect(root).toBeVisible();

    // The first item of each panel is the submenu parent and opens highlighted.
    await page.keyboard.press('Enter');
    const exportMenu = page.getByRole('menu', { name: 'Export format' });
    await expect(exportMenu).toBeVisible();

    await page.keyboard.press('Enter');
    const imageMenu = page.getByRole('menu', { name: 'Image format' });
    await expectSettledOpen(imageMenu);
    await expectSettledOpen(root);
    await expectSettledOpen(exportMenu);
    const png = imageMenu.getByRole('menuitem', { name: 'PNG' });
    await expect(imageMenu).toHaveAttribute(
      'aria-activedescendant',
      (await png.getAttribute('id'))!,
    );

    await page.keyboard.press('ArrowLeft');
    await expect(imageMenu).toBeHidden();
    await expectSettledOpen(exportMenu);
    await expectSettledOpen(root);
  });
});
