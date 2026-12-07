import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CNGX_SUBMENU_TRY_FALLBACKS } from '@cngx/common/interactive';
import { CNGX_ICON_CHEVRON_RIGHT } from '@cngx/utils';

import { CngxContextMenu } from './context-menu.component';
import { CngxContextMenuContent } from './context-menu-content.directive';
import { CngxContextMenuFor } from './context-menu-for.directive';
import { CngxContextMenuItem } from './context-menu-item.component';

interface Row {
  readonly id: number;
  readonly name: string;
}

@Component({
  template: `
    <div class="target" tabindex="0" [cngxContextMenuFor]="parent" [cngxContextMenuData]="row()">
      Right-click
    </div>

    <cngx-context-menu ariaLabel="Row actions" #parent="cngxContextMenu">
      <cngx-context-menu-item value="export" [submenu]="sub">Export</cngx-context-menu-item>
    </cngx-context-menu>

    <cngx-context-menu ariaLabel="Export as" #sub="cngxContextMenu">
      <ng-template cngxContextMenuContent>
        <cngx-context-menu-item value="pdf">PDF</cngx-context-menu-item>
      </ng-template>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor, CngxContextMenuItem, CngxContextMenuContent],
})
class SubmenuHost {
  readonly row = signal<Row>({ id: 1, name: 'Alpha' });
}

function rightClick(el: HTMLElement): void {
  el.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 40 }),
  );
}

function arrow(el: HTMLElement, key: string): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

describe('CngxContextMenuItem submenu wiring', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<SubmenuHost>>;
  let parent: CngxContextMenu<Row>;
  let sub: CngxContextMenu<Row>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SubmenuHost] });
    fixture = TestBed.createComponent(SubmenuHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const panels = fixture.debugElement.queryAll(By.directive(CngxContextMenu));
    parent = panels[0].componentInstance as CngxContextMenu<Row>;
    sub = panels[1].componentInstance as CngxContextMenu<Row>;
  });

  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function parentEl(): HTMLElement {
    return fixture.debugElement.queryAll(By.directive(CngxContextMenu))[0].nativeElement;
  }

  function openParent(): void {
    rightClick(fixture.nativeElement.querySelector('.target'));
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  it('marks the submenu item with aria-haspopup and a caret', () => {
    const item = fixture.nativeElement.querySelector('[role="menuitem"]') as HTMLElement;
    expect(item.getAttribute('aria-haspopup')).toBe('menu');
    const caret = item.querySelector('.cngx-menu-item__suffix > svg.cngx-icon-svg');
    expect(caret?.getAttribute('aria-hidden')).toBe('true');
    expect(caret?.querySelector('path')?.getAttribute('d')).toBe(CNGX_ICON_CHEVRON_RIGHT.d);
  });

  it('ArrowRight opens the nested panel non-exclusively and mirrors the parent row context', () => {
    openParent();
    expect(parent.popover.isVisible()).toBe(true);
    expect(parent.context()).toEqual({ id: 1, name: 'Alpha' });

    arrow(parentEl(), 'ArrowRight');
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(sub.popover.isVisible()).toBe(true);
    expect(parent.popover.isVisible()).toBe(true);
    expect(sub.context()).toEqual({ id: 1, name: 'Alpha' });
  });

  it('flanks the submenu at the inline-end (right-start) with the submenu flip chain', () => {
    openParent();
    arrow(parentEl(), 'ArrowRight');
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(sub.popover.isVisible()).toBe(true);
    // A submenu opens beside its parent, not below it: the item installs the
    // inline-end placement + flip fallbacks via the popover override seam,
    // overriding the panel popover's default placement="bottom".
    expect(sub.popover.placementOverride()).toBe('right-start');
    expect(sub.popover.positionTryFallbacksOverride()).toEqual([...CNGX_SUBMENU_TRY_FALLBACKS]);
  });

  it('ArrowLeft closes the nested panel and leaves the parent open', () => {
    openParent();
    arrow(parentEl(), 'ArrowRight');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(sub.popover.isVisible()).toBe(true);

    arrow(parentEl(), 'ArrowLeft');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(sub.popover.isVisible()).toBe(false);
    expect(parent.popover.isVisible()).toBe(true);
  });
});

@Component({
  template: `
    <div class="target" tabindex="0" [cngxContextMenuFor]="l1">Right-click</div>
    <cngx-context-menu ariaLabel="Level 1" #l1="cngxContextMenu" style="transition: none">
      <cngx-context-menu-item value="export" [submenu]="l2">Export</cngx-context-menu-item>
    </cngx-context-menu>
    <cngx-context-menu ariaLabel="Level 2" #l2="cngxContextMenu" style="transition: none">
      <cngx-context-menu-item value="image" [submenu]="l3">Image</cngx-context-menu-item>
      <cngx-context-menu-item value="pdf">PDF</cngx-context-menu-item>
      <cngx-context-menu-item value="csv">CSV</cngx-context-menu-item>
    </cngx-context-menu>
    <cngx-context-menu ariaLabel="Level 3" #l3="cngxContextMenu" style="transition: none">
      <cngx-context-menu-item value="png">PNG</cngx-context-menu-item>
    </cngx-context-menu>
  `,
  imports: [CngxContextMenu, CngxContextMenuFor, CngxContextMenuItem],
})
class ThreeLevelHost {}

describe('CngxContextMenu focused submenu panels', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<ThreeLevelHost>>;
  let panels: CngxContextMenu[];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ThreeLevelHost] });
    fixture = TestBed.createComponent(ThreeLevelHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    panels = fixture.debugElement
      .queryAll(By.directive(CngxContextMenu))
      .map((d) => d.componentInstance as CngxContextMenu);
  });

  afterEach(() => {
    document.body
      .querySelectorAll('.cngx-context-menu-anchor, .cngx-menu-announcer')
      .forEach((el) => el.remove());
  });

  function press(key: string): void {
    arrow(document.activeElement as HTMLElement, key);
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  async function openTwoLevels(): Promise<void> {
    const target = fixture.nativeElement.querySelector('.target') as HTMLElement;
    target.focus();
    rightClick(target);
    TestBed.flushEffects();
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    press('ArrowRight');
    expect(panels[1].popover.isVisible()).toBe(true);
    expect(panels[1].menuHost.contains(document.activeElement)).toBe(true);
  }

  it('ArrowLeft in the focused level-3 panel pops exactly one level', async () => {
    await openTwoLevels();
    press('ArrowRight');
    expect(panels[2].popover.isVisible()).toBe(true);
    expect(panels[2].menuHost.contains(document.activeElement)).toBe(true);

    press('ArrowLeft');
    expect(panels[2].popover.isVisible()).toBe(false);
    expect(panels[1].popover.isVisible()).toBe(true);
    expect(panels[0].popover.isVisible()).toBe(true);
    expect(panels[1].menuHost.contains(document.activeElement)).toBe(true);
  });

  it('ArrowDown in the focused level-2 panel moves its highlight by one', async () => {
    await openTwoLevels();
    const ad = panels[1].menuHost.ad;
    const first = ad.activeId();
    press('ArrowDown');
    const ids = ad.resolvedItems().map((it) => it.id);
    expect(ids.indexOf(ad.activeId() ?? '')).toBe(ids.indexOf(first ?? '') + 1);
  });
});
