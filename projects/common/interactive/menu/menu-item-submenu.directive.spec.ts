import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CngxLiveAnnouncer } from '@cngx/common/a11y';
import { CngxPopover } from '@cngx/common/popover';

import { CNGX_MENU_ANNOUNCER_FACTORY, type CngxMenuAnnouncerLike } from './menu-announcer';
import { provideMenuConfigAt } from './menu-config';
import { withAriaLabels, withSubmenuOpenDelay } from './menu-config-features';
import { CngxMenuItem } from './menu-item.directive';
import {
  CngxMenuItemSubmenu,
  __resetSubmenuFallbackWarnings,
} from './menu-item-submenu.directive';
import { CngxMenuTrigger } from './menu-trigger.directive';
import { CngxMenu } from './menu.directive';
import { CNGX_SUBMENU_TRY_FALLBACKS } from './submenu-defaults';

@Component({
  template: `
    <button
      type="button"
      [cngxMenuTrigger]="outer"
      [popover]="outerPop"
      #trigger="cngxMenuTrigger"
    >
      Actions
    </button>
    <div cngxPopover #outerPop="cngxPopover">
      <ul cngxMenu [label]="'Outer'" tabindex="0" #outer="cngxMenu" (itemActivated)="outerActivated.set($any($event))">
        <li cngxMenuItem value="cut">Cut</li>
        <li
          cngxMenuItem
          [cngxMenuItemSubmenu]="innerPop"
          [submenuMenu]="inner"
          value="recent"
          #recent="cngxMenuItemSubmenu"
        >
          Open Recent
        </li>
        <li cngxMenuItem value="paste">Paste</li>
      </ul>
    </div>
    <div cngxPopover #innerPop="cngxPopover" [exclusive]="false">
      <ul cngxMenu [label]="'Recent'" tabindex="0" #inner="cngxMenu" (itemActivated)="innerActivated.set($any($event))">
        <li cngxMenuItem value="file1">file1.ts</li>
        <li cngxMenuItem value="file2">file2.ts</li>
      </ul>
    </div>
  `,
  imports: [CngxMenu, CngxMenuItem, CngxMenuItemSubmenu, CngxMenuTrigger, CngxPopover],
})
class SubmenuHost {
  readonly outerActivated = signal<string | null>(null);
  readonly innerActivated = signal<string | null>(null);
}

describe('CngxMenuItemSubmenu', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SubmenuHost] });
  });

  function setup() {
    const fixture = TestBed.createComponent(SubmenuHost);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    const triggerEl = fixture.debugElement.query(By.directive(CngxMenuTrigger))
      .nativeElement as HTMLElement;
    const outerMenu = fixture.debugElement.query(By.directive(CngxMenu)).injector.get(CngxMenu);
    const popovers = fixture.debugElement.queryAll(By.directive(CngxPopover));
    const outerPop = popovers[0].injector.get(CngxPopover);
    const innerPop = popovers[1].injector.get(CngxPopover);
    const submenuDe = fixture.debugElement.query(By.directive(CngxMenuItemSubmenu));
    const submenu = submenuDe.injector.get(CngxMenuItemSubmenu);
    const submenuEl = submenuDe.nativeElement as HTMLElement;
    const innerMenuDe = fixture.debugElement.queryAll(By.directive(CngxMenu))[1];
    const innerMenu = innerMenuDe.injector.get(CngxMenu);
    return { fixture, triggerEl, outerMenu, innerMenu, outerPop, innerPop, submenu, submenuEl };
  }

  it('a click on the submenu parent opens the submenu and keeps the root open', () => {
    const { triggerEl, submenuEl, outerPop, innerPop, fixture } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    submenuEl.click();
    TestBed.tick();
    fixture.detectChanges();
    expect(outerPop.isVisible()).toBe(true);
    expect(innerPop.isVisible()).toBe(true);
  });

  it('a click on a leaf inside the submenu activates it and closes the whole menu', () => {
    const { triggerEl, submenuEl, outerPop, innerPop, fixture } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    submenuEl.click();
    TestBed.tick();
    const leaf = fixture.nativeElement.querySelector('[value="file2"]') as HTMLElement;
    leaf.click();
    TestBed.tick();
    fixture.detectChanges();
    expect(fixture.componentInstance.innerActivated()).toBe('file2');
    expect(innerPop.isVisible()).toBe(false);
    expect(outerPop.isVisible()).toBe(false);
  });

  it('aria-haspopup=menu on the submenu host', () => {
    const { submenuEl } = setup();
    expect(submenuEl.getAttribute('aria-haspopup')).toBe('menu');
  });

  it('aria-expanded reflects the inner popover state', () => {
    const { submenuEl, innerPop, fixture } = setup();
    expect(submenuEl.getAttribute('aria-expanded')).toBe('false');
    innerPop.show();
    TestBed.tick();
    fixture.detectChanges();
    expect(submenuEl.getAttribute('aria-expanded')).toBe('true');
  });

  it('outer menu exposes the submenu via submenuItems()', () => {
    const { outerMenu, submenu } = setup();
    const items = outerMenu.submenuItems();
    expect(items).toHaveLength(1);
    expect(items[0]).toBe(submenu);
  });

  it('ArrowRight on a submenu parent opens the inner popover and highlights its first item', () => {
    const { triggerEl, outerMenu, innerMenu, innerPop } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    expect(innerPop.isVisible()).toBe(true);
    expect(innerMenu.ad.activeValue()).toBe('file1');
  });

  it('ArrowDown after submenu opens navigates inside the submenu', () => {
    const { triggerEl, outerMenu, innerMenu } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    expect(innerMenu.ad.activeValue()).toBe('file2');
  });

  it('ArrowLeft inside an open submenu closes it, outer popover stays open', () => {
    const { triggerEl, outerMenu, innerPop, outerPop } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    expect(innerPop.isVisible()).toBe(true);

    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    TestBed.tick();
    expect(innerPop.isVisible()).toBe(false);
    expect(outerPop.isVisible()).toBe(true);
  });

  it('Enter on a leaf inside the submenu fires the inner menu activation and closes everything', () => {
    const { fixture, triggerEl, outerMenu, innerPop, outerPop } = setup();
    const innerSpy = vi.fn<(v: unknown) => void>();
    fixture.componentInstance.innerActivated.set(null);
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    TestBed.tick();
    expect(fixture.componentInstance.innerActivated()).toBe('file1');
    expect(innerPop.isVisible()).toBe(false);
    expect(outerPop.isVisible()).toBe(false);
    void innerSpy;
  });

  it('Escape inside an open submenu closes only the top, outer popover stays open', () => {
    const { triggerEl, outerMenu, innerPop, outerPop } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();

    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    TestBed.tick();
    expect(innerPop.isVisible()).toBe(false);
    expect(outerPop.isVisible()).toBe(true);
  });

  it('Enter on a submenu parent opens it without firing the outer menu activation', () => {
    const { fixture, triggerEl, outerMenu, innerPop } = setup();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    outerMenu.ad.highlightByValue('recent');
    TestBed.tick();
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    TestBed.tick();
    expect(innerPop.isVisible()).toBe(true);
    expect(fixture.componentInstance.outerActivated()).toBeNull();
  });

  it('submenu directive id mirrors the sibling [cngxMenuItem] id when co-located', () => {
    const { submenu, submenuEl } = setup();
    const menuItemDe = (submenuEl as unknown as { id: string }).id;
    expect(submenu.id).toBe(menuItemDe);
    expect(submenu.id).toMatch(/^cngx-menu-item-/);
  });

  // Hover routes through the trigger's focus stack (same openSubmenuFor /
  // closeSubmenuFor primitives as keyboard), so a hover-opened submenu is
  // keyboard-visible and hover-close never leaves a stale stack entry.
  function openOuter(triggerEl: HTMLElement): void {
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
  }

  function settleHover(ms: number): void {
    vi.advanceTimersByTime(ms);
    TestBed.tick();
  }

  it('hover-open lands on the focus stack: submenu opens, first item highlighted, keyboard navigates inside', () => {
    const { triggerEl, innerMenu, innerPop, submenuEl } = setup();
    openOuter(triggerEl);
    // The keydown that opened the menu disarmed the pointer gate, which also
    // gates the hover intent; a real hover moves the pointer first.
    document.dispatchEvent(new PointerEvent('pointermove'));
    vi.useFakeTimers();

    submenuEl.dispatchEvent(new PointerEvent('pointerenter'));
    settleHover(0);

    expect(innerPop.isVisible()).toBe(true);
    expect(innerMenu.ad.activeValue()).toBe('file1');

    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    expect(innerMenu.ad.activeValue()).toBe('file2');
  });

  it('hover-close pops the stack after submenuCloseDelay: keyboard falls back to the parent menu', () => {
    const { triggerEl, outerMenu, innerPop, submenuEl } = setup();
    openOuter(triggerEl);
    // The keydown that opened the menu disarmed the pointer gate; a real
    // hover moves the pointer first.
    document.dispatchEvent(new PointerEvent('pointermove'));
    vi.useFakeTimers();
    submenuEl.dispatchEvent(new PointerEvent('pointerenter'));
    settleHover(0);
    expect(innerPop.isVisible()).toBe(true);

    submenuEl.dispatchEvent(new PointerEvent('pointerleave'));
    settleHover(150);

    expect(innerPop.isVisible()).toBe(false);
    // Keyboard is back at the parent level: ArrowDown continues from the
    // hovered parent item (pointerenter highlighted 'recent') to 'paste'.
    triggerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.tick();
    expect(outerMenu.ad.activeValue()).toBe('paste');
  });

  it('crossing the gap from parent item to popover keeps the submenu open; leaving the popover closes it', () => {
    const { fixture, triggerEl, innerPop, submenuEl } = setup();
    const innerPopEl = fixture.debugElement.queryAll(By.directive(CngxPopover))[1]
      .nativeElement as HTMLElement;
    openOuter(triggerEl);
    document.dispatchEvent(new PointerEvent('pointermove'));
    vi.useFakeTimers();
    submenuEl.dispatchEvent(new PointerEvent('pointerenter'));
    settleHover(0);

    submenuEl.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(100);
    innerPopEl.dispatchEvent(new PointerEvent('pointerenter'));
    settleHover(300);
    expect(innerPop.isVisible()).toBe(true);

    innerPopEl.dispatchEvent(new PointerEvent('pointerleave'));
    settleHover(150);
    expect(innerPop.isVisible()).toBe(false);
  });

  it('destroy while a hover-close timer is pending cleans up without a late close', () => {
    const { fixture, triggerEl, submenuEl } = setup();
    openOuter(triggerEl);
    document.dispatchEvent(new PointerEvent('pointermove'));
    vi.useFakeTimers();
    submenuEl.dispatchEvent(new PointerEvent('pointerenter'));
    settleHover(0);

    submenuEl.dispatchEvent(new PointerEvent('pointerleave'));
    fixture.destroy();

    expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    // The root announcer holds its last message for a while; its timer is
    // not the submenu's, so only the submenu's own timers are counted.
    TestBed.inject(CngxLiveAnnouncer).ngOnDestroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  describe('with a submenu open delay', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideMenuConfigAt(withSubmenuOpenDelay(200))],
      });
    });

    it('a pointerenter under a resting pointer starts no dwell; the first move opens after the delay', () => {
      const { triggerEl, innerPop, submenuEl } = setup();
      openOuter(triggerEl);
      vi.useFakeTimers();

      submenuEl.dispatchEvent(new PointerEvent('pointerenter'));
      settleHover(400);
      expect(innerPop.isVisible()).toBe(false);

      submenuEl.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true }));
      settleHover(199);
      expect(innerPop.isVisible()).toBe(false);
      settleHover(1);
      expect(innerPop.isVisible()).toBe(true);
    });
  });
});

@Component({
  template: `
    <ul cngxMenu [label]="'Outer'" tabindex="0">
      <li [cngxMenuItemSubmenu]="pop" [submenuMenu]="inner" #s="cngxMenuItemSubmenu">Recent</li>
    </ul>
    <div cngxPopover #pop="cngxPopover" [exclusive]="false">
      <ul cngxMenu [label]="'Recent'" tabindex="0" #inner="cngxMenu">
        <li cngxMenuItem value="x">file1.ts</li>
      </ul>
    </div>
  `,
  imports: [CngxMenu, CngxMenuItem, CngxMenuItemSubmenu, CngxPopover],
})
class StandaloneSubmenuHost {}

describe('CngxMenuItemSubmenu - applied without a sibling [cngxMenuItem]', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StandaloneSubmenuHost] });
  });

  it('falls back to a fresh nextUid id and warns in dev mode', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const fixture = TestBed.createComponent(StandaloneSubmenuHost);
      fixture.detectChanges();
      TestBed.tick();
      const submenuDe = fixture.debugElement.query(By.directive(CngxMenuItemSubmenu));
      const submenu = submenuDe.injector.get(CngxMenuItemSubmenu);
      expect(submenu.id).toMatch(/^cngx-menu-submenu-/);
      expect(warnSpy).toHaveBeenCalled();
      const submenuWarn = warnSpy.mock.calls.find((call) =>
        String(call[0]).includes('cngxMenuItemSubmenu'),
      );
      expect(submenuWarn).toBeDefined();
      expect(submenuWarn![0]).toMatch(/^CNGX1024: \[cngxMenuItemSubmenu\]/);
    } finally {
      warnSpy.mockRestore();
    }
  });
});

@Component({
  template: `
    <button
      type="button"
      [cngxMenuTrigger]="outer"
      [popover]="outerPop"
      #trigger="cngxMenuTrigger"
    >
      Actions
    </button>
    <div cngxPopover #outerPop="cngxPopover">
      <ul cngxMenu [label]="'Outer'" tabindex="0" #outer="cngxMenu">
        <li
          cngxMenuItem
          [cngxMenuItemSubmenu]="innerPop"
          [submenuMenu]="inner"
          value="recent"
        >
          Open Recent
        </li>
      </ul>
    </div>
    <div
      cngxPopover
      #innerPop="cngxPopover"
      [exclusive]="false"
      [positionTryFallbacks]="fallbacks"
    >
      <ul cngxMenu [label]="'Recent'" tabindex="0" #inner="cngxMenu">
        <li cngxMenuItem value="file1">file1.ts</li>
      </ul>
    </div>
  `,
  imports: [CngxMenu, CngxMenuItem, CngxMenuItemSubmenu, CngxMenuTrigger, CngxPopover],
})
class WiredFallbacksHost {
  readonly fallbacks = CNGX_SUBMENU_TRY_FALLBACKS;
}

describe('CngxMenuItemSubmenu submenu try-fallbacks dev warning', () => {
  beforeEach(() => {
    __resetSubmenuFallbackWarnings(document);
    vi.stubGlobal('CSS', { supports: () => true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const fallbackWarnings = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.filter((call) => /^CNGX1026: /.test(String(call[0])));

  it('does not warn when CNGX_SUBMENU_TRY_FALLBACKS is wired on the submenu popover', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      TestBed.configureTestingModule({ imports: [WiredFallbacksHost] });
      const fixture = TestBed.createComponent(WiredFallbacksHost);
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();
      const fallbackWarn = warnSpy.mock.calls.find((call) =>
        String(call[0]).includes('positionTryFallbacks'),
      );
      expect(fallbackWarn).toBeUndefined();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('warns once per Document when the submenu popover lacks try-fallbacks', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      TestBed.configureTestingModule({ imports: [SubmenuHost] });
      const fixture = TestBed.createComponent(SubmenuHost);
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();
      const fallbackWarn = warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes('positionTryFallbacks'),
      );
      expect(fallbackWarn.length).toBe(1);
      expect(fallbackWarn[0][0]).toMatch(/^CNGX1026: \[cngxMenuItemSubmenu\] /);
      expect(fallbackWarn[0][0]).toContain('CNGX_SUBMENU_TRY_FALLBACKS');
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('stays silent in a browser without position-try-fallbacks', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      TestBed.configureTestingModule({ imports: [SubmenuHost] });
      const fixture = TestBed.createComponent(SubmenuHost);
      fixture.detectChanges();
      TestBed.tick();
      expect(fallbackWarnings(warnSpy)).toEqual([]);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('treats a computed none as missing', () => {
    const computed = window.getComputedStyle.bind(window);
    vi.stubGlobal('getComputedStyle', (el: Element, pseudo?: string | null) => {
      const style = computed(el, pseudo);
      return new Proxy(style, {
        get: (target, key) =>
          key === 'getPropertyValue'
            ? (name: string) =>
                name === 'position-try-fallbacks' ? 'none' : target.getPropertyValue(name)
            : Reflect.get(target, key, target),
      });
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      TestBed.configureTestingModule({ imports: [SubmenuHost] });
      const fixture = TestBed.createComponent(SubmenuHost);
      fixture.detectChanges();
      TestBed.tick();
      const warnings = fallbackWarnings(warnSpy);
      expect(warnings).toHaveLength(1);
      expect(String(warnings[0][0])).toMatch(
        /^CNGX1026: \[cngxMenuItemSubmenu\] the companion popover ships without \[positionTryFallbacks\]/,
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('does not re-warn for the same Document on a second submenu instance', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      TestBed.configureTestingModule({ imports: [SubmenuHost] });
      const first = TestBed.createComponent(SubmenuHost);
      first.detectChanges();
      TestBed.tick();
      first.detectChanges();

      const callsAfterFirst = warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes('positionTryFallbacks'),
      ).length;

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ imports: [SubmenuHost] });
      const second = TestBed.createComponent(SubmenuHost);
      second.detectChanges();
      TestBed.tick();
      second.detectChanges();

      const callsAfterSecond = warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes('positionTryFallbacks'),
      ).length;
      expect(callsAfterFirst).toBe(1);
      expect(callsAfterSecond).toBe(1);
    } finally {
      warnSpy.mockRestore();
    }
  });
});

describe('CngxMenuItemSubmenu language switch', () => {
  const lang = signal<'en' | 'de'>('en');
  let calls: string[];

  beforeEach(() => {
    lang.set('en');
    calls = [];
    const stub: CngxMenuAnnouncerLike = { announce: (msg) => calls.push(msg) };
    TestBed.configureTestingModule({
      imports: [SubmenuHost],
      providers: [
        { provide: CNGX_MENU_ANNOUNCER_FACTORY, useValue: () => stub },
        provideMenuConfigAt(
          withAriaLabels(
            computed(() =>
              lang() === 'de'
                ? { submenuOpened: 'Untermenü geöffnet', submenuClosed: 'Untermenü geschlossen' }
                : {},
            ),
          ),
        ),
      ],
    });
  });

  it('does not re-announce on a language flip', () => {
    const fixture = TestBed.createComponent(SubmenuHost);
    fixture.detectChanges();
    TestBed.tick();
    const popovers = fixture.debugElement.queryAll(By.directive(CngxPopover));
    const innerPop = popovers[1].injector.get(CngxPopover);

    innerPop.show();
    TestBed.tick();
    fixture.detectChanges();
    expect(calls).toEqual(['Submenu opened']);

    lang.set('de');
    TestBed.tick();
    fixture.detectChanges();
    expect(calls).toEqual(['Submenu opened']);

    innerPop.hide();
    TestBed.tick();
    fixture.detectChanges();
    expect(calls).toEqual(['Submenu opened', 'Untermenü geschlossen']);
  });
});
