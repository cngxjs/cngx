/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuItem } from './context-menu-item.component';

// Runs in a real Chromium (the `test-geometry` target) against the working-tree
// context-menu bridge (`./context-menu-bridge-edge.spec-host.scss`). The bridge
// drops the border for mat-menu fidelity and forced colors drop the shadow, so
// the bridged menu had no edge under forced colors. The bridge restores a
// CanvasText border only there. The menu is opened for real: the host switches
// to `display: flex` only under `:popover-open`.

@Component({
  selector: 'cngx-context-menu-bridge-edge-host',
  standalone: true,
  imports: [CngxContextMenu, CngxContextMenuItem],
  styleUrls: [
    '../../core/theming/layers.css',
    '../../core/theming/system-tokens.css',
    './context-menu-bridge-edge.spec-host.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-context-menu ariaLabel="Edit">
      <cngx-context-menu-item value="cut">Cut</cngx-context-menu-item>
      <cngx-context-menu-item value="paste">Paste</cngx-context-menu-item>
    </cngx-context-menu>
    <span class="bridge-surface" style="background-color: var(--mat-sys-surface-container)"></span>
  `,
})
class ContextMenuBridgeEdgeHost {}

let mountedRoot: HTMLElement | null = null;

function openMenu(): HTMLElement {
  const fixture = TestBed.createComponent(ContextMenuBridgeEdgeHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  const menu = mountedRoot.querySelector<HTMLElement>('cngx-context-menu');
  if (!menu) {
    throw new Error('cngx-context-menu did not render');
  }
  menu.showPopover();
  fixture.detectChanges();
  expect(menu.matches(':popover-open')).toBe(true);
  return menu;
}

afterEach(async () => {
  mountedRoot?.querySelector<HTMLElement>('cngx-context-menu:popover-open')?.hidePopover();
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe('bridged context menu edge', () => {
  it('draws a solid opaque border under forced colors', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    const menu = openMenu();
    expect(computedValue(menu, 'border-top-style')).toBe('solid');
    expect(parseFloat(computedValue(menu, 'border-top-width'))).toBeGreaterThan(0);
    expect(rasterise(computedValue(menu, 'border-top-color'))[3]).toBe(255);
  });

  it('keeps the bridge without a border when colors are not forced', () => {
    const menu = openMenu();
    expect(computedValue(menu, 'border-top-style')).toBe('none');
  });

  it('paints the bridged surface, not the foundation surface', () => {
    const menu = openMenu();
    const probe = mountedRoot?.querySelector<HTMLElement>('.bridge-surface');
    if (!probe) {
      throw new Error('.bridge-surface did not render');
    }
    expect(computedValue(menu, 'background-color')).toBe(computedValue(probe, 'background-color'));
  });
});
