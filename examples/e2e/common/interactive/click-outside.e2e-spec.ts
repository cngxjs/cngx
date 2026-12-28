import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxClickOutside listens to pointerdown on the document and
// emits (clickOutside) when the target is outside its host.

test.describe('common/interactive/click-outside', () => {
  test('dropdown: clicking outside closes; clicking the inner button does not', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/gestures/click-outside/dropdown');

    const toggle = page.getByRole('button', { name: /Toggle dropdown/ });
    const status = page.locator('.output-badge');

    await expect(status).toContainText('closed');

    await toggle.click();
    await expect(status).toContainText('open');
    const inner = page.getByRole('button', { name: "Inner button (does not close)" });
    await expect(inner).toBeVisible();

    // Click the inner button — propagation is stopped so the dropdown
    // stays open.
    await inner.click();
    await expect(status).toContainText('open');

    // Click somewhere outside (the body, well away from the dropdown).
    await page.mouse.click(10, 10);
    await expect(status).toContainText('closed');

    // The toggle controls the dropdown, so its press is not outside and
    // closes the open dropdown instead of closing and reopening it.
    await toggle.click();
    await expect(status).toContainText('open');
    await toggle.click();
    await expect(status).toContainText('closed');
  });

  test('dropdown: Escape on the toggle closes; tabbing out of the panel closes', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/gestures/click-outside/dropdown');

    const toggle = page.getByRole('button', { name: /Toggle dropdown/ });
    const status = page.locator('.output-badge');

    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(status).toContainText('open');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(status).toContainText('closed');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(status).toContainText('open');
    await page.keyboard.press('Tab');
    const inner = page.getByRole('button', { name: 'Inner button (does not close)' });
    await expect(inner).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(status).toContainText('closed');
    await expect(toggle).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(status).toContainText('open');
    await page.keyboard.press('Tab');
    await expect(inner).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(status).toContainText('closed');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('enabled-toggle: outside clicks bump the counter; disabled stops emissions', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/gestures/click-outside/enabled-toggle');

    const badge = page.locator('.output-badge').filter({ hasText: 'Outside clicks' });
    const counter = badge.locator('strong');
    const toggleBtn = page.getByRole('button', { name: /(Disable|Enable) outside detection/ });

    const startCount = parseInt((await counter.textContent()) ?? '0', 10);

    // While enabled, an outside click must bump the counter.
    await page.mouse.click(10, 10);
    await expect
      .poll(async () => parseInt((await counter.textContent()) ?? '0', 10))
      .toBeGreaterThan(startCount);

    // Disable the directive (the click on the toggle itself is also outside
    // the host, so it counts before disable takes effect — sample AFTER).
    await toggleBtn.click();
    await expect(toggleBtn).toContainText('Enable outside detection');
    const afterDisableCount = parseInt((await counter.textContent()) ?? '0', 10);

    // Further outside clicks must NOT bump the counter while disabled.
    await page.mouse.click(10, 10);
    await page.mouse.click(20, 20);
    await page.waitForTimeout(150);
    const afterClicksCount = parseInt((await counter.textContent()) ?? '0', 10);
    expect(afterClicksCount).toBe(afterDisableCount);

  });
  test('event-type: pointerdown counts on press, click only on release', async ({ page }) => {
    await gotoDemo(page, 'common/interactive/gestures/click-outside/event-type');

    const valueOf = (label: string) =>
      page
        .locator('.event-row')
        .filter({ has: page.getByText(label, { exact: true }) })
        .locator('.event-value');
    const presses = valueOf('Outside presses');

    // The raw mouse does not wait for the demo: the readout renders in the
    // pass that attaches the document listener.
    await expect(presses).toHaveText('0');
    await page.mouse.move(10, 10);
    await page.mouse.down();
    await expect(presses).toHaveText('1');
    await expect(valueOf('Last event')).toHaveText('pointerdown');
    await page.mouse.up();

    // The press on the switch is itself outside and still counts as a
    // pointerdown; the click listener attaches after the switch.
    const clickType = page.getByRole('button', { name: 'click', exact: true });
    await clickType.click();
    await expect(clickType).toHaveAttribute('aria-pressed', 'true');
    await expect(presses).toHaveText('2');
    await page.mouse.move(10, 10);
    await page.mouse.down();
    await expect(presses).toHaveText('2');
    await page.mouse.up();
    await expect(presses).toHaveText('3');
    await expect(valueOf('Last event')).toHaveText('click');
  });
});
