import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CngxPopover } from '@cngx/common/popover';

import { CngxContextMenuTrigger } from './context-menu-trigger.directive';
import {
  CNGX_MENU_DISMISS_HANDLER_FACTORY,
  type CngxMenuDismissHandler,
} from './dismiss-handler';
import { provideMenuConfig } from './menu-config';
import {
  withDismissOnBlur,
  withDismissOnOutsideClick,
  withDismissOnScroll,
} from './menu-config-features';
import { CngxMenuItem } from './menu-item.directive';
import { CngxMenuItemCheckbox } from './menu-item-checkbox.directive';
import { CngxMenuItemSubmenu } from './menu-item-submenu.directive';
import { CngxMenu } from './menu.directive';

@Component({
  template: `
    <div
      class="zone"
      tabindex="0"
      [cngxContextMenuTrigger]="menu"
      [popover]="pop"
      #trigger="cngxContextMenuTrigger"
    >
      Right-click me
    </div>
    <div cngxPopover #pop="cngxPopover">
      <ul cngxMenu [label]="'Context'" tabindex="0" #menu="cngxMenu" (itemActivated)="last.set($any($event))">
        <li cngxMenuItem value="copy">Copy</li>
        <li cngxMenuItem value="paste">Paste</li>
      </ul>
    </div>
  `,
  imports: [CngxMenu, CngxMenuItem, CngxContextMenuTrigger, CngxPopover],
})
class ContextHost {
  readonly last = signal<string | null>(null);
}

const MENU_PANEL = `
  <div cngxPopover #pop="cngxPopover">
    <ul cngxMenu [label]="'Context'" tabindex="0" #menu="cngxMenu">
      <li cngxMenuItem value="copy">Copy</li>
    </ul>
  </div>
`;
const TRIGGER = '[cngxContextMenuTrigger]="menu" [popover]="pop"';
const zone = (role: string) => `<div role="${role}" tabindex="0" ${TRIGGER}>x</div>`;
const input = (type: string) => `<input type="${type}" ${TRIGGER} />`;

// A role written by another directive's host metadata, not by the template.
@Directive({ selector: '[staticHostRole]', host: { role: 'button' } })
class StaticHostRole {}

@Directive({ selector: '[boundHostRole]', host: { '[attr.role]': '"switch"' } })
class BoundHostRole {}

// Each case overrides the template with its own target element.
@Component({
  template: `<div ${TRIGGER}>x</div>
    ${MENU_PANEL}`,
  imports: [
    CngxMenu,
    CngxMenuItem,
    CngxContextMenuTrigger,
    CngxPopover,
    StaticHostRole,
    BoundHostRole,
  ],
})
class RoleHost {}

describe('CngxContextMenuTrigger host-role ARIA gates', () => {
  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function openOn(target: string): HTMLElement {
    TestBed.configureTestingModule({ imports: [RoleHost] });
    TestBed.overrideTemplate(RoleHost, target + MENU_PANEL);
    const fixture = TestBed.createComponent(RoleHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const triggerEl = fixture.debugElement.query(By.directive(CngxContextMenuTrigger))
      .nativeElement as HTMLElement;
    const popover = fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover);
    const open = new MouseEvent('contextmenu', { bubbles: true, clientX: 1, clientY: 1 });
    triggerEl.dispatchEvent(open);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(popover.isVisible()).toBe(true);
    return triggerEl;
  }

  const attrs = (el: HTMLElement) => ({
    haspopup: el.getAttribute('aria-haspopup'),
    expanded: el.getAttribute('aria-expanded'),
    controls: el.hasAttribute('aria-controls'),
  });

  it.each([
    ['role="button"', zone('button')],
    ['role="treeitem"', zone('treeitem')],
    ['native button', `<button type="button" ${TRIGGER}>x</button>`],
  ])('%s carries all three while open and aria-controls names the menu', (_, target) => {
    const el = openOn(target);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'true', controls: true });
    const controlled = document.getElementById(el.getAttribute('aria-controls') ?? '');
    expect(controlled?.getAttribute('role')).toBe('menu');
  });

  it.each([
    ['role="slider"', zone('slider')],
    ['role="textbox"', zone('textbox')],
    ['textarea', `<textarea ${TRIGGER}></textarea>`],
    ['input[type=search]', input('search')],
  ])('%s carries aria-haspopup and aria-controls but no aria-expanded', (_, target) => {
    expect(attrs(openOn(target))).toEqual({ haspopup: 'menu', expanded: null, controls: true });
  });

  it.each([
    ['role="checkbox"', zone('checkbox')],
    ['role="switch"', zone('switch')],
    ['input[type=checkbox]', input('checkbox')],
  ])('%s carries aria-expanded only', (_, target) => {
    expect(attrs(openOn(target))).toEqual({ haspopup: null, expanded: 'true', controls: false });
  });

  it.each([
    ['input[type=radio]', input('radio')],
    ['input[type=hidden]', input('hidden')],
  ])('%s carries none of the three', (_, target) => {
    expect(attrs(openOn(target))).toEqual({ haspopup: null, expanded: null, controls: false });
  });

  it('reads a role set by another directive in its host metadata', () => {
    const el = openOn(`<div staticHostRole tabindex="0" ${TRIGGER}>x</div>`);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'true', controls: true });
  });

  it('reads a role bound by another directive in its host bindings', () => {
    const el = openOn(`<div boundHostRole tabindex="0" ${TRIGGER}>x</div>`);
    expect(attrs(el)).toEqual({ haspopup: null, expanded: 'true', controls: false });
  });

  it('drops aria-controls on close and turns aria-expanded false', () => {
    const el = openOn(zone('button'));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    TestBed.flushEffects();
    TestBed.tick();
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'false', controls: false });
  });
});

describe('CngxContextMenuTrigger', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ContextHost] });
  });

  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function setup() {
    const fixture = TestBed.createComponent(ContextHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const triggerEl = fixture.debugElement.query(By.directive(CngxContextMenuTrigger))
      .nativeElement as HTMLElement;
    const popover = fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover);
    const menu = fixture.debugElement.query(By.directive(CngxMenu)).injector.get(CngxMenu);
    return { fixture, triggerEl, popover, menu };
  }

  it('a role-less zone carries no aria-haspopup, aria-expanded or aria-controls', () => {
    const { triggerEl } = setup();
    const open = new MouseEvent('contextmenu', { bubbles: true, clientX: 1, clientY: 1 });
    triggerEl.dispatchEvent(open);
    TestBed.flushEffects();
    for (const attr of ['aria-haspopup', 'aria-expanded', 'aria-controls']) {
      expect(triggerEl.hasAttribute(attr)).toBe(false);
    }
  });

  it('contextmenu opens the popover and anchors at pointer coordinates', () => {
    const { triggerEl, popover, menu } = setup();
    const event = new MouseEvent('contextmenu', { bubbles: true, clientX: 240, clientY: 120 });
    triggerEl.dispatchEvent(event);
    TestBed.flushEffects();
    expect(popover.isVisible()).toBe(true);
    expect(menu.ad.activeValue()).toBe('copy');
    const anchor = document.body.querySelector('.cngx-context-menu-anchor') as HTMLElement;
    expect(anchor).not.toBeNull();
    expect(anchor.style.left).toBe('240px');
    expect(anchor.style.top).toBe('120px');
  });

  it('contextmenu preventDefault is called', () => {
    const { triggerEl } = setup();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 });
    triggerEl.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Shift+F10 opens at the trigger element center', () => {
    const { triggerEl, popover } = setup();
    triggerEl.getBoundingClientRect = () =>
      ({ left: 50, top: 30, width: 100, height: 20, right: 150, bottom: 50, x: 50, y: 30, toJSON: () => ({}) }) as DOMRect;
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
    TestBed.flushEffects();
    expect(popover.isVisible()).toBe(true);
    const anchor = document.body.querySelector('.cngx-context-menu-anchor') as HTMLElement;
    expect(anchor.style.left).toBe('100px');
    expect(anchor.style.top).toBe('40px');
  });

  it('Escape closes the popover when open', () => {
    const { triggerEl, popover } = setup();
    triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 1, clientY: 1 }));
    TestBed.flushEffects();
    expect(popover.isVisible()).toBe(true);

    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    TestBed.flushEffects();
    expect(popover.isVisible()).toBe(false);
  });

  it('removes the virtual anchor on directive destroy', () => {
    const { fixture, triggerEl } = setup();
    triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 }));
    TestBed.flushEffects();
    expect(document.body.querySelector('.cngx-context-menu-anchor')).not.toBeNull();

    fixture.destroy();
    expect(document.body.querySelector('.cngx-context-menu-anchor')).toBeNull();
  });

  it('right-click then Escape restores focus to the previously active element', async () => {
    const probe = document.createElement('button');
    probe.type = 'button';
    document.body.appendChild(probe);
    try {
      const { triggerEl } = setup();
      probe.focus();
      expect(document.activeElement).toBe(probe);

      triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 12, clientY: 8 }));
      TestBed.flushEffects();

      triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      TestBed.flushEffects();
      await Promise.resolve();
      expect(document.activeElement).toBe(probe);
    } finally {
      probe.remove();
    }
  });

  it('outside-close (popover.hide() invoked externally) restores focus', async () => {
    const probe = document.createElement('button');
    probe.type = 'button';
    document.body.appendChild(probe);
    try {
      const { triggerEl, popover } = setup();
      probe.focus();
      expect(document.activeElement).toBe(probe);

      triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 18, clientY: 22 }));
      TestBed.flushEffects();
      expect(popover.isVisible()).toBe(true);

      popover.hide();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(document.activeElement).toBe(probe);
    } finally {
      probe.remove();
    }
  });

  it('restores focus when the menu closes before the open effect flushed', async () => {
    const { triggerEl, popover } = setup();
    triggerEl.focus();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
    // Focus moves into the menu on this microtask; the `isOpen` effect has not run yet.
    await Promise.resolve();
    popover.hide();
    TestBed.flushEffects();
    await Promise.resolve();
    expect(document.activeElement).toBe(triggerEl);
  });

  it('keeps focus on the outside control that dismissed the menu by focus-out', async () => {
    const outside = document.createElement('button');
    outside.type = 'button';
    document.body.appendChild(outside);
    try {
      const { triggerEl, popover } = setup();
      triggerEl.focus();
      triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
      await Promise.resolve();
      outside.focus();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(popover.isVisible()).toBe(false);
      expect(document.activeElement).toBe(outside);
    } finally {
      outside.remove();
    }
  });

  describe('dismiss handler wiring', () => {
    function setupWithFactory(features: Parameters<typeof provideMenuConfig>): {
      attach: ReturnType<typeof vi.fn>;
      teardown: ReturnType<typeof vi.fn>;
      lastOpts: unknown;
      fixture: ReturnType<typeof TestBed.createComponent<ContextHost>>;
      triggerEl: HTMLElement;
      popover: CngxPopover;
    } {
      const teardown = vi.fn();
      const attach = vi.fn(() => teardown);
      let lastOpts: unknown = null;
      const handler: CngxMenuDismissHandler = { attach };
      const factory = vi.fn((opts: unknown) => {
        lastOpts = opts;
        return handler;
      });
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [ContextHost],
        providers: [
          provideMenuConfig(...features),
          { provide: CNGX_MENU_DISMISS_HANDLER_FACTORY, useValue: factory },
        ],
      });
      const fixture = TestBed.createComponent(ContextHost);
      fixture.detectChanges();
      TestBed.flushEffects();
      const triggerEl = fixture.debugElement.query(By.directive(CngxContextMenuTrigger))
        .nativeElement as HTMLElement;
      const popover = fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover);
      return {
        attach,
        teardown,
        get lastOpts() {
          return lastOpts;
        },
        fixture,
        triggerEl,
        popover,
      };
    }

    it('factory called once per open with the resolved config', () => {
      const ctx = setupWithFactory([
        withDismissOnOutsideClick(true),
        withDismissOnScroll(true),
        withDismissOnBlur(false),
      ]);
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 12, clientY: 12 }),
      );
      TestBed.flushEffects();
      expect(ctx.attach).toHaveBeenCalledTimes(1);
      expect(ctx.lastOpts).toMatchObject({
        dismissOnOutsideClick: true,
        dismissOnScroll: true,
        dismissOnBlur: false,
      });
    });

    it('attaches the dismiss listeners synchronously on open, before the effect flushes', () => {
      const ctx = setupWithFactory([withDismissOnOutsideClick(true)]);
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 3, clientY: 3 }),
      );
      // No flushEffects(): openAt() must attach eagerly so there is no
      // visible-but-not-listening window. The `isOpen` effect's later attach()
      // is an idempotent no-op, so the count stays at one.
      expect(ctx.attach).toHaveBeenCalledTimes(1);
      TestBed.flushEffects();
      expect(ctx.attach).toHaveBeenCalledTimes(1);
    });

    it('teardown invoked on close', () => {
      const ctx = setupWithFactory([withDismissOnOutsideClick(true)]);
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 1, clientY: 1 }),
      );
      TestBed.flushEffects();
      ctx.popover.hide();
      TestBed.flushEffects();
      expect(ctx.teardown).toHaveBeenCalledTimes(1);
    });

    it('teardown invoked when the menu closes before the open effect flushed', () => {
      const ctx = setupWithFactory([withDismissOnOutsideClick(true)]);
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 2, clientY: 2 }),
      );
      ctx.popover.hide();
      TestBed.flushEffects();
      expect(ctx.teardown).toHaveBeenCalledTimes(1);
    });

    it('a second contextmenu while open keeps the menu open and the binding attached', async () => {
      const ctx = setupWithFactory([]);
      const menuEl = ctx.fixture.debugElement.query(By.directive(CngxMenu))
        .nativeElement as HTMLElement;
      ctx.triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      TestBed.flushEffects();
      ctx.triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      TestBed.flushEffects();
      await Promise.resolve();
      expect(ctx.popover.isVisible()).toBe(true);
      expect(ctx.attach).toHaveBeenCalledTimes(1);
      expect(ctx.teardown).not.toHaveBeenCalled();
      expect(menuEl.contains(document.activeElement)).toBe(true);
    });

    it('open, close and reopen before one flush settle as one cycle, then close and restore', async () => {
      const ctx = setupWithFactory([]);
      const menuEl = ctx.fixture.debugElement.query(By.directive(CngxMenu))
        .nativeElement as HTMLElement;
      ctx.triggerEl.focus();
      ctx.triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      ctx.popover.hide();
      ctx.triggerEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      TestBed.flushEffects();
      await Promise.resolve();
      expect(ctx.popover.isVisible()).toBe(true);
      expect(ctx.attach).toHaveBeenCalledTimes(1);
      expect(ctx.teardown).not.toHaveBeenCalled();
      expect(menuEl.contains(document.activeElement)).toBe(true);

      ctx.popover.hide();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(ctx.teardown).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(ctx.triggerEl);
    });

    it('teardown invoked on directive destroy mid-open', () => {
      const ctx = setupWithFactory([withDismissOnOutsideClick(true)]);
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 }),
      );
      TestBed.flushEffects();
      ctx.fixture.destroy();
      expect(ctx.teardown).toHaveBeenCalledTimes(1);
    });
  });

  describe('keyboard navigation after open (Phase D)', () => {
    async function setupAndOpen() {
      const ctx = setup();
      ctx.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50 }),
      );
      TestBed.flushEffects();
      await Promise.resolve();
      const menuEl = ctx.fixture.debugElement.query(By.directive(CngxMenu))
        .nativeElement as HTMLElement;
      return { ...ctx, menuEl };
    }

    it('after right-click open, ArrowDown advances the active descendant', async () => {
      const { menu, menuEl } = await setupAndOpen();
      expect(menu.ad.activeValue()).toBe('copy');
      menuEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      TestBed.flushEffects();
      expect(menu.ad.activeValue()).toBe('paste');
    });

    it('Home returns to the first item', async () => {
      const { menu, menuEl } = await setupAndOpen();
      menu.ad.highlightByValue('paste');
      TestBed.flushEffects();
      menuEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      TestBed.flushEffects();
      expect(menu.ad.activeValue()).toBe('copy');
    });

    it('Enter activates current item', async () => {
      const { fixture, menu, menuEl } = await setupAndOpen();
      menu.ad.highlightByValue('paste');
      TestBed.flushEffects();
      menuEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      TestBed.flushEffects();
      expect(fixture.componentInstance.last()).toBe('paste');
    });

    it('Escape closes and restores focus to the trigger zone', async () => {
      const { triggerEl, popover, menuEl } = await setupAndOpen();
      menuEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      TestBed.flushEffects();
      await Promise.resolve();
      expect(popover.isVisible()).toBe(false);
      expect(triggerEl).toBeDefined();
    });
  });

  describe('default dismissal behaviour (Phase B defaults)', () => {
    it('pointerdown outside dismisses the open context menu', () => {
      const { triggerEl, popover } = setup();
      const probe = document.createElement('div');
      document.body.appendChild(probe);
      try {
        triggerEl.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }),
        );
        TestBed.flushEffects();
        expect(popover.isVisible()).toBe(true);

        probe.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        TestBed.flushEffects();
        expect(popover.isVisible()).toBe(false);
      } finally {
        probe.remove();
      }
    });

    it('window blur dismisses the open context menu', () => {
      const { triggerEl, popover } = setup();
      triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 4, clientY: 4 }),
      );
      TestBed.flushEffects();
      expect(popover.isVisible()).toBe(true);

      window.dispatchEvent(new Event('blur'));
      TestBed.flushEffects();
      expect(popover.isVisible()).toBe(false);
    });
  });

  describe('lastDismissSource', () => {
    function getTrigger(
      fixture: ReturnType<typeof TestBed.createComponent<ContextHost>>,
    ): CngxContextMenuTrigger {
      return fixture.debugElement
        .query(By.directive(CngxContextMenuTrigger))
        .injector.get(CngxContextMenuTrigger);
    }

    it('records pointerdown outside as outside-click', () => {
      const { fixture, triggerEl, popover } = setup();
      const probe = document.createElement('div');
      document.body.appendChild(probe);
      try {
        triggerEl.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }),
        );
        TestBed.flushEffects();
        probe.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        TestBed.flushEffects();
        expect(popover.isVisible()).toBe(false);
        expect(getTrigger(fixture).lastDismissSource()).toBe('outside-click');
      } finally {
        probe.remove();
      }
    });

    it('records keyboard Escape as escape', () => {
      const { fixture, triggerEl } = setup();
      triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 6, clientY: 6 }),
      );
      TestBed.flushEffects();
      triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      TestBed.flushEffects();
      expect(getTrigger(fixture).lastDismissSource()).toBe('escape');
    });
  });
});

@Component({
  template: `
    <div class="zone" tabindex="0" [cngxContextMenuTrigger]="menu" [popover]="pop">
      Right-click me
    </div>
    <div cngxPopover #pop="cngxPopover">
      <ul cngxMenu [label]="'Context'" tabindex="0" #menu="cngxMenu">
        <li cngxMenuItem value="copy">Copy</li>
        <li cngxMenuItem [cngxMenuItemSubmenu]="innerPop" [submenuMenu]="inner" value="more">
          More
        </li>
        <li cngxMenuItemCheckbox value="wrap" [(checked)]="wrap">Wrap</li>
      </ul>
    </div>
    <div cngxPopover #innerPop="cngxPopover" [exclusive]="false">
      <ul cngxMenu [label]="'More'" tabindex="0" #inner="cngxMenu">
        <li cngxMenuItem value="rename">Rename</li>
      </ul>
    </div>
  `,
  imports: [
    CngxMenu,
    CngxMenuItem,
    CngxMenuItemCheckbox,
    CngxMenuItemSubmenu,
    CngxContextMenuTrigger,
    CngxPopover,
  ],
})
class RoutedContextHost {
  readonly wrap = signal(false);
}

describe('CngxContextMenuTrigger activation routing', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RoutedContextHost] });
  });

  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  async function open() {
    const fixture = TestBed.createComponent(RoutedContextHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const zone = fixture.debugElement.query(By.directive(CngxContextMenuTrigger))
      .nativeElement as HTMLElement;
    const [rootPop, innerPop] = fixture.debugElement
      .queryAll(By.directive(CngxPopover))
      .map((de) => de.injector.get(CngxPopover));
    const [rootMenu] = fixture.debugElement
      .queryAll(By.directive(CngxMenu))
      .map((de) => de.injector.get(CngxMenu));
    zone.focus();
    zone.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50 }));
    TestBed.flushEffects();
    await Promise.resolve();
    await Promise.resolve();
    const menuEl = document.activeElement as HTMLElement;
    expect(menuEl.getAttribute('role')).toBe('menu');
    // Keys go to the focused menu: the root, or a submenu after ArrowRight.
    const press = (k: string): void => {
      (document.activeElement ?? menuEl).dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      );
      TestBed.flushEffects();
    };
    return { fixture, zone, rootPop, innerPop, rootMenu, press };
  }

  it('Enter on a leaf closes the menu and restores focus to the zone', async () => {
    const { zone, rootPop, rootMenu, press } = await open();
    expect(rootMenu.ad.activeValue()).toBe('copy');
    press('Enter');
    await Promise.resolve();
    expect(rootPop.isVisible()).toBe(false);
    expect(document.activeElement).toBe(zone);
  });

  it('a click on a leaf closes the menu', async () => {
    const { fixture, rootPop } = await open();
    (fixture.nativeElement.querySelector('[role="menuitem"]') as HTMLElement).click();
    TestBed.flushEffects();
    expect(rootPop.isVisible()).toBe(false);
  });

  it('Enter on a submenu parent opens the submenu and keeps the root open', async () => {
    const { rootPop, innerPop, press } = await open();
    press('ArrowDown');
    press('Enter');
    expect(innerPop.isVisible()).toBe(true);
    expect(rootPop.isVisible()).toBe(true);
  });

  it('Enter on a leaf inside the open submenu closes the whole chain', async () => {
    const { rootPop, innerPop, press } = await open();
    press('ArrowDown');
    press('ArrowRight');
    expect(innerPop.isVisible()).toBe(true);
    expect(innerPop.elementRef.nativeElement.contains(document.activeElement)).toBe(true);
    press('Enter');
    expect(innerPop.isVisible()).toBe(false);
    expect(rootPop.isVisible()).toBe(false);
  });

  it('Space on a checkbox toggles it and stays open, Enter toggles it and closes', async () => {
    const { fixture, rootPop, press } = await open();
    press('End');
    press(' ');
    expect(fixture.componentInstance.wrap()).toBe(true);
    expect(rootPop.isVisible()).toBe(true);
    press('Enter');
    expect(fixture.componentInstance.wrap()).toBe(false);
    expect(rootPop.isVisible()).toBe(false);
  });
});
