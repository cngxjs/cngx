import type { Page } from '@playwright/test';
import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: the declarative option elements hosted in a listbox the consumer
// composes from CngxPopover + CngxListboxTrigger + CngxListbox.
const ROUTE = 'forms/select/declarative/assemble-it-yourself';

const triggerOf = (page: Page) => page.locator('main button.chip');
const listboxOf = (page: Page) => page.getByRole('listbox', { name: 'Color' });
const valueOf = (page: Page) =>
  page.locator('.event-row', { hasText: 'Value' }).locator('.event-value');

test.describe('declarative options in an assembled listbox', () => {
  test.beforeEach(async ({ page }) => {
    await gotoDemo(page, ROUTE);
  });

  test('mounts the assembled listbox atoms, not the CngxSelect organism', async ({ page }) => {
    const artifact = page.locator('.cngx-ex-artifact');
    await expect(artifact.locator('button[aria-haspopup="listbox"]')).toHaveCount(1);
    await expect(artifact.locator('[role="listbox"]')).toHaveCount(1);
    await expect(artifact.locator('cngx-select')).toHaveCount(0);
  });

  test('the trigger aria-controls names the listbox element', async ({ page }) => {
    const id = await triggerOf(page).getAttribute('aria-controls');
    expect(id).toBeTruthy();
    await expect(page.locator(`[id="${id}"]`)).toHaveAttribute('role', 'listbox');
  });

  test('renders the divider between the two groups', async ({ page }) => {
    await triggerOf(page).click();
    const listbox = listboxOf(page);
    await expect(listbox).toBeVisible();
    const order = await listbox.evaluate((lb) =>
      Array.from(lb.children).map((el) => el.tagName.toLowerCase()),
    );
    expect(order).toEqual(['cngx-optgroup', 'cngx-select-divider', 'cngx-optgroup']);
  });

  test('picks Blue by click', async ({ page }) => {
    await triggerOf(page).click();
    await listboxOf(page).getByRole('option', { name: 'Blue' }).click();
    await expect(valueOf(page)).toHaveText('blue');
  });

  test('picks Blue by keyboard', async ({ page }) => {
    const trigger = triggerOf(page);
    await trigger.focus();
    await trigger.press('Enter');
    await expect(listboxOf(page)).toBeVisible();
    await trigger.press('b');
    await trigger.press('Enter');
    await expect(valueOf(page)).toHaveText('blue');
  });
});

// A bare cngxPopover resets the UA popover chrome to transparent by design;
// the story composes CngxPopoverPanel so the options sit on its surface.
test.describe('assembled listbox popover surface', () => {
  test('the open popover paints an opaque background', async ({ page }) => {
    await gotoDemo(page, ROUTE);
    await triggerOf(page).click();
    const listbox = listboxOf(page);
    await expect(listbox).toBeVisible();
    const alpha = await listbox.evaluate((lb) => {
      const popover = lb.closest('[popover]');
      if (!popover) {
        return -1;
      }
      const probe = document.createElement('canvas').getContext('2d')!;
      probe.fillStyle = getComputedStyle(popover).backgroundColor;
      probe.fillRect(0, 0, 1, 1);
      return probe.getImageData(0, 0, 1, 1).data[3];
    });
    expect(alpha).toBe(255);
  });
});
