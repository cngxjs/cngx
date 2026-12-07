import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuDivider } from './context-menu-divider.component';
import { CngxContextMenuFor } from './context-menu-for.directive';
import { CngxContextMenuItem } from './context-menu-item.component';
import { CngxContextMenuItemCheckbox } from './context-menu-item-checkbox.component';

@Component({
  template: `
    <cngx-context-menu ariaLabel="Actions" #menu="cngxContextMenu">
      <cngx-context-menu-item value="copy" (select)="log('copy')">Copy</cngx-context-menu-item>
      <button cngxContextMenuItem value="paste" (select)="log('paste')">Paste</button>
      <cngx-context-menu-divider />
      <cngx-context-menu-item value="delete" [disabled]="locked()" (select)="log('delete')">
        Delete
      </cngx-context-menu-item>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuItem, CngxContextMenuDivider],
})
class ItemsHost {
  readonly locked = signal(true);
  readonly fired: string[] = [];
  log(action: string): void {
    this.fired.push(action);
  }
}

describe('CngxContextMenuItem / CngxContextMenuDivider', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<ItemsHost>>;
  let host: ItemsHost;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ItemsHost] });
    fixture = TestBed.createComponent(ItemsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    host = fixture.componentInstance;
  });

  function panel(): CngxContextMenu {
    return fixture.debugElement.query(By.directive(CngxContextMenu)).componentInstance;
  }

  function items(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('[role="menuitem"]'));
  }

  it('registers both selector forms with the surrounding active-descendant', () => {
    expect(items()).toHaveLength(3);
    expect(panel().menuHost.ad.resolvedItems()).toHaveLength(3);
  });

  it('renders the divider as a role=separator, skipped by navigation', () => {
    const separators = fixture.nativeElement.querySelectorAll('[role="separator"]');
    expect(separators).toHaveLength(1);
  });

  it('fires select on click for the element form', () => {
    items()[0].click();
    TestBed.flushEffects();
    expect(host.fired).toContain('copy');
    expect(host.fired).not.toContain('paste');
  });

  it('fires select on click for the button-attribute form', () => {
    items()[1].click();
    TestBed.flushEffects();
    expect(host.fired).toEqual(['paste']);
  });

  it('fires select on Enter for the highlighted item', () => {
    panel().menuHost.ad.highlightFirst();
    TestBed.flushEffects();
    const menuHostEl = fixture.debugElement.query(By.directive(CngxContextMenu))
      .nativeElement as HTMLElement;
    menuHostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    TestBed.flushEffects();
    expect(host.fired).toEqual(['copy']);
  });

  it('forwards disabled to the brain and suppresses activation', () => {
    const deleteItem = items()[2];
    expect(deleteItem.getAttribute('aria-disabled')).toBe('true');

    deleteItem.click();
    TestBed.flushEffects();
    expect(host.fired).not.toContain('delete');

    host.locked.set(false);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(deleteItem.getAttribute('aria-disabled')).toBeNull();

    deleteItem.click();
    TestBed.flushEffects();
    expect(host.fired).toContain('delete');
  });
});

interface Row {
  readonly id: number;
}

@Component({
  template: `
    <div class="target" tabindex="0" [cngxContextMenuFor]="menu" [cngxContextMenuData]="row">
      Row
    </div>
    <cngx-context-menu ariaLabel="Actions" #menu="cngxContextMenu" style="transition: none">
      <cngx-context-menu-item value="copy" (select)="log('copy', menu.context())">
        Copy
      </cngx-context-menu-item>
      <cngx-context-menu-item value="more" [submenu]="sub" (select)="log('more', menu.context())">
        More
      </cngx-context-menu-item>
      <cngx-context-menu-item value="delete" [disabled]="locked()" (select)="log('delete', null)">
        Delete
      </cngx-context-menu-item>
    </cngx-context-menu>
    <cngx-context-menu ariaLabel="More" #sub="cngxContextMenu" style="transition: none">
      <cngx-context-menu-item value="rename" (select)="log('rename', sub.context())">
        Rename
      </cngx-context-menu-item>
      <cngx-context-menu-item-checkbox value="wrap" [(checked)]="wrap">
        Wrap
      </cngx-context-menu-item-checkbox>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor, CngxContextMenuItem, CngxContextMenuItemCheckbox],
})
class RoutedItemsHost {
  readonly row: Row = { id: 7 };
  readonly locked = signal(false);
  readonly wrap = signal(false);
  readonly fired: Array<{ action: string; context: unknown }> = [];
  log(action: string, context: unknown): void {
    this.fired.push({ action, context });
  }
}

describe('CngxContextMenuItem select under the activation routing (no close transition)', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<RoutedItemsHost>>;
  let host: RoutedItemsHost;
  let root: CngxContextMenu;
  let sub: CngxContextMenu;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RoutedItemsHost] });
    fixture = TestBed.createComponent(RoutedItemsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    host = fixture.componentInstance;
    [root, sub] = fixture.debugElement
      .queryAll(By.directive(CngxContextMenu))
      .map((d) => d.componentInstance as CngxContextMenu);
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
    const menuEl = document.activeElement as HTMLElement;
    expect(menuEl.getAttribute('role')).toBe('menu');
    return menuEl;
  }

  function press(el: HTMLElement, key: string): void {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    settle();
  }

  function item(text: string): HTMLElement {
    const found = Array.from(
      fixture.nativeElement.querySelectorAll('[role^="menuitem"]') as NodeListOf<HTMLElement>,
    ).find((el) => (el.textContent ?? '').includes(text));
    if (!found) {
      throw new Error(`no item "${text}"`);
    }
    return found;
  }

  it('a leaf click emits select once with the open context, then closes', async () => {
    await open();
    item('Copy').click();
    settle();
    expect(host.fired).toEqual([{ action: 'copy', context: { id: 7 } }]);
    expect(root.popover.isVisible()).toBe(false);
  });

  it('a leaf Enter emits select once with the open context, then closes', async () => {
    const menuEl = await open();
    press(menuEl, 'Enter');
    expect(host.fired).toEqual([{ action: 'copy', context: { id: 7 } }]);
    expect(root.popover.isVisible()).toBe(false);
  });

  it('a submenu parent emits no select and opens the submenu', async () => {
    const menuEl = await open();
    press(menuEl, 'ArrowDown');
    press(menuEl, 'Enter');
    expect(host.fired).toEqual([]);
    expect(sub.popover.isVisible()).toBe(true);
    expect(root.popover.isVisible()).toBe(true);
  });

  // Under the AD default `skipDisabled` the highlight drops when the item turns
  // disabled, so Enter has no active item; the core's own disabled gate (the
  // `skipDisabled` off case) is covered in `menu-item-core.spec.ts`.
  it('a leaf disabled while highlighted loses the highlight and emits no select on Enter', async () => {
    const menuEl = await open();
    press(menuEl, 'End');
    expect(root.menuHost.ad.activeId()).toBe(item('Delete').id);
    host.locked.set(true);
    settle();
    expect(root.menuHost.ad.activeId()).toBeNull();
    press(menuEl, 'Enter');
    expect(host.fired).toEqual([]);
  });

  it('Enter on a leaf of an open submenu, focus in the submenu, emits once and closes the chain', async () => {
    const menuEl = await open();
    press(menuEl, 'ArrowDown');
    press(menuEl, 'ArrowRight');
    expect(sub.popover.isVisible()).toBe(true);
    const subEl = document.activeElement as HTMLElement;
    expect(subEl).not.toBe(menuEl);
    expect(sub.menuHost.contains(subEl)).toBe(true);
    press(subEl, 'Enter');
    expect(host.fired).toEqual([{ action: 'rename', context: { id: 7 } }]);
    expect(sub.popover.isVisible()).toBe(false);
    expect(root.popover.isVisible()).toBe(false);
  });

  it('Enter on a checkbox in an open submenu toggles it exactly once', async () => {
    const menuEl = await open();
    press(menuEl, 'ArrowDown');
    press(menuEl, 'ArrowRight');
    const subEl = document.activeElement as HTMLElement;
    press(subEl, 'ArrowDown');
    expect(sub.menuHost.ad.activeId()).toBe(item('Wrap').id);
    press(subEl, 'Enter');
    expect(host.wrap()).toBe(true);
    expect(root.popover.isVisible()).toBe(false);
  });

  // Keydown on the submenu panel: its own AD handles Space first, then the
  // event bubbles through `CngxContextMenu.handleKeydown`; a second dispatch
  // would toggle back within one press.
  it('Space on the submenu panel toggles its checkbox exactly once and keeps both open', async () => {
    const menuEl = await open();
    press(menuEl, 'ArrowDown');
    press(menuEl, 'ArrowRight');
    const subEl = item('Wrap').closest<HTMLElement>('[role="menu"]');
    expect(subEl).not.toBe(menuEl);
    expect(document.activeElement).toBe(subEl);
    press(subEl!, 'ArrowDown');
    expect(sub.menuHost.ad.activeId()).toBe(item('Wrap').id);

    press(subEl!, ' ');
    expect(host.wrap()).toBe(true);
    expect(sub.popover.isVisible()).toBe(true);
    expect(root.popover.isVisible()).toBe(true);

    press(subEl!, ' ');
    expect(host.wrap()).toBe(false);
  });
});
