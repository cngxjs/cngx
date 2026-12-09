/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue, contrastRatio } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuDivider } from './context-menu-divider.component';
import { CngxContextMenuItem } from './context-menu-item.component';
import { CngxContextMenuItemCheckbox } from './context-menu-item-checkbox.component';

// Runs in a real Chromium (the `test-geometry` target). The context menu
// surface tokens are unset by default and read the foundation at the use site,
// so a `.dark` / `.light` / `[data-color-scheme]` island paints its own
// surface, text, border and separator, and its items their own submenu caret
// and check colours. Before, the tokens were assigned on :root and resolved
// there, so every island kept the root's values.

@Component({
  selector: 'cngx-context-menu-scheme-island-host',
  standalone: true,
  imports: [
    CngxContextMenu,
    CngxContextMenuDivider,
    CngxContextMenuItem,
    CngxContextMenuItemCheckbox,
  ],
  styleUrls: ['../../core/theming/layers.css', '../../core/theming/system-tokens.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (island of islands; track island.id) {
      <section
        [attr.class]="island.cls"
        [attr.data-color-scheme]="island.scheme"
        [attr.data-island]="island.id"
      >
        <span class="probe-surface" style="color: var(--cngx-color-surface)"></span>
        <span class="probe-text" style="color: var(--cngx-color-text)"></span>
        <span class="probe-border" style="color: var(--cngx-color-border)"></span>
        <span class="probe-muted" style="color: var(--cngx-color-text-muted)"></span>
        <span class="probe-primary" style="color: var(--cngx-color-primary)"></span>
        <cngx-context-menu ariaLabel="Edit" class="main">
          <cngx-context-menu-item value="cut">Cut</cngx-context-menu-item>
          <cngx-context-menu-divider />
          <cngx-context-menu-item-checkbox class="item-check" value="wrap" [checked]="true">
            Word wrap
          </cngx-context-menu-item-checkbox>
          <cngx-context-menu-item class="item-sub" value="export" [submenu]="sub">
            Export as
          </cngx-context-menu-item>
        </cngx-context-menu>
        <cngx-context-menu ariaLabel="Export as" #sub="cngxContextMenu">
          <cngx-context-menu-item value="pdf">PDF</cngx-context-menu-item>
        </cngx-context-menu>
      </section>
    }
  `,
})
class ContextMenuSchemeIslandHost {
  protected readonly islands = [
    { id: 'class-dark', cls: 'dark', scheme: null },
    { id: 'attr-dark', cls: null, scheme: 'dark' },
    { id: 'class-light', cls: 'light', scheme: null },
    { id: 'attr-light', cls: null, scheme: 'light' },
  ];
}

let mountedRoot: HTMLElement | null = null;

function mount(): HTMLElement {
  const fixture = TestBed.createComponent(ContextMenuSchemeIslandHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

function one(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el;
}

const island = (root: ParentNode, id: string): HTMLElement => one(root, `[data-island="${id}"]`);

const ink = (scope: ParentNode, selector: string): string =>
  computedValue(one(scope, selector), 'color');

/** Opens the island's menu for real: the host lays out only under `:popover-open`. */
function openMenu(scope: HTMLElement): HTMLElement {
  const menu = one(scope, 'cngx-context-menu.main');
  menu.showPopover();
  expect(menu.matches(':popover-open')).toBe(true);
  return menu;
}

function expectMenuFollowsIsland(scope: HTMLElement): void {
  const menu = openMenu(scope);
  expect(computedValue(menu, 'background-color')).toBe(ink(scope, '.probe-surface'));
  expect(computedValue(menu, 'color')).toBe(ink(scope, '.probe-text'));
  expect(computedValue(menu, 'border-top-color')).toBe(ink(scope, '.probe-border'));
  expect(computedValue(one(scope, 'cngx-context-menu-divider'), 'background-color')).toBe(
    ink(scope, '.probe-border'),
  );
  expect(ink(scope, '.item-sub .cngx-menu-item__suffix')).toBe(ink(scope, '.probe-muted'));
  expect(ink(scope, '.item-check .cngx-menu-item__check')).toBe(ink(scope, '.probe-primary'));
}

describe('context menu tokens follow dark and light islands', () => {
  afterEach(() => {
    mountedRoot?.querySelector<HTMLElement>('cngx-context-menu:popover-open')?.hidePopover();
    mountedRoot?.remove();
    mountedRoot = null;
    // isolate: false shares one environment across the file.
    document.documentElement.removeAttribute('data-color-scheme');
  });

  it.each(['class-dark', 'attr-dark'])(
    'a %s island under a light root paints the island values',
    (id) => {
      expectMenuFollowsIsland(island(mount(), id));
    },
  );

  it.each(['class-light', 'attr-light'])(
    'a %s island under a dark root paints the island values',
    (id) => {
      document.documentElement.setAttribute('data-color-scheme', 'dark');
      expectMenuFollowsIsland(island(mount(), id));
    },
  );

  it('a dark island does not inherit the light root surface', () => {
    const root = mount();
    const dark = openMenu(island(root, 'class-dark'));
    const darkSurface = computedValue(dark, 'background-color');
    dark.hidePopover();
    const light = openMenu(island(root, 'class-light'));
    expect(darkSurface).not.toBe(computedValue(light, 'background-color'));
  });

  it('the menu text on a dark island surface clears 4.5:1', () => {
    const menu = openMenu(island(mount(), 'class-dark'));
    expect(
      contrastRatio(computedValue(menu, 'color'), computedValue(menu, 'background-color')),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
