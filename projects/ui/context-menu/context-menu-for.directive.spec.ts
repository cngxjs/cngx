import { Component, Directive, type Provider, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CNGX_MENU_DISMISS_HANDLER_FACTORY,
  type CngxMenuDismissHandler,
} from '@cngx/common/interactive';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuFor } from './context-menu-for.directive';

interface Row {
  readonly id: number;
  readonly name: string;
}

@Component({
  template: `
    <div
      class="target"
      role="button"
      tabindex="0"
      [cngxContextMenuFor]="menu"
      [cngxContextMenuData]="data()"
      #trigger="cngxContextMenuFor"
    >
      Right-click
    </div>
    <cngx-context-menu ariaLabel="Actions" #menu="cngxContextMenu">
      <button type="button">Copy</button>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor],
})
class DataHost {
  readonly data = signal<Row>({ id: 1, name: 'Alpha' });
}

@Component({
  template: `
    <div
      class="target"
      role="button"
      tabindex="0"
      [cngxContextMenuFor]="menu"
      [cngxContextMenuData]="data()"
      [cngxContextMenuResolve]="resolver()"
      [cngxContextMenuKeyboardResolve]="keyboardResolver()"
    >
      Right-click
    </div>
    <cngx-context-menu ariaLabel="Actions" #menu="cngxContextMenu">
      <button type="button">Copy</button>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor],
})
class ResolverHost {
  readonly data = signal<Row>({ id: 1, name: 'FromData' });
  readonly resolver = signal<(event: MouseEvent) => Row | null>(() => ({ id: 9, name: 'FromResolver' }));
  readonly keyboardResolver = signal<((event: KeyboardEvent) => Row | null) | undefined>(undefined);
}

@Component({
  template: `
    <div
      class="target-a"
      role="button"
      tabindex="0"
      [cngxContextMenuFor]="menu"
      [cngxContextMenuData]="rowA"
    >
      Alpha
    </div>
    <div
      class="target-b"
      role="button"
      tabindex="0"
      [cngxContextMenuFor]="menu"
      [cngxContextMenuData]="rowB"
    >
      Beta
    </div>
    <cngx-context-menu ariaLabel="Shared actions" #menu="cngxContextMenu">
      <button type="button">Copy</button>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor],
})
class SharedPanelHost {
  readonly rowA: Row = { id: 1, name: 'Alpha' };
  readonly rowB: Row = { id: 2, name: 'Beta' };
}

function rightClick(el: HTMLElement): MouseEvent {
  const event = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    clientX: 100,
    clientY: 80,
  });
  el.dispatchEvent(event);
  return event;
}

describe('CngxContextMenuFor', () => {
  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function setupData(providers: Provider[] = []) {
    TestBed.configureTestingModule({ imports: [DataHost], providers });
    const fixture = TestBed.createComponent(DataHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const target = fixture.nativeElement.querySelector('.target') as HTMLElement;
    const panel = fixture.debugElement.query(By.directive(CngxContextMenu))
      .componentInstance as CngxContextMenu<Row>;
    return { fixture, target, panel };
  }

  function setupResolver() {
    TestBed.configureTestingModule({ imports: [ResolverHost] });
    const fixture = TestBed.createComponent(ResolverHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const target = fixture.nativeElement.querySelector('.target') as HTMLElement;
    const host = fixture.componentInstance;
    const panel = fixture.debugElement.query(By.directive(CngxContextMenu))
      .componentInstance as CngxContextMenu<Row>;
    return { fixture, target, host, panel };
  }

  it('data mode: opens with the fixed datum and prevents the native menu', () => {
    const { fixture, target, panel } = setupData();
    const event = rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(event.defaultPrevented).toBe(true);
    expect(panel.popover.isVisible()).toBe(true);
    expect(panel.context()).toEqual({ id: 1, name: 'Alpha' });
  });

  it('Shift+F10 on an item of the open panel neither reopens nor moves the menu', () => {
    const { fixture, target, panel } = setupData();
    rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    const anchor = document.body.querySelector('.cngx-context-menu-anchor') as HTMLElement;
    const claimSpy = vi.spyOn(panel, 'claimOpen');
    const item = fixture.nativeElement.querySelector('cngx-context-menu button') as HTMLElement;

    const event = new KeyboardEvent('keydown', {
      key: 'F10',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    item.dispatchEvent(event);
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(event.defaultPrevented).toBe(false);
    expect(claimSpy).not.toHaveBeenCalled();
    expect(panel.popover.isVisible()).toBe(true);
    expect(anchor.style.left).toBe('100px');
    expect(anchor.style.top).toBe('80px');
  });

  it('resolver wins over data', () => {
    const { fixture, target, panel } = setupResolver();
    rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(panel.context()).toEqual({ id: 9, name: 'FromResolver' });
  });

  it('resolver null result leaves the native menu untouched', () => {
    const { fixture, target, host, panel } = setupResolver();
    host.resolver.set(() => null);
    fixture.detectChanges();
    const event = rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(event.defaultPrevented).toBe(false);
    expect(panel.popover.isVisible()).toBe(false);
  });

  describe('shared panel ownership', () => {
    function setupShared(providers: Provider[] = []) {
      TestBed.configureTestingModule({ imports: [SharedPanelHost], providers });
      const fixture = TestBed.createComponent(SharedPanelHost);
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
      const targetA = fixture.nativeElement.querySelector('.target-a') as HTMLElement;
      const targetB = fixture.nativeElement.querySelector('.target-b') as HTMLElement;
      const triggers = fixture.debugElement
        .queryAll(By.directive(CngxContextMenuFor))
        .map((de) => de.injector.get(CngxContextMenuFor) as CngxContextMenuFor<Row>);
      const panel = fixture.debugElement.query(By.directive(CngxContextMenu))
        .componentInstance as CngxContextMenu<Row>;
      return { fixture, targetA, targetB, triggerA: triggers[0], triggerB: triggers[1], panel };
    }

    function flush(fixture: { detectChanges(): void }): void {
      TestBed.flushEffects();
      fixture.detectChanges();
    }

    it('the opening trigger claims the panel; only it reports aria-expanded', () => {
      const { fixture, targetA, targetB, triggerA, panel } = setupShared();

      rightClick(targetA);
      flush(fixture);

      expect(panel.openOwner()).toBe(triggerA);
      expect(panel.context()).toEqual({ id: 1, name: 'Alpha' });
      expect(targetA.getAttribute('aria-expanded')).toBe('true');
      expect(targetB.getAttribute('aria-expanded')).toBe('false');
      expect(targetA.getAttribute('aria-controls')).toBe(panel.menuHost.id());
      expect(targetB.hasAttribute('aria-controls')).toBe(false);
    });

    it('a later open by the sibling takes over the claim', () => {
      const { fixture, targetA, targetB, triggerB, panel } = setupShared();

      rightClick(targetA);
      flush(fixture);
      panel.popover.hide();
      flush(fixture);

      rightClick(targetB);
      flush(fixture);

      expect(panel.openOwner()).toBe(triggerB);
      expect(panel.context()).toEqual({ id: 2, name: 'Beta' });
      expect(targetA.getAttribute('aria-expanded')).toBe('false');
      expect(targetB.getAttribute('aria-expanded')).toBe('true');
    });

    it('registers the panel forwarders on open and clears them on close', () => {
      const { fixture, targetA, panel } = setupShared();
      const activationSpy = vi.spyOn(panel, 'setActivationHandler');

      rightClick(targetA);
      flush(fixture);
      expect(activationSpy).toHaveBeenLastCalledWith(expect.any(Function));

      panel.popover.hide();
      flush(fixture);
      expect(activationSpy).toHaveBeenLastCalledWith(null);
      expect(panel.openOwner()).toBeNull();
    });

    it('the registered activation forwarder routes the menu it is given', () => {
      const { fixture, targetA, panel } = setupShared();
      const activationSpy = vi.spyOn(panel, 'setActivationHandler');

      rightClick(targetA);
      flush(fixture);
      const forward = activationSpy.mock.lastCall?.[0];
      expect(forward).toEqual(expect.any(Function));
      panel.menuHost.ad.highlightFirst();
      forward?.(panel.menuHost);
      flush(fixture);
      expect(panel.popover.isVisible()).toBe(false);
    });

    it('Shift+F10 claims ownership and commits the keyboard opener datum', () => {
      const { fixture, targetA, targetB, triggerB, panel } = setupShared();

      // Seed a foreign datum via a pointer open on A, then close - the
      // keyboard open on B must not serve this stale context.
      rightClick(targetA);
      flush(fixture);
      panel.popover.hide();
      flush(fixture);

      targetB.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
      );
      flush(fixture);

      expect(panel.popover.isVisible()).toBe(true);
      expect(panel.openOwner()).toBe(triggerB);
      expect(panel.context()).toEqual({ id: 2, name: 'Beta' });
      expect(targetB.getAttribute('aria-expanded')).toBe('true');
      expect(targetA.getAttribute('aria-expanded')).toBe('false');
    });

    it('a takeover while the panel stays visible transfers ownership and datum', () => {
      const { fixture, targetA, targetB, triggerB, panel } = setupShared();

      rightClick(targetA);
      flush(fixture);
      expect(panel.context()).toEqual({ id: 1, name: 'Alpha' });

      // No dismissal in between (outside-pointerdown never fired): B claims
      // the still-visible panel. A must stand down without clobbering B's
      // handlers or ownership, and the menu keeps serving B's datum.
      rightClick(targetB);
      flush(fixture);

      expect(panel.popover.isVisible()).toBe(true);
      expect(panel.openOwner()).toBe(triggerB);
      expect(panel.context()).toEqual({ id: 2, name: 'Beta' });
      expect(targetA.getAttribute('aria-expanded')).toBe('false');
      expect(targetB.getAttribute('aria-expanded')).toBe('true');
    });

    it('a takeover before any effect flush still stands the first trigger down', () => {
      const teardown = vi.fn();
      const attach = vi.fn(() => teardown);
      const handler: CngxMenuDismissHandler = { attach };
      const { fixture, targetA, targetB, triggerB, panel } = setupShared([
        { provide: CNGX_MENU_DISMISS_HANDLER_FACTORY, useValue: () => handler },
      ]);

      rightClick(targetA);
      rightClick(targetB);
      flush(fixture);

      // One binding per core; A detached its own, B still holds its binding.
      expect(attach).toHaveBeenCalledTimes(2);
      expect(teardown).toHaveBeenCalledTimes(1);
      expect(panel.openOwner()).toBe(triggerB);
    });

    it('a modified Shift+F10 (Ctrl held) neither claims nor opens', () => {
      const { fixture, targetA, panel } = setupShared();

      targetA.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'F10',
          shiftKey: true,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      flush(fixture);

      expect(panel.popover.isVisible()).toBe(false);
      expect(panel.openOwner()).toBeNull();
    });

    it('a direct open (openAsSubmenu) claims no trigger ownership', () => {
      const { fixture, targetA, targetB, panel } = setupShared();

      panel.openAsSubmenu({ id: 7, name: 'Direct' });
      flush(fixture);

      expect(panel.popover.isVisible()).toBe(true);
      expect(panel.openOwner()).toBeNull();
      expect(targetA.getAttribute('aria-expanded')).toBe('false');
      expect(targetB.getAttribute('aria-expanded')).toBe('false');
    });
  });

  it('restores focus when the menu closes before the open effect flushed', async () => {
    const { target, panel } = setupData();
    target.focus();
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
    // Focus moves into the menu on this microtask; the `isOpen` effect has not run yet.
    await Promise.resolve();
    panel.popover.hide();
    TestBed.flushEffects();
    await Promise.resolve();
    expect(document.activeElement).toBe(target);
  });

  it('detaches the dismiss binding when the menu closes before the open effect flushed', () => {
    const teardown = vi.fn();
    const attach = vi.fn(() => teardown);
    const handler: CngxMenuDismissHandler = { attach };
    const { target, panel } = setupData([
      { provide: CNGX_MENU_DISMISS_HANDLER_FACTORY, useValue: () => handler },
    ]);
    rightClick(target);
    panel.popover.hide();
    TestBed.flushEffects();
    expect(attach).toHaveBeenCalledTimes(1);
    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it('releases the panel claim when the menu closes before the open effect flushed', () => {
    const { fixture, target, panel } = setupData();
    rightClick(target);
    panel.popover.hide();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(panel.openOwner()).toBeNull();

    panel.popover.show();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(target.getAttribute('aria-expanded')).toBe('false');
  });

  it('keyboard resolver derives the datum from the Shift+F10 target', () => {
    const { fixture, target, host, panel } = setupResolver();
    host.keyboardResolver.set((event) => {
      const el = event.target as HTMLElement;
      return el.classList.contains('target') ? { id: 5, name: 'FromKeyboard' } : null;
    });
    fixture.detectChanges();

    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
    );
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(panel.popover.isVisible()).toBe(true);
    expect(panel.context()).toEqual({ id: 5, name: 'FromKeyboard' });
  });

  it('keyboard resolver null result skips the open entirely', () => {
    const { fixture, target, host, panel } = setupResolver();
    host.keyboardResolver.set(() => null);
    fixture.detectChanges();

    const event = new KeyboardEvent('keydown', {
      key: 'F10',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(event.defaultPrevented).toBe(false);
    expect(panel.popover.isVisible()).toBe(false);
  });

  it('without a keyboard resolver Shift+F10 falls back to the fixed datum', () => {
    const { fixture, target, panel } = setupResolver();

    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
    );
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(panel.popover.isVisible()).toBe(true);
    // The pointer resolver is bound but never runs for keyboard opens; the
    // fixed datum wins over stale pointer context.
    expect(panel.context()).toEqual({ id: 1, name: 'FromData' });
  });

  it('aria-haspopup=menu and aria-expanded track the owned open as computeds', () => {
    const { fixture, target, panel } = setupData();
    expect(target.getAttribute('aria-haspopup')).toBe('menu');
    expect(target.getAttribute('aria-expanded')).toBe('false');

    rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(target.getAttribute('aria-expanded')).toBe('true');

    panel.popover.hide();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(target.getAttribute('aria-expanded')).toBe('false');
  });
});

const MENU_PANEL = `
  <cngx-context-menu ariaLabel="Actions" #menu="cngxContextMenu">
    <button type="button">Copy</button>
  </cngx-context-menu>`;
const FOR = '[cngxContextMenuFor]="menu" tabindex="0"';

// A role written by another directive's host metadata, not by the template.
@Directive({ selector: '[staticHostRole]', host: { role: 'button' } })
class StaticHostRole {}

@Directive({ selector: '[boundHostRole]', host: { '[attr.role]': '"textbox"' } })
class BoundHostRole {}

@Component({
  template: `<div ${FOR}>x</div>
    ${MENU_PANEL}`,
  imports: [CngxContextMenu, CngxContextMenuFor, StaticHostRole, BoundHostRole],
})
class RoleHost {}

describe('CngxContextMenuFor host-role ARIA gates', () => {
  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function mount(target: string) {
    TestBed.configureTestingModule({ imports: [RoleHost] });
    TestBed.overrideTemplate(RoleHost, target + MENU_PANEL);
    const fixture = TestBed.createComponent(RoleHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxContextMenuFor))
      .nativeElement as HTMLElement;
    const panel = fixture.debugElement.query(By.directive(CngxContextMenu))
      .componentInstance as CngxContextMenu;
    return { fixture, el, panel };
  }

  function openOn(target: string) {
    const mounted = mount(target);
    rightClick(mounted.el);
    TestBed.flushEffects();
    mounted.fixture.detectChanges();
    expect(mounted.panel.popover.isVisible()).toBe(true);
    return mounted;
  }

  const attrs = (el: HTMLElement) => ({
    haspopup: el.getAttribute('aria-haspopup'),
    expanded: el.getAttribute('aria-expanded'),
    controls: el.hasAttribute('aria-controls'),
  });

  it.each([
    ['role="button"', `<div role="button" ${FOR}>x</div>`],
    ['native button', `<button type="button" ${FOR}>x</button>`],
  ])('%s carries all three while open and aria-controls names the menu host', (_, target) => {
    const { fixture, el } = openOn(target);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'true', controls: true });
    const controlled = document.getElementById(el.getAttribute('aria-controls') ?? '');
    const host = fixture.nativeElement.querySelector('cngx-context-menu');
    expect(controlled).toBe(host);
    expect(controlled?.getAttribute('role')).toBe('menu');
  });

  it.each([
    ['role="textbox"', `<div role="textbox" ${FOR}>x</div>`],
    ['role="treeitem"', `<div role="treeitem" ${FOR}>x</div>`],
  ])('%s carries aria-haspopup and aria-controls but no aria-expanded', (_, target) => {
    const { el } = openOn(target);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: null, controls: true });
  });

  it.each([
    ['role-less div', `<div ${FOR}>x</div>`],
    ['tr without a role attribute', `<table><tbody><tr ${FOR}><td>x</td></tr></tbody></table>`],
    ['role="row"', `<table><tbody><tr role="row" ${FOR}><td>x</td></tr></tbody></table>`],
    ['role="combobox"', `<div role="combobox" ${FOR}>x</div>`],
    ['input[type=text][list]', `<input type="text" list="l" ${FOR} />`],
  ])('%s carries none of the three, closed and open', (_, target) => {
    const { fixture, el } = mount(target);
    expect(attrs(el)).toEqual({ haspopup: null, expanded: null, controls: false });
    rightClick(el);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(attrs(el)).toEqual({ haspopup: null, expanded: null, controls: false });
  });

  it('reads a role set by another directive in its host metadata', () => {
    const { el } = openOn(`<div staticHostRole ${FOR}>x</div>`);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'true', controls: true });
  });

  it('reads a role bound by another directive in its host bindings', () => {
    const { el } = openOn(`<div boundHostRole ${FOR}>x</div>`);
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: null, controls: true });
  });

  it('a role-less target still opens the menu', () => {
    const { panel } = openOn(`<div ${FOR}>x</div>`);
    expect(panel.popover.isVisible()).toBe(true);
  });

  it('close drops aria-controls and turns aria-expanded false', () => {
    const { fixture, el, panel } = openOn(`<div role="button" ${FOR}>x</div>`);
    panel.popover.hide();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(attrs(el)).toEqual({ haspopup: 'menu', expanded: 'false', controls: false });
  });
});
