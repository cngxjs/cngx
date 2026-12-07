import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';

import type { CngxActiveDescendant } from '@cngx/common/a11y';

import type { CngxMenuHost } from './menu-host.token';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';
import { resolveMenuActivation } from './menu-trigger-lifecycle';

function mockMenu(activeId: string | null, submenus: readonly CngxMenuSubmenuLike[] = []) {
  return {
    ad: { activeId: signal(activeId) } as unknown as CngxActiveDescendant,
    submenuItems: signal(submenus),
    id: signal('menu'),
    focus: vi.fn(),
    contains: () => false,
    registerSubmenuItem: () => () => {},
  } satisfies CngxMenuHost;
}

function submenu(id: string, inner: CngxMenuHost | null): CngxMenuSubmenuLike {
  return { id, inner, isOpen: signal(false), open: vi.fn(), close: vi.fn() };
}

describe('resolveMenuActivation', () => {
  it('opens the submenu of an active submenu parent, whatever the key', () => {
    const parent = submenu('p', mockMenu(null));
    const menu = mockMenu('p', [parent]);
    for (const key of ['Enter', ' ', null]) {
      expect(resolveMenuActivation({ menu, activeRole: 'menuitem', key })).toEqual({
        kind: 'open-submenu',
        submenu: parent,
      });
    }
  });

  it('treats an inert submenu brain as a leaf and closes', () => {
    const menu = mockMenu('leaf', [submenu('leaf', null)]);
    expect(resolveMenuActivation({ menu, activeRole: 'menuitem', key: null })).toEqual({
      kind: 'close-all',
    });
  });

  it.each([
    ['menuitemcheckbox', null, 'keep-open'],
    ['menuitemcheckbox', ' ', 'keep-open'],
    ['menuitemcheckbox', 'Enter', 'close-all'],
    ['menuitemradio', null, 'keep-open'],
    ['menuitemradio', ' ', 'keep-open'],
    ['menuitemradio', 'Enter', 'close-all'],
    ['menuitem', null, 'close-all'],
    ['menuitem', ' ', 'close-all'],
    ['menuitem', 'Enter', 'close-all'],
    [null, ' ', 'close-all'],
  ] as const)('role %s with key %s routes to %s', (activeRole, key, kind) => {
    const menu = mockMenu('item');
    expect(resolveMenuActivation({ menu, activeRole, key })).toEqual({ kind });
  });

  it('closes when nothing is active', () => {
    const menu = mockMenu(null, [submenu('p', mockMenu(null))]);
    expect(resolveMenuActivation({ menu, activeRole: null, key: 'Enter' })).toEqual({
      kind: 'close-all',
    });
  });
});
