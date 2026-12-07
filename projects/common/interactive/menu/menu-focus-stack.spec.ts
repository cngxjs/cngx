import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CngxActiveDescendant } from '@cngx/common/a11y';

import {
  CNGX_MENU_FOCUS_STACK_FACTORY,
  connectSubmenuHoverToFocusStack,
  createMenuFocusStack,
  isUnclaimedFocus,
  type CngxMenuFocusStackPopoverRef,
} from './menu-focus-stack';
import type { CngxMenuHost } from './menu-host.token';
import { createW3CMenuStrategy } from './menu-nav-strategy';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';

interface MockAd {
  activeId: ReturnType<typeof signal<string | null>>;
  activeItem: ReturnType<typeof signal<unknown>>;
  highlightFirst: ReturnType<typeof vi.fn>;
  activateCurrent: ReturnType<typeof vi.fn>;
}

function mockMenu(): {
  host: CngxMenuHost;
  ad: MockAd;
  submenus: ReturnType<typeof signal<readonly CngxMenuSubmenuLike[]>>;
} {
  const ad: MockAd = {
    activeId: signal<string | null>(null),
    activeItem: signal<unknown>(null),
    highlightFirst: vi.fn(),
    activateCurrent: vi.fn(),
  };
  const submenus = signal<readonly CngxMenuSubmenuLike[]>([]);
  const host: CngxMenuHost = {
    ad: ad as unknown as CngxActiveDescendant,
    submenuItems: submenus,
    focus: vi.fn(),
    id: signal('cngx-menu-mock'),
    contains: () => false,
    registerSubmenuItem: () => () => {},
  };
  return { host, ad, submenus };
}

function mockSubmenu(id: string, inner: CngxMenuHost): CngxMenuSubmenuLike {
  return {
    id,
    inner,
    isOpen: signal(false),
    open: vi.fn(),
    close: vi.fn(),
  };
}

function keyEvent(key = ''): KeyboardEvent {
  return {
    key,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as KeyboardEvent;
}

describe('createMenuFocusStack', () => {
  let root: ReturnType<typeof mockMenu>;
  let popover: CngxMenuFocusStackPopoverRef;

  beforeEach(() => {
    root = mockMenu();
    popover = { hide: vi.fn(() => {}) };
  });

  function build() {
    return createMenuFocusStack({
      rootMenu: () => root.host,
      popover: () => popover,
      nav: createW3CMenuStrategy(),
      document,
    });
  }

  it('effectiveMenu returns the root while the stack is empty', () => {
    const stack = build();
    expect(stack.effectiveMenu()).toBe(root.host);
    expect(stack.stack().length).toBe(0);
  });

  it('ArrowRight on a closed submenu parent opens it, pushes the stack, and highlights its first item', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeId.set('sub-1');

    const stack = build();
    const event = keyEvent();
    stack.handleArrowRight(root.host, event);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([inner.host]);
    expect(stack.effectiveMenu()).toBe(inner.host);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();
  });

  it('openSubmenuFor opens the submenu, pushes the stack, and highlights the inner first item', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);

    const stack = build();
    stack.openSubmenuFor(submenu);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([inner.host]);
    expect(stack.effectiveMenu()).toBe(inner.host);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();
  });

  it('openSubmenuFor is a no-op when the submenu is already on the stack', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);

    const stack = build();
    stack.openSubmenuFor(submenu);
    stack.openSubmenuFor(submenu);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([inner.host]);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();
  });

  it('openSubmenuFor chain-corrects: opening a sibling parent pops the other branch first', () => {
    const innerA = mockMenu();
    const innerB = mockMenu();
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const submenuB = mockSubmenu('sub-b', innerB.host);
    root.submenus.set([submenuA, submenuB]);

    const stack = build();
    stack.openSubmenuFor(submenuA);
    expect(stack.stack()).toEqual([innerA.host]);

    stack.openSubmenuFor(submenuB);

    expect(submenuA.close).toHaveBeenCalledOnce();
    expect(submenuB.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([innerB.host]);
    expect(stack.effectiveMenu()).toBe(innerB.host);
  });

  it('closeSubmenuFor pops the submenu and its open descendants innermost-first', () => {
    const innerA = mockMenu();
    const innerB = mockMenu();
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const submenuB = mockSubmenu('sub-b', innerB.host);
    root.submenus.set([submenuA]);
    innerA.submenus.set([submenuB]);

    const stack = build();
    stack.openSubmenuFor(submenuA);
    stack.openSubmenuFor(submenuB);
    expect(stack.stack()).toEqual([innerA.host, innerB.host]);

    stack.closeSubmenuFor(submenuA);

    expect(submenuB.close).toHaveBeenCalledOnce();
    expect(submenuA.close).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([]);
    expect(stack.effectiveMenu()).toBe(root.host);
  });

  it('closeSubmenuFor on a non-stack-tracked submenu only closes the popover', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);

    const stack = build();
    stack.closeSubmenuFor(submenu);

    expect(submenu.close).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([]);
  });

  it('noteSubmenuOpened pushes and highlights the inner first item without opening the submenu', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);

    const stack = build();
    stack.noteSubmenuOpened(submenu);

    expect(submenu.open).not.toHaveBeenCalled();
    expect(stack.stack()).toEqual([inner.host]);
    expect(stack.effectiveMenu()).toBe(inner.host);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();
  });

  it('noteSubmenuOpened is a no-op when the submenu is already on the stack', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeId.set('sub-1');

    const stack = build();
    stack.openSubmenuFor(submenu);
    stack.noteSubmenuOpened(submenu);

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([inner.host]);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();
  });

  it('activeSubmenu resolves the effective menu active item submenu, else undefined', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);

    const stack = build();
    expect(stack.activeSubmenu()).toBeUndefined();

    root.ad.activeId.set('sub-1');
    expect(stack.activeSubmenu()).toBe(submenu);

    root.ad.activeId.set('leaf');
    expect(stack.activeSubmenu()).toBeUndefined();
  });

  it('ignores an inert submenu brain whose inner menu never resolves (leaf item in the organism)', () => {
    const inert: CngxMenuSubmenuLike = {
      id: 'leaf',
      inner: null,
      isOpen: signal(false),
      open: vi.fn(),
      close: vi.fn(),
    };
    root.submenus.set([inert]);
    root.ad.activeId.set('leaf');

    const stack = build();
    stack.openSubmenuFor(inert);
    stack.noteSubmenuOpened(inert);
    const arrowRight = keyEvent('ArrowRight');
    stack.handleArrowRight(root.host, arrowRight);

    expect(stack.stack().length).toBe(0);
    expect(stack.activeSubmenu()).toBeUndefined();
    expect(arrowRight.preventDefault).not.toHaveBeenCalled();
    expect(inert.open).not.toHaveBeenCalled();
  });

  it('openSubmenuFor on an inert brain leaves an open sibling branch untouched (leaf hover sweep)', () => {
    const innerA = mockMenu();
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const inertLeaf: CngxMenuSubmenuLike = {
      id: 'leaf',
      inner: null,
      isOpen: signal(false),
      open: vi.fn(),
      close: vi.fn(),
    };
    root.submenus.set([submenuA, inertLeaf]);

    const stack = build();
    stack.openSubmenuFor(submenuA);
    expect(stack.stack()).toEqual([innerA.host]);

    stack.openSubmenuFor(inertLeaf);

    expect(submenuA.close).not.toHaveBeenCalled();
    expect(inertLeaf.open).not.toHaveBeenCalled();
    expect(stack.stack()).toEqual([innerA.host]);
  });

  it('openSubmenuFor bails when the submenu parent menu is not in the open chain', () => {
    const innerA = mockMenu();
    const innerB = mockMenu();
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const submenuB = mockSubmenu('sub-b', innerB.host);
    root.submenus.set([submenuA]);
    innerA.submenus.set([submenuB]);

    // A's branch is closed, so B's parent menu is unreachable: a stale open
    // request for B must not show an orphaned popover or fork the stack.
    const stack = build();
    stack.openSubmenuFor(submenuB);

    expect(submenuB.open).not.toHaveBeenCalled();
    expect(stack.stack()).toEqual([]);
  });

  it('closeSubmenuFor on an inert brain is a no-op', () => {
    const inertLeaf: CngxMenuSubmenuLike = {
      id: 'leaf',
      inner: null,
      isOpen: signal(false),
      open: vi.fn(),
      close: vi.fn(),
    };
    root.submenus.set([inertLeaf]);

    const stack = build();
    stack.closeSubmenuFor(inertLeaf);

    expect(inertLeaf.close).not.toHaveBeenCalled();
    expect(stack.stack()).toEqual([]);
  });

  it('ArrowLeft pops the innermost submenu level', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeId.set('sub-1');

    const stack = build();
    stack.handleArrowRight(root.host, keyEvent());
    expect(stack.stack().length).toBe(1);

    stack.handleArrowLeft(stack.effectiveMenu(), keyEvent());
    expect(submenu.close).toHaveBeenCalledOnce();
    expect(stack.stack().length).toBe(0);
  });

  it('Escape pops one level when a submenu is open, else hides the popover', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeId.set('sub-1');

    const stack = build();
    stack.handleArrowRight(root.host, keyEvent());

    const popEvent = keyEvent();
    stack.handleEscape(popEvent);
    expect(popEvent.stopPropagation).toHaveBeenCalledOnce();
    expect(submenu.close).toHaveBeenCalledOnce();
    expect(popover.hide).not.toHaveBeenCalled();

    stack.handleEscape(keyEvent());
    expect(popover.hide).toHaveBeenCalledOnce();
  });

  it('activation on a leaf activates the item with the key and leaves stack and popover to the routing', () => {
    root.ad.activeItem.set({});
    root.ad.activeId.set('leaf');
    const stack = build();
    const enter = keyEvent('Enter');
    stack.handleActivation(root.host, enter);

    expect(root.ad.activateCurrent).toHaveBeenCalledExactlyOnceWith('Enter');
    expect(enter.preventDefault).toHaveBeenCalledOnce();
    expect(popover.hide).not.toHaveBeenCalled();
  });

  it('activation on a submenu parent activates it with the key and opens nothing itself', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeItem.set({});
    root.ad.activeId.set('sub-1');
    const stack = build();
    stack.handleActivation(root.host, keyEvent(' '));

    expect(root.ad.activateCurrent).toHaveBeenCalledExactlyOnceWith(' ');
    expect(submenu.open).not.toHaveBeenCalled();
    expect(stack.stack().length).toBe(0);
    expect(popover.hide).not.toHaveBeenCalled();
  });

  it('activation with no active item is a no-op', () => {
    root.ad.activeItem.set(null);
    const stack = build();
    stack.handleActivation(root.host, keyEvent());

    expect(root.ad.activateCurrent).not.toHaveBeenCalled();
    expect(popover.hide).not.toHaveBeenCalled();
  });

  it('reset closes open submenus innermost-first and clears the stack without hiding the popover', () => {
    const inner = mockMenu();
    const submenu = mockSubmenu('sub-1', inner.host);
    root.submenus.set([submenu]);
    root.ad.activeId.set('sub-1');

    const stack = build();
    stack.handleArrowRight(root.host, keyEvent());
    expect(stack.stack().length).toBe(1);

    stack.reset();

    expect(submenu.close).toHaveBeenCalledOnce();
    expect(stack.stack().length).toBe(0);
    expect(stack.effectiveMenu()).toBe(root.host);
    // The close path hides the root popover itself; reset must not double-hide.
    expect(popover.hide).not.toHaveBeenCalled();
  });

  it('captureFocus snapshots the active element and restoreFocus returns focus after the microtask', async () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus();

    const stack = build();
    stack.captureFocus();

    const other = document.createElement('button');
    document.body.appendChild(other);
    other.focus();
    expect(document.activeElement).toBe(other);

    stack.restoreFocus();
    await Promise.resolve();
    expect(document.activeElement).toBe(button);

    button.remove();
    other.remove();
  });

  it('settleFocus discards the saved focus after a focus-out close', async () => {
    const button = document.createElement('button');
    const other = document.createElement('button');
    document.body.append(button, other);
    button.focus();
    const stack = build();
    stack.captureFocus();
    other.focus();

    stack.settleFocus('focus-out');
    await Promise.resolve();
    expect(document.activeElement).toBe(other);

    stack.restoreFocus();
    await Promise.resolve();
    expect(document.activeElement).toBe(other);
    button.remove();
    other.remove();
  });

  it.each(['escape', null] as const)(
    'settleFocus restores the saved focus after a %s close',
    async (source) => {
      const button = document.createElement('button');
      const other = document.createElement('button');
      document.body.append(button, other);
      button.focus();
      const stack = build();
      stack.captureFocus();
      other.focus();

      stack.settleFocus(source);
      await Promise.resolve();
      expect(document.activeElement).toBe(button);
      button.remove();
      other.remove();
    },
  );
});

describe('createMenuFocusStack - outside-click settle and capture fallback', () => {
  const els: HTMLElement[] = [];

  afterEach(() => {
    els.splice(0).forEach((el) => el.remove());
  });

  function el<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (tag === 'ul') {
      node.tabIndex = 0;
    }
    document.body.appendChild(node);
    els.push(node);
    return node;
  }

  function build(rootEl: HTMLElement, stacked: HTMLElement[] = []) {
    const root = mockMenu();
    const rootHost: CngxMenuHost = {
      ...root.host,
      contains: (node) => node !== null && rootEl.contains(node),
    };
    const inners = stacked.map((innerEl, i) => {
      const m = mockMenu();
      const host: CngxMenuHost = {
        ...m.host,
        focus: () => innerEl.focus(),
        contains: (node) => node !== null && innerEl.contains(node),
      };
      return mockSubmenu(`sub-${i}`, host);
    });
    root.submenus.set(inners.slice(0, 1));
    const stack = createMenuFocusStack({
      rootMenu: () => rootHost,
      popover: () => ({ hide: vi.fn() }),
      nav: createW3CMenuStrategy(),
      document,
    });
    return { stack, inners };
  }

  it('outside-click with another control focused leaves focus there', async () => {
    const trigger = el('button');
    const other = el('button');
    trigger.focus();
    const { stack } = build(el('ul'));
    stack.captureFocus();
    other.focus();
    stack.settleFocus('outside-click');
    await Promise.resolve();
    expect(document.activeElement).toBe(other);
  });

  it('outside-click with body focused restores', async () => {
    const trigger = el('button');
    trigger.focus();
    const { stack } = build(el('ul'));
    stack.captureFocus();
    trigger.blur();
    stack.settleFocus('outside-click');
    await Promise.resolve();
    expect(document.activeElement).toBe(trigger);
  });

  it('outside-click with focus still inside a stacked submenu restores', async () => {
    const trigger = el('button');
    const innerEl = el('ul');
    trigger.focus();
    const { stack, inners } = build(el('ul'), [innerEl]);
    stack.captureFocus();
    stack.openSubmenuFor(inners[0]);
    expect(document.activeElement).toBe(innerEl);
    stack.settleFocus('outside-click');
    stack.reset();
    await Promise.resolve();
    expect(document.activeElement).toBe(trigger);
  });

  it('captureFocus(fallback) with body active restores to the fallback', async () => {
    const trigger = el('button');
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    const { stack } = build(el('ul'));
    stack.captureFocus(trigger);
    stack.settleFocus('escape');
    await Promise.resolve();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('createMenuFocusStack - DOM focus per level', () => {
  const els: HTMLElement[] = [];

  function domMenu() {
    const el = document.createElement('ul');
    el.tabIndex = 0;
    document.body.appendChild(el);
    els.push(el);
    const m = mockMenu();
    const host: CngxMenuHost = {
      ...m.host,
      focus: vi.fn(() => el.focus()),
      contains: (node) => node !== null && el.contains(node),
    };
    return { ...m, host, el };
  }

  afterEach(() => {
    els.splice(0).forEach((el) => el.remove());
  });

  function build(root: ReturnType<typeof domMenu>) {
    return createMenuFocusStack({
      rootMenu: () => root.host,
      popover: () => ({ hide: vi.fn() }),
      nav: createW3CMenuStrategy(),
      document,
    });
  }

  // root -> L1 (via sub1) -> L2 (via sub2)
  function chain() {
    const root = domMenu();
    const l1 = domMenu();
    const l2 = domMenu();
    const sub1 = mockSubmenu('sub-1', l1.host);
    const sub2 = mockSubmenu('sub-2', l2.host);
    root.submenus.set([sub1]);
    l1.submenus.set([sub2]);
    root.el.focus();
    return { root, l1, l2, sub1, sub2, stack: build(root) };
  }

  it('openSubmenuFor focuses the inner menu after the stack holds it', () => {
    const { l1, sub1, stack } = chain();
    let seen: readonly CngxMenuHost[] = [];
    l1.el.addEventListener('focusin', () => (seen = stack.stack()));
    stack.openSubmenuFor(sub1);
    expect(seen).toEqual([l1.host]);
    expect(document.activeElement).toBe(l1.el);
  });

  it('openSubmenuFor(submenu, false) pushes without focus; a later openSubmenuFor focuses it', () => {
    const { root, l1, sub1, stack } = chain();
    stack.openSubmenuFor(sub1, false);
    expect(stack.stack()).toEqual([l1.host]);
    expect(document.activeElement).toBe(root.el);
    stack.openSubmenuFor(sub1);
    expect(stack.stack()).toEqual([l1.host]);
    expect(sub1.open).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(l1.el);
  });

  it('noteSubmenuOpened moves no focus', () => {
    const { root, l1, sub1, stack } = chain();
    stack.noteSubmenuOpened(sub1);
    expect(stack.stack()).toEqual([l1.host]);
    expect(document.activeElement).toBe(root.el);
  });

  it('closeSubmenuFor returns focus to the parent only from the level that held it', () => {
    const { root, sub1, stack } = chain();
    stack.openSubmenuFor(sub1);
    stack.closeSubmenuFor(sub1);
    expect(stack.stack()).toEqual([]);
    expect(document.activeElement).toBe(root.el);

    const outside = document.createElement('button');
    document.body.appendChild(outside);
    els.push(outside);
    stack.openSubmenuFor(sub1, false);
    outside.focus();
    stack.closeSubmenuFor(sub1);
    expect(document.activeElement).toBe(outside);
  });

  it('closeSubmenuFor with body focused moves no focus', () => {
    const { root, sub1, stack } = chain();
    stack.openSubmenuFor(sub1, false);
    root.el.blur();
    stack.closeSubmenuFor(sub1);
    expect(document.activeElement).toBe(document.body);
  });

  it('reset hands focus to the root when a stacked level holds it', () => {
    const { root, l1, sub1, stack } = chain();
    stack.openSubmenuFor(sub1);
    expect(document.activeElement).toBe(l1.el);
    stack.reset();
    expect(stack.stack()).toEqual([]);
    expect(document.activeElement).toBe(root.el);
  });

  it('reset moves no focus when no stacked level holds it', () => {
    const { root, sub1, stack } = chain();
    stack.openSubmenuFor(sub1, false);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    els.push(outside);
    outside.focus();
    vi.mocked(root.host.focus).mockClear();
    stack.reset();
    expect(stack.stack()).toEqual([]);
    expect(root.host.focus).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(outside);
  });

  it('[L1, L2] with focus in L1: handleArrowLeft(L1) and handleEscape(event, L1) close both and focus the root', () => {
    for (const close of ['arrow', 'escape'] as const) {
      const { root, l1, sub1, sub2, stack } = chain();
      stack.openSubmenuFor(sub1);
      stack.openSubmenuFor(sub2, false);
      expect(document.activeElement).toBe(l1.el);
      if (close === 'arrow') {
        stack.handleArrowLeft(l1.host, keyEvent('ArrowLeft'));
      } else {
        stack.handleEscape(keyEvent('Escape'), l1.host);
      }
      expect(stack.stack()).toEqual([]);
      expect(sub1.close).toHaveBeenCalledOnce();
      expect(sub2.close).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(root.el);
      els.splice(0).forEach((el) => el.remove());
    }
  });

  it('[L1, L2] hover-opened with focus on the root: one Escape or ArrowLeft closes both, focus stays', () => {
    for (const close of ['arrow', 'escape'] as const) {
      const { root, sub1, sub2, stack } = chain();
      stack.openSubmenuFor(sub1, false);
      stack.openSubmenuFor(sub2, false);
      expect(stack.stack()).toHaveLength(2);
      expect(document.activeElement).toBe(root.el);
      if (close === 'arrow') {
        stack.handleArrowLeft(root.host, keyEvent('ArrowLeft'));
      } else {
        stack.handleEscape(keyEvent('Escape'), root.host);
      }
      expect(stack.stack()).toEqual([]);
      expect(sub1.close).toHaveBeenCalledOnce();
      expect(sub2.close).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(root.el);
      els.splice(0).forEach((el) => el.remove());
    }
  });

  it('handleEscape without a menu pops the top level only and focuses its parent', () => {
    const { l1, l2, sub1, sub2, stack } = chain();
    stack.openSubmenuFor(sub1);
    stack.openSubmenuFor(sub2);
    expect(document.activeElement).toBe(l2.el);
    stack.handleEscape(keyEvent('Escape'));
    expect(stack.stack()).toEqual([l1.host]);
    expect(document.activeElement).toBe(l1.el);
  });

  it('handleEscape with body focused pops and focuses the new effective menu', () => {
    const { root, sub1, stack } = chain();
    stack.openSubmenuFor(sub1, false);
    root.el.blur();
    stack.handleEscape(keyEvent('Escape'));
    expect(stack.stack()).toEqual([]);
    expect(document.activeElement).toBe(root.el);
  });

  it('hover A, highlight parent B, ArrowRight: A closes, the stack is [B], focus in B', () => {
    const root = domMenu();
    const a = domMenu();
    const b = domMenu();
    const subA = mockSubmenu('a', a.host);
    const subB = mockSubmenu('b', b.host);
    root.submenus.set([subA, subB]);
    root.el.focus();
    const stack = build(root);
    stack.openSubmenuFor(subA, false);
    root.ad.activeId.set('b');
    stack.handleArrowRight(root.host, keyEvent('ArrowRight'));
    expect(subA.close).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([b.host]);
    expect(document.activeElement).toBe(b.el);
  });

  it('ArrowRight on a hover-opened parent enters it', () => {
    const { l1, sub1, stack, root } = chain();
    stack.openSubmenuFor(sub1, false);
    (sub1.isOpen as ReturnType<typeof signal<boolean>>).set(true);
    root.ad.activeId.set('sub-1');
    stack.handleArrowRight(root.host, keyEvent('ArrowRight'));
    expect(stack.stack()).toEqual([l1.host]);
    expect(document.activeElement).toBe(l1.el);
  });

  it('isUnclaimedFocus: null, body and html are unclaimed, a button is not', () => {
    const button = document.createElement('button');
    expect(isUnclaimedFocus(null, document)).toBe(true);
    expect(isUnclaimedFocus(document.body, document)).toBe(true);
    expect(isUnclaimedFocus(document.documentElement, document)).toBe(true);
    expect(isUnclaimedFocus(button, document)).toBe(false);
  });
});

describe('connectSubmenuHoverToFocusStack', () => {
  let root: ReturnType<typeof mockMenu>;
  let popover: CngxMenuFocusStackPopoverRef;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    root = mockMenu();
    popover = { hide: vi.fn(() => {}) };
  });

  function buildConnected(rootOpen?: () => boolean) {
    const stack = createMenuFocusStack({
      rootMenu: () => root.host,
      popover: () => popover,
      nav: createW3CMenuStrategy(),
      document,
    });
    TestBed.runInInjectionContext(() =>
      connectSubmenuHoverToFocusStack({ focusStack: stack, rootMenu: () => root.host, rootOpen }),
    );
    TestBed.tick();
    return stack;
  }

  it('routes settled hover-intent edges through openSubmenuFor / closeSubmenuFor', () => {
    const inner = mockMenu();
    const hoverIntent = signal(false);
    const submenu: CngxMenuSubmenuLike = { ...mockSubmenu('sub-1', inner.host), hoverIntent };
    root.submenus.set([submenu]);

    const stack = buildConnected();
    hoverIntent.set(true);
    TestBed.tick();

    expect(submenu.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([inner.host]);
    expect(inner.ad.highlightFirst).toHaveBeenCalledOnce();

    hoverIntent.set(false);
    TestBed.tick();

    expect(submenu.close).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([]);
  });

  it('routes intent of a submenu registered inside an open submenu level', () => {
    const innerA = mockMenu();
    const innerB = mockMenu();
    const hoverIntent = signal(false);
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const submenuB: CngxMenuSubmenuLike = { ...mockSubmenu('sub-b', innerB.host), hoverIntent };
    root.submenus.set([submenuA]);
    innerA.submenus.set([submenuB]);

    const stack = buildConnected();
    stack.openSubmenuFor(submenuA);
    TestBed.tick();
    hoverIntent.set(true);
    TestBed.tick();

    expect(submenuB.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([innerA.host, innerB.host]);
  });

  it('observes intent decay of a submenu whose menu left the chain (no stale suppression)', () => {
    const innerA = mockMenu();
    const innerB = mockMenu();
    const hoverIntent = signal(false);
    const submenuA = mockSubmenu('sub-a', innerA.host);
    const submenuB: CngxMenuSubmenuLike = { ...mockSubmenu('sub-b', innerB.host), hoverIntent };
    root.submenus.set([submenuA]);
    innerA.submenus.set([submenuB]);

    const stack = buildConnected();
    stack.openSubmenuFor(submenuA);
    TestBed.tick();
    hoverIntent.set(true);
    TestBed.tick();
    expect(stack.stack()).toEqual([innerA.host, innerB.host]);

    // Non-Escape dismissal clears the chain; the pointer decays afterwards,
    // while B's menu is no longer part of the open chain.
    stack.reset();
    hoverIntent.set(false);
    TestBed.tick();

    // Re-open the branch and hover B again: the false edge above must have
    // been observed, or this true edge would be swallowed as a non-change.
    stack.openSubmenuFor(submenuA);
    hoverIntent.set(true);
    TestBed.tick();

    expect(submenuB.open).toHaveBeenCalledTimes(2);
    expect(stack.stack()).toEqual([innerA.host, innerB.host]);
  });

  it('a stale true edge while the root menu is closed does not open, and reopening does not replay it', () => {
    const inner = mockMenu();
    const hoverIntent = signal(false);
    const submenu: CngxMenuSubmenuLike = { ...mockSubmenu('sub-1', inner.host), hoverIntent };
    root.submenus.set([submenu]);
    const rootOpen = signal(true);

    const stack = buildConnected(() => rootOpen());
    hoverIntent.set(true);
    TestBed.tick();
    expect(submenu.open).toHaveBeenCalledOnce();

    // Dismissal: chain cleared, root closed; the dwell decays late...
    stack.reset();
    rootOpen.set(false);
    hoverIntent.set(false);
    TestBed.tick();

    // ...and a stray re-hover settles true while the root is still closed.
    hoverIntent.set(true);
    TestBed.tick();
    expect(submenu.open).toHaveBeenCalledOnce();
    expect(stack.stack()).toEqual([]);

    // The suppressed edge is consumed: reopening the root does not replay it.
    rootOpen.set(true);
    root.submenus.set([submenu]);
    TestBed.tick();
    expect(submenu.open).toHaveBeenCalledOnce();
  });

  it('leaves a keyboard-opened submenu alone while its intent never settled true', () => {
    const inner = mockMenu();
    const hoverIntent = signal(false);
    const submenu: CngxMenuSubmenuLike = { ...mockSubmenu('sub-1', inner.host), hoverIntent };
    root.submenus.set([submenu]);

    const stack = buildConnected();
    stack.openSubmenuFor(submenu);
    TestBed.tick();

    expect(submenu.close).not.toHaveBeenCalled();
    expect(stack.stack()).toEqual([inner.host]);
  });
});

describe('CNGX_MENU_FOCUS_STACK_FACTORY', () => {
  it('default token provides createMenuFocusStack', () => {
    TestBed.configureTestingModule({});
    expect(TestBed.inject(CNGX_MENU_FOCUS_STACK_FACTORY)).toBe(createMenuFocusStack);
  });
});
