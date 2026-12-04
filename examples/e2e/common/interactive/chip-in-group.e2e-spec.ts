import { expect, test } from '../../_test';
import { gotoDemo } from '../../_helpers';

// Story: CngxChipInGroup leaves inside a single-select chip group. The
// selected chip is the Tab stop, arrows skip the per-chip disabled `Large`
// (form-primitives-accepted-debt.md section 4), and `Large` points at its
// visible out-of-stock reason through aria-describedby.

test.describe('common/interactive/chip-in-group', () => {
  test('keyboard-and-aria: arrows skip the disabled chip, Space selects, Delete clears', async ({
    page,
  }) => {
    await gotoDemo(page, 'common/interactive/chip/in-group/keyboard-and-aria');

    const group = page.locator('.cngx-ex-artifact cngx-chip-group');
    const medium = group.getByRole('option', { name: 'Medium', exact: true });
    const large = group.getByRole('option', { name: 'Large', exact: true });
    const xLarge = group.getByRole('option', { name: 'X-Large', exact: true });

    await expect(medium).toHaveAttribute('tabindex', '0');
    await expect(medium).toHaveAttribute('aria-selected', 'true');
    await expect(large).toHaveAttribute('aria-disabled', 'true');
    await expect(large).toHaveAttribute('aria-describedby', 'lg-out-of-stock');
    await expect(page.locator('#lg-out-of-stock')).toHaveCount(1);

    await medium.focus();
    await medium.press('ArrowRight');
    await expect(xLarge).toBeFocused();

    await xLarge.press('Space');
    await expect(xLarge).toHaveAttribute('aria-selected', 'true');
    await expect(medium).toHaveAttribute('aria-selected', 'false');

    await xLarge.press('Delete');
    await expect(xLarge).toHaveAttribute('aria-selected', 'false');

    // chip.component.css sets pointer-events: none on [aria-disabled='true'].
    await large.click({ force: true });
    await expect(large).toHaveAttribute('aria-selected', 'false');
  });
});
