import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CngxMenuGroup } from '@cngx/common/interactive';
import { CNGX_ICON_CHECK, CNGX_ICON_DOT } from '@cngx/utils';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuFor } from './context-menu-for.directive';
import { CngxContextMenuItemCheckbox } from './context-menu-item-checkbox.component';
import { CngxContextMenuItemRadio } from './context-menu-item-radio.component';

@Component({
  template: `
    <cngx-context-menu ariaLabel="View">
      <cngx-context-menu-item-checkbox value="wrap" [(checked)]="wrap">
        Word wrap
      </cngx-context-menu-item-checkbox>
      <div cngxMenuGroup label="Density" [(selectedValue)]="density">
        <cngx-context-menu-item-radio value="cozy">Cozy</cngx-context-menu-item-radio>
        <cngx-context-menu-item-radio value="compact">Compact</cngx-context-menu-item-radio>
      </div>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuItemCheckbox, CngxContextMenuItemRadio, CngxMenuGroup],
})
class CheckableHost {
  readonly wrap = signal(false);
  readonly density = signal<string | undefined>(undefined);
}

describe('CngxContextMenuItemCheckbox / CngxContextMenuItemRadio', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CheckableHost>>;
  let host: CheckableHost;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CheckableHost] });
    fixture = TestBed.createComponent(CheckableHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    host = fixture.componentInstance;
  });

  function checkbox(): HTMLElement {
    return fixture.nativeElement.querySelector('[role="menuitemcheckbox"]');
  }

  function radios(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('[role="menuitemradio"]'));
  }

  it('toggles aria-checked and the two-way model on activation', () => {
    expect(checkbox().getAttribute('aria-checked')).toBe('false');

    checkbox().click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(checkbox().getAttribute('aria-checked')).toBe('true');
    expect(host.wrap()).toBe(true);

    checkbox().click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(checkbox().getAttribute('aria-checked')).toBe('false');
    expect(host.wrap()).toBe(false);
  });

  it('keeps radio selection mutually exclusive within the group', () => {
    const [cozy, compact] = radios();
    expect(cozy.getAttribute('aria-checked')).toBe('false');
    expect(compact.getAttribute('aria-checked')).toBe('false');

    cozy.click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(cozy.getAttribute('aria-checked')).toBe('true');
    expect(compact.getAttribute('aria-checked')).toBe('false');
    expect(host.density()).toBe('cozy');

    compact.click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(cozy.getAttribute('aria-checked')).toBe('false');
    expect(compact.getAttribute('aria-checked')).toBe('true');
    expect(host.density()).toBe('compact');
  });

  function indicatorPath(item: HTMLElement): string | null | undefined {
    return item.querySelector('.cngx-menu-item__check > svg.cngx-icon-svg path')?.getAttribute('d');
  }

  it('renders the checkbox tick from the shared icon only while checked', () => {
    expect(checkbox().querySelector('.cngx-menu-item__check')).not.toBeNull();
    expect(indicatorPath(checkbox())).toBeUndefined();

    checkbox().click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(indicatorPath(checkbox())).toBe(CNGX_ICON_CHECK.d);
  });

  it('renders the radio dot from the shared icon on the checked row only', () => {
    const [cozy, compact] = radios();
    cozy.click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(indicatorPath(cozy)).toBe(CNGX_ICON_DOT.d);
    expect(indicatorPath(compact)).toBeUndefined();
    expect(compact.querySelector('.cngx-menu-item__check')).not.toBeNull();
  });

  it('keeps the indicator gutter out of the accessibility tree', () => {
    checkbox().click();
    TestBed.flushEffects();
    fixture.detectChanges();
    const gutter = checkbox().querySelector('.cngx-menu-item__check');
    expect(gutter?.getAttribute('aria-hidden')).toBe('true');
    expect(checkbox().textContent?.trim()).toBe('Word wrap');
  });
});

@Component({
  template: `
    <div class="target" tabindex="0" [cngxContextMenuFor]="menu">Editor</div>
    <cngx-context-menu ariaLabel="View" #menu="cngxContextMenu">
      <cngx-context-menu-item-checkbox value="wrap" [(checked)]="wrap">
        Word wrap
      </cngx-context-menu-item-checkbox>
      <div cngxMenuGroup label="Density" [(selectedValue)]="density">
        <cngx-context-menu-item-radio value="cozy">Cozy</cngx-context-menu-item-radio>
        <cngx-context-menu-item-radio value="compact">Compact</cngx-context-menu-item-radio>
      </div>
    </cngx-context-menu>
  `,
  imports: [
    CngxContextMenu,
    CngxContextMenuFor,
    CngxContextMenuItemCheckbox,
    CngxContextMenuItemRadio,
    CngxMenuGroup,
  ],
})
class TriggeredCheckableHost {
  readonly wrap = signal(false);
  readonly density = signal<string | undefined>(undefined);
}

describe('checkable context-menu items under the activation routing', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<TriggeredCheckableHost>>;
  let host: TriggeredCheckableHost;
  let panel: CngxContextMenu;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TriggeredCheckableHost] });
    fixture = TestBed.createComponent(TriggeredCheckableHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    host = fixture.componentInstance;
    panel = fixture.debugElement.children
      .map((d) => d.componentInstance as unknown)
      .find((c): c is CngxContextMenu => c instanceof CngxContextMenu) as CngxContextMenu;
  });

  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function settle(): void {
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  async function open(): Promise<HTMLElement> {
    const target = fixture.nativeElement.querySelector('.target') as HTMLElement;
    target.focus();
    target.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }),
    );
    settle();
    await Promise.resolve();
    await Promise.resolve();
    return document.activeElement as HTMLElement;
  }

  function press(el: HTMLElement, key: string): void {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    settle();
  }

  it('click and Space toggle the checkbox and keep the menu open', async () => {
    const menuEl = await open();
    (fixture.nativeElement.querySelector('[role="menuitemcheckbox"]') as HTMLElement).click();
    settle();
    expect(host.wrap()).toBe(true);
    expect(panel.popover.isVisible()).toBe(true);

    press(menuEl, ' ');
    expect(host.wrap()).toBe(false);
    expect(panel.popover.isVisible()).toBe(true);
  });

  it('Enter toggles the checkbox and closes the menu', async () => {
    const menuEl = await open();
    press(menuEl, 'Enter');
    expect(host.wrap()).toBe(true);
    expect(panel.popover.isVisible()).toBe(false);
  });

  it('a radio stays open on click and Space and closes on Enter', async () => {
    const menuEl = await open();
    const [cozy] = Array.from(
      fixture.nativeElement.querySelectorAll('[role="menuitemradio"]') as NodeListOf<HTMLElement>,
    );
    cozy.click();
    settle();
    expect(host.density()).toBe('cozy');
    expect(panel.popover.isVisible()).toBe(true);

    press(menuEl, 'ArrowDown');
    press(menuEl, ' ');
    expect(host.density()).toBe('compact');
    expect(panel.popover.isVisible()).toBe(true);

    press(menuEl, 'ArrowUp');
    press(menuEl, 'Enter');
    expect(host.density()).toBe('cozy');
    expect(panel.popover.isVisible()).toBe(false);
  });
});
