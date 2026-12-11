import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { escapeOwnedAbove } from '../drawer/escape-layer';
import { provideLayoutI18n, withLayoutI18nLabels } from '../i18n/layout-i18n';
import { CngxPanelTrigger } from '../panel-trigger/panel-trigger.directive';
import {
  CNGX_SIDEBAR_DRIVER,
  CngxSidebar,
  type CngxSidebarCollapsedAs,
  type CngxSidebarDriver,
  type CngxSidebarSide,
} from './sidebar.directive';

@Component({
  template: `
    <button type="button" class="trigger" [cngxPanelTrigger]="sidebar"></button>
    <aside
      cngxSidebar
      #sidebar="cngxSidebar"
      [(collapsed)]="collapsed"
      [collapsedAs]="collapsedAs()"
      [expandOnHover]="expandOnHover()"
      [label]="label()"
      [role]="role()"
      [side]="side()"
      [expandDelay]="50"
    >
      <a href="#a" class="inside">Inbox</a>
      <div popover="manual" class="menu"><button type="button" class="menu-item">Item</button></div>
    </aside>
    <button type="button" class="outside">Outside</button>
  `,
  imports: [CngxSidebar, CngxPanelTrigger],
})
class Host {
  readonly collapsed = signal(false);
  readonly collapsedAs = signal<CngxSidebarCollapsedAs>('rail');
  readonly expandOnHover = signal(true);
  readonly label = signal<string | undefined>(undefined);
  readonly role = signal<string | null | undefined>(undefined);
  readonly side = signal<CngxSidebarSide>('start');
}

@Component({
  template: `<nav id="main-nav" cngxSidebar [role]="null"></nav>`,
  imports: [CngxSidebar],
})
class StaticIdHost {}

function setup(providers: unknown[] = []) {
  TestBed.configureTestingModule({ imports: [Host], providers: providers as never[] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const q = (sel: string) => root.querySelector(sel) as HTMLElement;
  const el = q('aside');
  const sidebar = fixture.debugElement.children[1].injector.get(CngxSidebar);
  const set = (fn: (host: Host) => void) => {
    fn(fixture.componentInstance);
    fixture.detectChanges();
  };
  return { fixture, host: fixture.componentInstance, q, el, sidebar, set };
}

describe('CngxSidebar', () => {
  describe('ARIA', () => {
    it('renders a named complementary landmark with a generated id', () => {
      const { el } = setup();
      expect(el.getAttribute('role')).toBe('complementary');
      expect(el.getAttribute('aria-label')).toBe('Sidebar');
      expect(el.id).toMatch(/^cngx-sidebar/);
    });

    it('lets a bound label win over the i18n copy', () => {
      const { el, set } = setup();
      set((h) => h.label.set('Filters'));
      expect(el.getAttribute('aria-label')).toBe('Filters');
    });

    it('reads overridden layout copy', () => {
      const { el } = setup([
        provideLayoutI18n(withLayoutI18nLabels({ sidebarRegion: 'Seitenleiste' })),
      ]);
      expect(el.getAttribute('aria-label')).toBe('Seitenleiste');
    });

    it('drops the i18n name off complementary, a bound label stays', () => {
      const { el, sidebar, set } = setup();
      expect(sidebar.role()).toBe('complementary');
      set((h) => h.role.set('navigation'));
      expect(el.getAttribute('role')).toBe('navigation');
      expect(el.hasAttribute('aria-label')).toBe(false);
      expect(sidebar.label()).toBeUndefined();
      set((h) => h.label.set('Filters'));
      expect(el.getAttribute('aria-label')).toBe('Filters');
    });

    it('keeps a static id and drops the role for null', () => {
      TestBed.configureTestingModule({ imports: [StaticIdHost] });
      const fixture = TestBed.createComponent(StaticIdHost);
      fixture.detectChanges();
      const nav = (fixture.nativeElement as HTMLElement).querySelector('nav') as HTMLElement;
      expect(nav.id).toBe('main-nav');
      expect(nav.hasAttribute('role')).toBe(false);
    });

    it('renders the side it sits on for skins', () => {
      const { el, set } = setup();
      expect(el.getAttribute('data-sidebar-side')).toBe('start');
      set((h) => h.side.set('end'));
      expect(el.getAttribute('data-sidebar-side')).toBe('end');
    });

    it('keeps a collapsed rail operable', () => {
      const { el, set } = setup();
      set((h) => h.collapsed.set(true));
      expect(el.getAttribute('data-sidebar-state')).toBe('rail');
      expect(el.hasAttribute('inert')).toBe(false);
      expect(el.hasAttribute('aria-hidden')).toBe(false);
    });

    it('conceals the hidden variant with inert and aria-hidden', () => {
      const { el, set } = setup();
      set((h) => {
        h.collapsedAs.set('hidden');
        h.collapsed.set(true);
      });
      expect(el.getAttribute('data-sidebar-state')).toBe('hidden');
      expect(el.hasAttribute('inert')).toBe(true);
      expect(el.getAttribute('aria-hidden')).toBe('true');

      set((h) => h.collapsed.set(false));
      expect(el.hasAttribute('inert')).toBe(false);
      expect(el.hasAttribute('aria-hidden')).toBe(false);
    });

    it('moves focus out before it conceals the host', () => {
      const { fixture, el, q, set } = setup();
      document.body.appendChild(fixture.nativeElement);
      try {
        set((h) => h.collapsedAs.set('hidden'));
        q('.inside').focus();
        expect(el.contains(document.activeElement)).toBe(true);

        set((h) => h.collapsed.set(true));
        TestBed.flushEffects();
        expect(el.getAttribute('aria-hidden')).toBe('true');
        expect(el.contains(document.activeElement)).toBe(false);
      } finally {
        fixture.nativeElement.remove();
      }
    });
  });

  describe('reserved size', () => {
    it('sizes the host from the state tokens', () => {
      const { el, set } = setup();
      expect(el.style.inlineSize).toBe('var(--cngx-sidebar-size, 16rem)');
      set((h) => h.collapsed.set(true));
      expect(el.style.inlineSize).toBe('var(--cngx-sidebar-rail-size, 3.5rem)');
      set((h) => h.collapsedAs.set('hidden'));
      expect(el.style.inlineSize).toBe('0px');
    });
  });

  describe('panel target', () => {
    it('wires a panel trigger through the exported instance', () => {
      const { el, q, host, fixture } = setup();
      const trigger = q('.trigger');
      expect(trigger.getAttribute('aria-controls')).toBe(el.id);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');

      trigger.click();
      fixture.detectChanges();
      expect(host.collapsed()).toBe(true);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('keeps a peek out of the trigger aria-expanded', () => {
      const { sidebar, host, q, set } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      set(() => undefined);
      expect(sidebar.peeked()).toBe(true);
      expect(sidebar.expanded()).toBe(true);
      expect(q('.trigger').getAttribute('aria-expanded')).toBe('false');

      sidebar.pin();
      set(() => undefined);
      expect(host.collapsed()).toBe(false);
      expect(q('.trigger').getAttribute('aria-expanded')).toBe('true');
    });

    it('toggles, pins and peeks through the methods', () => {
      const { sidebar, host, fixture } = setup();
      sidebar.toggle();
      fixture.detectChanges();
      expect(host.collapsed()).toBe(true);
      expect(sidebar.expanded()).toBe(false);

      sidebar.peek();
      expect(sidebar.peeked()).toBe(true);
      expect(sidebar.expanded()).toBe(true);
      expect(sidebar.state()).toBe('peek');

      sidebar.pin();
      fixture.detectChanges();
      expect(host.collapsed()).toBe(false);
      expect(sidebar.peeked()).toBe(false);
    });

    it('ignores peek() while expanded', () => {
      const { sidebar } = setup();
      sidebar.peek();
      expect(sidebar.peeked()).toBe(false);
    });
  });

  describe('peek', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    function hover(el: HTMLElement, enter: boolean) {
      el.dispatchEvent(new PointerEvent(enter ? 'pointerenter' : 'pointerleave'));
    }

    it('peeks a collapsed sidebar after the hover dwell and overlays without reflow', () => {
      const { el, sidebar, set, fixture } = setup();
      set((h) => h.collapsed.set(true));

      hover(el, true);
      vi.advanceTimersByTime(49);
      expect(sidebar.peeked()).toBe(false);
      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(sidebar.peeked()).toBe(true);
      expect(el.getAttribute('data-sidebar-state')).toBe('peek');
      expect(el.style.inlineSize).toBe('var(--cngx-sidebar-size, 16rem)');
      expect(el.style.marginInlineEnd).toBe(
        'calc(var(--cngx-sidebar-rail-size, 3.5rem) - var(--cngx-sidebar-size, 16rem))',
      );
      expect(el.style.marginInlineStart).toBe('');

      hover(el, false);
      vi.advanceTimersByTime(0);
      fixture.detectChanges();
      expect(sidebar.peeked()).toBe(false);
      expect(el.style.marginInlineEnd).toBe('');
    });

    it('grows an end sidebar peek towards the start', () => {
      const { el, sidebar, set, fixture } = setup();
      set((h) => {
        h.side.set('end');
        h.collapsed.set(true);
      });
      expect(sidebar.side()).toBe('end');

      sidebar.peek();
      fixture.detectChanges();

      expect(el.style.marginInlineStart).toBe(
        'calc(var(--cngx-sidebar-rail-size, 3.5rem) - var(--cngx-sidebar-size, 16rem))',
      );
      expect(el.style.marginInlineEnd).toBe('');
    });

    it('does not hover-peek with expandOnHover off or while expanded', () => {
      const { el, sidebar, set } = setup();
      hover(el, true);
      vi.advanceTimersByTime(50);
      expect(sidebar.peeked()).toBe(false);

      set((h) => {
        h.collapsed.set(true);
        h.expandOnHover.set(false);
      });
      expect(sidebar.peeked()).toBe(false);
    });

    it('ends a hover peek on Escape until the next hover', () => {
      const { el, q, sidebar, set } = setup();
      set((h) => h.collapsed.set(true));
      hover(el, true);
      vi.advanceTimersByTime(50);
      expect(sidebar.peeked()).toBe(true);

      q('.inside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(sidebar.peeked()).toBe(false);

      hover(el, false);
      vi.advanceTimersByTime(0);
      hover(el, true);
      vi.advanceTimersByTime(50);
      expect(sidebar.peeked()).toBe(true);
    });

    it('ends an explicit peek on Escape', () => {
      const { q, sidebar, set } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      q('.inside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(sidebar.peeked()).toBe(false);
    });

    it('leaves the first Escape to an open popover inside the peek', () => {
      const { q, sidebar, set } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      const open = vi
        .spyOn(q('.menu'), 'matches')
        .mockImplementation((selector) => selector === ':popover-open');
      q('.menu-item').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(sidebar.peeked()).toBe(true);

      open.mockReturnValue(false);
      const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      q('.inside').dispatchEvent(second);
      expect(sidebar.peeked()).toBe(false);
      expect(escapeOwnedAbove(second, document.body)).toBe(true);
    });

    it('ends a hover peek on Escape while focus sits outside the host', () => {
      const { el, q, sidebar, set, fixture } = setup();
      set((h) => h.collapsed.set(true));
      q('.outside').focus();
      hover(el, true);
      vi.advanceTimersByTime(50);
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(sidebar.peeked()).toBe(true);

      q('.outside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(sidebar.peeked()).toBe(false);
    });

    it('listens on the document only while peeked', () => {
      const { sidebar, set, fixture } = setup();
      const added = vi.spyOn(document, 'addEventListener');
      const removed = vi.spyOn(document, 'removeEventListener');
      const keydownCalls = (spy: typeof added) =>
        spy.mock.calls.filter(([type]) => type === 'keydown').length;
      set((h) => h.collapsed.set(true));
      TestBed.flushEffects();
      expect(keydownCalls(added)).toBe(0);

      sidebar.peek();
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(keydownCalls(added)).toBe(1);

      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(sidebar.peeked()).toBe(false);
      expect(keydownCalls(removed)).toBe(1);
      added.mockRestore();
      removed.mockRestore();
    });

    it('keeps an explicit peek from an outside trigger until a press outside the host', () => {
      const { q, sidebar, set, fixture } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      fixture.detectChanges();
      TestBed.flushEffects();

      q('.trigger').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      q('.inside').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(sidebar.peeked()).toBe(true);

      q('.outside').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(sidebar.peeked()).toBe(false);
    });

    it('ends an explicit peek when the pointer leaves the host after resting on it', () => {
      const { el, sidebar, set, fixture } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      fixture.detectChanges();

      hover(el, true);
      vi.advanceTimersByTime(50);
      expect(sidebar.peeked()).toBe(true);

      hover(el, false);
      vi.advanceTimersByTime(0);
      expect(sidebar.peeked()).toBe(false);
    });

    it('ends an explicit peek when focus leaves the host, not when it moves inside', () => {
      const { q, sidebar, set } = setup();
      set((h) => h.collapsed.set(true));
      sidebar.peek();
      const inside = q('.inside');

      inside.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: q('aside') }),
      );
      expect(sidebar.peeked()).toBe(true);

      inside.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: q('.outside') }),
      );
      expect(sidebar.peeked()).toBe(false);
    });
  });
});

@Directive({
  selector: '[drivenSidebar]',
  hostDirectives: [{ directive: CngxSidebar, inputs: ['collapsed'], outputs: ['collapsedChange'] }],
  providers: [{ provide: CNGX_SIDEBAR_DRIVER, useExisting: DrivenSidebar }],
})
class DrivenSidebar implements CngxSidebarDriver {
  readonly forcedCollapsed = signal(false);
  readonly forcedAs = signal<CngxSidebarCollapsedAs>('rail');
  readonly forcedPeek = signal(false);
  readonly forcedConcealed = signal(false);
  readonly sidebarCollapsed = this.forcedCollapsed.asReadonly();
  readonly sidebarCollapsedAs = this.forcedAs.asReadonly();
  readonly sidebarPeek = this.forcedPeek.asReadonly();
  readonly sidebarConcealed = this.forcedConcealed.asReadonly();
  readonly sidebarLabel = signal('Navigation').asReadonly();
}

@Component({
  template: `<aside drivenSidebar [(collapsed)]="collapsed"></aside>`,
  imports: [DrivenSidebar],
})
class DrivenHost {
  readonly collapsed = signal(false);
}

describe('CngxSidebar driver', () => {
  function setupDriven() {
    const fixture = TestBed.createComponent(DrivenHost);
    fixture.detectChanges();
    const debug = fixture.debugElement.children[0];
    const el = debug.nativeElement as HTMLElement;
    const driver = debug.injector.get(DrivenSidebar);
    const sidebar = debug.injector.get(CngxSidebar);
    const flush = () => fixture.detectChanges();
    return { fixture, el, driver, sidebar, flush };
  }

  it('renders the driven collapsed state over the bound model', () => {
    const { fixture, el, driver, sidebar, flush } = setupDriven();
    fixture.componentInstance.collapsed.set(false);
    driver.forcedCollapsed.set(true);
    flush();
    expect(sidebar.collapsed()).toBe(false);
    expect(sidebar.state()).toBe('rail');
    expect(el.getAttribute('data-sidebar-state')).toBe('rail');
  });

  it('renders the driven collapsed rest and conceals a hidden rest', () => {
    const { el, driver, sidebar, flush } = setupDriven();
    driver.forcedCollapsed.set(true);
    driver.forcedAs.set('hidden');
    flush();
    expect(sidebar.state()).toBe('hidden');
    expect(el.hasAttribute('inert')).toBe(true);
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a driven peek over a collapsed rest without a hover', () => {
    const { el, driver, sidebar, flush } = setupDriven();
    driver.forcedCollapsed.set(true);
    driver.forcedPeek.set(true);
    flush();
    expect(sidebar.peeked()).toBe(true);
    expect(sidebar.expanded()).toBe(true);
    expect(el.getAttribute('data-sidebar-state')).toBe('peek');
    sidebar.unpeek();
    flush();
    expect(sidebar.peeked()).toBe(true);
  });

  it('ignores a driven peek while the rest is expanded', () => {
    const { driver, sidebar, flush } = setupDriven();
    driver.forcedPeek.set(true);
    flush();
    expect(sidebar.peeked()).toBe(false);
    expect(sidebar.state()).toBe('expanded');
  });

  it('conceals an expanded sidebar while the driver says so', () => {
    const { el, driver, flush } = setupDriven();
    driver.forcedConcealed.set(true);
    flush();
    expect(el.getAttribute('data-sidebar-state')).toBe('expanded');
    expect(el.hasAttribute('inert')).toBe(true);
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('leaves the Escape of a driven peek unclaimed for the composer', () => {
    const { el, driver, sidebar, flush } = setupDriven();
    driver.forcedCollapsed.set(true);
    driver.forcedPeek.set(true);
    flush();
    expect(sidebar.peeked()).toBe(true);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    el.dispatchEvent(escape);
    expect(escapeOwnedAbove(escape, document.body)).toBe(false);
    expect(sidebar.peeked()).toBe(true);
  });

  it('names the region with the driven label', () => {
    const { el } = setupDriven();
    expect(el.getAttribute('aria-label')).toBe('Navigation');
  });
});
