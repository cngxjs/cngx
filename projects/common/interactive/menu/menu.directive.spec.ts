import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CngxLiveAnnouncer } from '@cngx/common/a11y';

import { CngxMenuItem } from './menu-item.directive';
import { CngxMenu } from './menu.directive';

@Component({
  template: `
    <ul cngxMenu [label]="label()" tabindex="0" #menu="cngxMenu" (itemActivated)="lastActivated.set($any($event))">
      @for (action of actions(); track action.value) {
        <li cngxMenuItem [value]="action.value" [disabled]="action.disabled ?? false">{{ action.label }}</li>
      }
    </ul>
  `,
  imports: [CngxMenu, CngxMenuItem],
})
class MenuHost {
  readonly label = signal('Actions');
  readonly actions = signal<Array<{ value: string; label: string; disabled?: boolean }>>([
    { value: 'new', label: 'New' },
    { value: 'open', label: 'Open' },
    { value: 'save', label: 'Save', disabled: true },
    { value: 'close', label: 'Close' },
  ]);
  readonly lastActivated = signal<string | null>(null);
}

@Component({
  template: `
    <ul cngxMenu label="m" [typeaheadDebounce]="800">
      <li cngxMenuItem value="alpha">Alpha</li>
      <li cngxMenuItem value="beta">Beta</li>
      <li cngxMenuItem value="bravo">Bravo</li>
    </ul>
  `,
  imports: [CngxMenu, CngxMenuItem],
})
class MenuTypeaheadHost {}

@Component({
  template: `<ul cngxMenu label="Ids" [id]="id()"></ul>`,
  imports: [CngxMenu],
})
class MenuIdHost {
  readonly id = signal<string | null>('');
}

describe('CngxMenu id', () => {
  function render(id: string | null): { menu: CngxMenu; el: HTMLElement } {
    const fixture = TestBed.createComponent(MenuIdHost);
    fixture.componentInstance.id.set(id);
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(CngxMenu));
    return { menu: de.injector.get(CngxMenu), el: de.nativeElement as HTMLElement };
  }

  it.each(['', null])('falls back to the generated id for %j', (id) => {
    const { menu, el } = render(id);
    expect(menu.id()).toMatch(/^cngx-menu-/);
    expect(el.id).toBe(menu.id());
  });

  it('uses a bound id', () => {
    const { menu, el } = render('actions-menu');
    expect(menu.id()).toBe('actions-menu');
    expect(el.id).toBe('actions-menu');
  });
});

describe('CngxMenu', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [MenuHost] }));

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<MenuHost>>;
    menu: CngxMenu;
    hostEl: HTMLElement;
  } {
    const fixture = TestBed.createComponent(MenuHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxMenu));
    return {
      fixture,
      menu: el.injector.get(CngxMenu),
      hostEl: el.nativeElement as HTMLElement,
    };
  }

  it('sets role="menu" and aria-label', () => {
    const { hostEl } = setup();
    expect(hostEl.getAttribute('role')).toBe('menu');
    expect(hostEl.getAttribute('aria-label')).toBe('Actions');
  });

  it('menu items get role="menuitem" and stable ids', () => {
    const { fixture } = setup();
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItem))
      .map((d) => d.nativeElement as HTMLElement);
    expect(items).toHaveLength(4);
    items.forEach((el) => {
      expect(el.getAttribute('role')).toBe('menuitem');
      expect(el.id).toMatch(/^cngx-menu-item-/);
    });
  });

  it('ArrowDown highlights next non-disabled item', () => {
    const { fixture, menu, hostEl } = setup();
    menu.ad.highlightFirst();
    TestBed.flushEffects();
    hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(menu.ad.activeValue()).toBe('open');
    // 'save' is disabled -> next ArrowDown should skip to 'close'
    hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.flushEffects();
    expect(menu.ad.activeValue()).toBe('close');
  });

  it('Enter on highlighted item emits itemActivated', () => {
    const { fixture, menu, hostEl } = setup();
    const spy = vi.fn<(v: unknown) => void>();
    menu.itemActivated.subscribe(spy);
    menu.ad.highlightByValue('open');
    TestBed.flushEffects();
    fixture.detectChanges();
    hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    TestBed.flushEffects();
    expect(spy).toHaveBeenCalledWith('open');
    expect(fixture.componentInstance.lastActivated()).toBe('open');
  });

  it('click on menu item activates and emits', () => {
    const { fixture, menu } = setup();
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItem))
      .map((d) => d.nativeElement as HTMLElement);
    items[1].click();
    TestBed.flushEffects();
    expect(menu.ad.activeValue()).toBe('open');
    expect(fixture.componentInstance.lastActivated()).toBe('open');
  });

  it('click on disabled item does nothing', () => {
    const { fixture } = setup();
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItem))
      .map((d) => d.nativeElement as HTMLElement);
    items[2].click();
    TestBed.flushEffects();
    expect(fixture.componentInstance.lastActivated()).toBeNull();
  });

  it('click on disabled item announces itemDisabled to the live region', () => {
    // The menu announcer now delegates to the shared CngxLiveAnnouncer, which
    // writes to its polite span[aria-live] one frame later.
    vi.useFakeTimers();
    const live = TestBed.inject(CngxLiveAnnouncer);
    try {
      const { fixture } = setup();
      const items = fixture.debugElement
        .queryAll(By.directive(CngxMenuItem))
        .map((d) => d.nativeElement as HTMLElement);
      items[2].click();
      TestBed.flushEffects();
      vi.advanceTimersByTime(20);
      const region = document.querySelector('span[aria-live="polite"]');
      expect(region?.textContent).toBe('Item disabled');
    } finally {
      vi.useRealTimers();
      // ngOnDestroy removes the region and clears the cached handle, so the
      // shared root singleton is not left pointing at a detached node.
      live.ngOnDestroy();
    }
  });

  it('focus() moves DOM focus to the menu host when tabindex is non-negative', () => {
    const { menu, hostEl } = setup();
    const probe = document.createElement('button');
    probe.type = 'button';
    document.body.appendChild(probe);
    try {
      probe.focus();
      expect(document.activeElement).toBe(probe);
      menu.focus();
      expect(document.activeElement).toBe(hostEl);
    } finally {
      probe.remove();
    }
  });

  it('focus() warns in dev mode when host has tabindex < 0', () => {
    const { menu, hostEl } = setup();
    hostEl.setAttribute('tabindex', '-1');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      menu.focus();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(
        /^CNGX1027: \[cngxMenu\] focus\(\): host element has tabindex < 0; with tabindex="-1" focus\(\) still lands /,
      );
      // Warning is deduplicated per host element.
      menu.focus();
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('forwards [typeaheadDebounce] to the typeahead buffer window', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(MenuTypeaheadHost);
    try {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
      const de = fixture.debugElement.query(By.directive(CngxMenu));
      const menu = de.injector.get(CngxMenu);
      const hostEl = de.nativeElement as HTMLElement;
      const press = (key: string): void => {
        hostEl.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        TestBed.flushEffects();
      };
      expect(menu.ad.typeaheadDebounce()).toBe(800);

      press('b');
      expect(menu.ad.activeValue()).toBe('beta');
      vi.advanceTimersByTime(500);
      press('r');
      expect(menu.ad.activeValue()).toBe('bravo');

      vi.advanceTimersByTime(900);
      press('b');
      expect(menu.ad.activeValue()).toBe('beta');
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('tears down the AD bridge on directive destroy (no subscribe leak)', () => {
    const { fixture, menu } = setup();
    const spy = vi.fn<(v: unknown) => void>();
    menu.itemActivated.subscribe(spy);

    menu.ad.highlightByValue('open');
    menu.ad.activateCurrent();
    TestBed.flushEffects();
    expect(spy).toHaveBeenCalledWith('open');
    spy.mockClear();

    fixture.destroy();

    menu.ad.activated.emit('after-destroy');
    expect(spy).not.toHaveBeenCalled();
  });
});
