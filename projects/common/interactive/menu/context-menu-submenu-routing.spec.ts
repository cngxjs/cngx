import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CngxActiveDescendant } from '@cngx/common/a11y';

import {
  createContextMenuTriggerCore,
  type CngxContextMenuTriggerCore,
  type CngxContextMenuTriggerPopoverRef,
} from './context-menu-trigger-core';
import type { CngxMenuDismissHandlerFactory } from './dismiss-handler';
import { createMenuFocusStack } from './menu-focus-stack';
import { DEFAULT_MENU_CONFIG } from './menu-config';
import type { CngxMenuHost } from './menu-host.token';
import { createW3CMenuStrategy } from './menu-nav-strategy';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';

interface MockMenu {
  host: CngxMenuHost;
  activeId: ReturnType<typeof signal<string | null>>;
  highlightFirst: ReturnType<typeof vi.fn>;
  highlightNext: ReturnType<typeof vi.fn>;
  submenus: ReturnType<typeof signal<readonly CngxMenuSubmenuLike[]>>;
  orientation: ReturnType<typeof signal<'vertical' | 'horizontal'>>;
  activationKey: ReturnType<typeof signal<string | null>>;
}

function mockMenu(): MockMenu {
  const activeId = signal<string | null>(null);
  const highlightFirst = vi.fn();
  const highlightNext = vi.fn();
  const submenus = signal<readonly CngxMenuSubmenuLike[]>([]);
  const orientation = signal<'vertical' | 'horizontal'>('vertical');
  const activationKey = signal<string | null>(null);
  const ad = {
    activeId,
    activeItem: signal<unknown>(null),
    highlightFirst,
    highlightNext,
    activateCurrent: vi.fn(),
    activationKey,
    orientation,
  } as unknown as CngxActiveDescendant;
  return {
    host: {
      ad,
      id: signal('cngx-menu-mock'),
      contains: () => false,
      submenuItems: submenus,
      focus: vi.fn(),
      registerSubmenuItem: () => () => {},
    },
    activeId,
    highlightFirst,
    highlightNext,
    submenus,
    orientation,
    activationKey,
  };
}

function mockSubmenu(id: string, inner: CngxMenuHost): CngxMenuSubmenuLike {
  return { id, inner, isOpen: signal(false), open: vi.fn(), close: vi.fn() };
}

const noopDismissFactory: CngxMenuDismissHandlerFactory = () => ({ attach: () => () => {} });

function key(k: string): KeyboardEvent {
  return {
    key: k,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as KeyboardEvent;
}

describe('context-menu trigger core - submenu keyboard routing', () => {
  let root: MockMenu;
  let visible: ReturnType<typeof signal<boolean>>;
  let core: CngxContextMenuTriggerCore;
  let popoverEl: HTMLElement;

  beforeEach(() => {
    root = mockMenu();
    visible = signal(true);
    popoverEl = document.createElement('div');
    document.body.appendChild(popoverEl);
    const popover: CngxContextMenuTriggerPopoverRef = {
      isVisible: () => visible(),
      hide: () => visible.set(false),
      elementRef: { nativeElement: popoverEl },
      show: () => visible.set(true),
      setAnchorElement: vi.fn(),
      id: () => 'test',
      claimPositionTryFallbacks: vi.fn(),
      releasePositionTryFallbacks: vi.fn(),
    };
    core = createContextMenuTriggerCore({
      menu: () => root.host,
      popover: () => popover,
      hostElement: document.createElement('div'),
      document,
      menuConfig: DEFAULT_MENU_CONFIG,
      dismissFactory: noopDismissFactory,
      announcer: { announce: vi.fn() },
      nav: createW3CMenuStrategy(),
      direction: signal<'ltr' | 'rtl'>('ltr'),
      focusStackFactory: createMenuFocusStack,
    });
  });

  // Destroy detaches the core's `document` keydown listener; a leaked one
  // with an open submenu swallows Escape in every later spec file.
  afterEach(() => {
    core.destroy();
    popoverEl.remove();
  });

  it('ArrowRight opens the active item submenu and transfers focus into it', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    const event = key('ArrowRight');
    core.handleKeydown(event);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(inner.highlightFirst).toHaveBeenCalledOnce();
  });

  it('Ctrl/Cmd/Alt+ArrowRight neither opens the submenu nor swallows the event', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
      const event = { ...key('ArrowRight'), [modifier]: true } as unknown as KeyboardEvent;
      core.handleKeydown(event);
      expect(submenu.open).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
  });

  it('routeActivation opens the submenu of an active parent', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');
    root.activationKey.set('Enter');

    core.routeActivation(root.host);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(inner.highlightFirst).toHaveBeenCalledOnce();
    expect(visible()).toBe(true);
  });

  it('routeActivation does not double-push an already-open submenu', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    core.routeActivation(root.host);
    core.routeActivation(root.host);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(inner.highlightFirst).toHaveBeenCalledOnce();
  });

  it('routeActivation on a leaf closes the menu', () => {
    root.activeId.set('leaf-item');

    core.routeActivation(root.host);

    expect(visible()).toBe(false);
  });

  it('routeActivation keeps a checkable item open on click and Space and closes it on Enter', () => {
    const el = document.createElement('li');
    el.id = 'check-item';
    el.setAttribute('role', 'menuitemcheckbox');
    document.body.appendChild(el);
    try {
      root.activeId.set('check-item');
      for (const k of [null, ' ']) {
        root.activationKey.set(k);
        core.routeActivation(root.host);
        expect(visible()).toBe(true);
      }
      root.activationKey.set('Enter');
      core.routeActivation(root.host);
      expect(visible()).toBe(false);
    } finally {
      el.remove();
    }
  });

  it('noteActiveSubmenuOpened stack-tracks the active submenu without opening it, so ArrowLeft pops it', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    core.noteActiveSubmenuOpened();
    expect(submenu.open).not.toHaveBeenCalled();
    expect(inner.highlightFirst).toHaveBeenCalledOnce();

    core.handleKeydown(key('ArrowLeft'));
    expect(submenu.close).toHaveBeenCalledOnce();
  });

  it('noteActiveSubmenuOpened is a no-op on a leaf item', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('leaf-item');

    core.noteActiveSubmenuOpened();

    expect(submenu.open).not.toHaveBeenCalled();
    expect(inner.highlightFirst).not.toHaveBeenCalled();
  });

  it('leaves navigation keys from a focused submenu to its own active descendant', () => {
    const inner = mockMenu();
    const innerEl = document.createElement('ul');
    document.body.appendChild(innerEl);
    inner.host = { ...inner.host, contains: (node) => node !== null && innerEl.contains(node) };
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');
    try {
      core.syncOpenState(true);
      core.handleKeydown(key('ArrowRight'));

      const innerListener = vi.fn();
      innerEl.addEventListener('keydown', innerListener);
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      innerEl.dispatchEvent(event);

      expect(innerListener).toHaveBeenCalledOnce();
      expect(inner.highlightNext).not.toHaveBeenCalled();
      expect(root.highlightNext).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    } finally {
      innerEl.remove();
    }
  });

  it('leaves navigation keys from the focused root menu to its own active descendant', () => {
    core.syncOpenState(true);
    const rootListener = vi.fn();
    popoverEl.addEventListener('keydown', rootListener);
    popoverEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));

    expect(rootListener).toHaveBeenCalledOnce();
    expect(root.highlightNext).not.toHaveBeenCalled();
  });

  it('lets ArrowRight / ArrowLeft reach a listener on the root menu while no submenu is open', () => {
    core.syncOpenState(true);
    const rootListener = vi.fn();
    popoverEl.addEventListener('keydown', rootListener);
    popoverEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    popoverEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

    expect(rootListener).toHaveBeenCalledTimes(2);
  });

  it('stops ArrowRight / ArrowLeft on a horizontal root menu, whose own navigation would act on them', () => {
    root.orientation.set('horizontal');
    core.syncOpenState(true);
    const rootListener = vi.fn();
    popoverEl.addEventListener('keydown', rootListener);
    popoverEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    popoverEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

    expect(rootListener).not.toHaveBeenCalled();
  });

  it('ignores a forwarded keydown that originated inside the menu', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');
    const item = document.createElement('li');
    popoverEl.appendChild(item);
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
    item.dispatchEvent(event);

    core.handleKeydown(event);

    expect(submenu.open).not.toHaveBeenCalled();
  });

  it('cancels the queued focus move when the trigger is destroyed first', async () => {
    core.syncOpenState(true);
    core.destroy();
    await Promise.resolve();

    expect(root.host.focus).not.toHaveBeenCalled();
  });

  it('moves focus into the root menu a microtask after open', async () => {
    core.syncOpenState(true);
    await Promise.resolve();

    expect(root.host.focus).toHaveBeenCalledOnce();
  });

  it('ArrowLeft pops the current submenu level', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    core.handleKeydown(key('ArrowRight'));
    core.handleKeydown(key('ArrowLeft'));

    expect(submenu.close).toHaveBeenCalledOnce();
  });

  it('Escape closes the stack innermost-first', () => {
    const inner1 = mockMenu();
    const inner2 = mockMenu();
    const sub1 = mockSubmenu('sub-1', inner1.host);
    const sub2 = mockSubmenu('sub-2', inner2.host);
    root.submenus.set([sub1]);
    root.activeId.set('sub-1');
    inner1.submenus.set([sub2]);
    inner1.activeId.set('sub-2');

    core.handleKeydown(key('ArrowRight'));
    core.handleKeydown(key('ArrowRight'));

    const order: string[] = [];
    (sub2.close as ReturnType<typeof vi.fn>).mockImplementation(() => order.push('sub-2'));
    (sub1.close as ReturnType<typeof vi.fn>).mockImplementation(() => order.push('sub-1'));

    const first = key('Escape');
    core.handleKeydown(first);
    expect(first.stopPropagation).toHaveBeenCalledOnce();

    core.handleKeydown(key('Escape'));

    expect(order).toEqual(['sub-2', 'sub-1']);
  });

  it('root-level Escape is left to the popover global listener (no stack pop)', () => {
    const event = key('Escape');
    core.handleKeydown(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it('routes nothing while the popover is closed', () => {
    visible.set(false);
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    core.handleKeydown(key('ArrowRight'));

    expect(submenu.open).not.toHaveBeenCalled();
  });

  it('resets the submenu stack on a non-Escape dismissal so a reopen starts from the root', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.activeId.set('sub-1');

    // Open the submenu by keyboard, then dismiss the root the way outside-click
    // / blur / scroll do - via the isOpen effect calling syncOpenState(false),
    // not through Escape (which pops the stack itself).
    core.handleKeydown(key('ArrowRight'));
    expect(submenu.open).toHaveBeenCalledOnce();
    core.syncOpenState(false);
    expect(submenu.close).toHaveBeenCalledOnce();

    // Reopen: the stack is empty again, so ArrowRight opens the root's submenu
    // a second time. Without the reset, effectiveMenu() would still be the
    // (now-closed) inner submenu and ArrowRight would be a no-op.
    visible.set(true);
    core.handleKeydown(key('ArrowRight'));
    expect(submenu.open).toHaveBeenCalledTimes(2);
  });
});
