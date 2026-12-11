import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';

import { CngxMenuGroup } from './menu-group.directive';
import { CngxMenuItemCheckbox } from './menu-item-checkbox.directive';
import { CngxMenuItemRadio } from './menu-item-radio.directive';
import { CngxMenuTrigger } from './menu-trigger.directive';
import { CngxMenu } from './menu.directive';

function pressKey(el: Element, key: string): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  TestBed.flushEffects();
}

@Component({
  template: `
    <ul cngxMenu [label]="'View'" tabindex="0">
      <li cngxMenuItemCheckbox value="bold" [(checked)]="bold">Bold</li>
      <li cngxMenuItemCheckbox value="italic" [(checked)]="italic">Italic</li>
    </ul>
  `,
  imports: [CngxMenu, CngxMenuItemCheckbox],
})
class CheckboxHost {
  readonly bold = signal(false);
  readonly italic = signal(true);
}

describe('CngxMenuItemCheckbox', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [CheckboxHost] }));

  it('sets role=menuitemcheckbox and aria-checked', () => {
    const fixture = TestBed.createComponent(CheckboxHost);
    fixture.detectChanges();
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemCheckbox))
      .map((d) => d.nativeElement as HTMLElement);
    expect(items[0].getAttribute('role')).toBe('menuitemcheckbox');
    expect(items[0].getAttribute('aria-checked')).toBe('false');
    expect(items[1].getAttribute('aria-checked')).toBe('true');
  });

  it('sets aria-disabled only while disabled', () => {
    @Component({
      template: `
        <ul cngxMenu [label]="'View'" tabindex="0">
          <li cngxMenuItemCheckbox value="bold" [disabled]="off()">Bold</li>
        </ul>
      `,
      imports: [CngxMenu, CngxMenuItemCheckbox],
    })
    class DisabledCheckboxHost {
      readonly off = signal(false);
    }

    const fixture = TestBed.createComponent(DisabledCheckboxHost);
    fixture.detectChanges();
    const item = fixture.debugElement.query(By.directive(CngxMenuItemCheckbox))
      .nativeElement as HTMLElement;
    expect(item.hasAttribute('aria-disabled')).toBe(false);

    fixture.componentInstance.off.set(true);
    fixture.detectChanges();
    expect(item.getAttribute('aria-disabled')).toBe('true');
  });

  it('click toggles checked state', () => {
    const fixture = TestBed.createComponent(CheckboxHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemCheckbox))
      .map((d) => d.nativeElement as HTMLElement);
    items[0].click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(fixture.componentInstance.bold()).toBe(true);
    expect(items[0].getAttribute('aria-checked')).toBe('true');
  });

  it('Enter and Space on the highlighted checkbox toggle checked and aria-checked', () => {
    const fixture = TestBed.createComponent(CheckboxHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const menuDe = fixture.debugElement.query(By.directive(CngxMenu));
    const menuEl = menuDe.nativeElement as HTMLElement;
    const items = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemCheckbox))
      .map((d) => d.nativeElement as HTMLElement);
    menuDe.injector.get(CngxMenu).ad.highlightByIndex(1);
    pressKey(menuEl, 'Enter');
    fixture.detectChanges();
    expect(fixture.componentInstance.italic()).toBe(false);
    expect(items[1].getAttribute('aria-checked')).toBe('false');
    pressKey(menuEl, ' ');
    fixture.detectChanges();
    expect(fixture.componentInstance.italic()).toBe(true);
    expect(items[1].getAttribute('aria-checked')).toBe('true');
  });
});

@Component({
  template: `
    <button type="button" [cngxMenuTrigger]="menu" [popover]="pop" [cngxPopoverTrigger]="pop">
      Format
    </button>
    <div cngxPopover #pop="cngxPopover">
      <ul cngxMenu [label]="'Format'" tabindex="0" #menu="cngxMenu">
        <li cngxMenuItemCheckbox value="bold" [(checked)]="bold">Bold</li>
        <div cngxMenuGroup [label]="'Alignment'" name="align">
          <li cngxMenuItemRadio value="left">Left</li>
          <li cngxMenuItemRadio value="right">Right</li>
        </div>
      </ul>
    </div>
  `,
  imports: [
    CngxMenu,
    CngxMenuGroup,
    CngxMenuItemCheckbox,
    CngxMenuItemRadio,
    CngxMenuTrigger,
    CngxPopover,
    CngxPopoverTrigger,
  ],
})
class TriggeredCheckableHost {
  readonly bold = signal(false);
}

describe('checkable menu items under CngxMenuTrigger', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [TriggeredCheckableHost] }));

  function setupTriggered() {
    const fixture = TestBed.createComponent(TriggeredCheckableHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const menuDe = fixture.debugElement.query(By.directive(CngxMenu));
    const popover = fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover);
    const triggerEl = fixture.debugElement.query(By.directive(CngxMenuTrigger))
      .nativeElement as HTMLElement;
    return { fixture, menu: menuDe.injector.get(CngxMenu), popover, triggerEl };
  }

  it('Enter on the highlighted checkbox toggles it', () => {
    const { fixture, menu, popover, triggerEl } = setupTriggered();
    popover.show();
    TestBed.flushEffects();
    menu.ad.highlightByIndex(0);
    pressKey(triggerEl, 'Enter');
    fixture.detectChanges();
    expect(fixture.componentInstance.bold()).toBe(true);
  });

  it('Space on the highlighted checkbox toggles it', () => {
    const { fixture, menu, popover, triggerEl } = setupTriggered();
    popover.show();
    TestBed.flushEffects();
    menu.ad.highlightByIndex(0);
    pressKey(triggerEl, ' ');
    fixture.detectChanges();
    expect(fixture.componentInstance.bold()).toBe(true);
  });

  it('Enter and Space on a highlighted radio select it', () => {
    const { fixture, menu, popover, triggerEl } = setupTriggered();
    const radios = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemRadio))
      .map((d) => d.nativeElement as HTMLElement);
    popover.show();
    TestBed.flushEffects();
    menu.ad.highlightByIndex(2);
    pressKey(triggerEl, 'Enter');
    fixture.detectChanges();
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    popover.show();
    TestBed.flushEffects();
    menu.ad.highlightByIndex(1);
    pressKey(triggerEl, ' ');
    fixture.detectChanges();
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios[1].getAttribute('aria-checked')).toBe('false');
  });
});

@Component({
  template: `
    <ul cngxMenu [label]="'Alignment'" tabindex="0">
      <div cngxMenuGroup [label]="'Alignment'" name="align">
        <li cngxMenuItemRadio value="left">Left</li>
        <li cngxMenuItemRadio value="center">Center</li>
        <li cngxMenuItemRadio value="right">Right</li>
      </div>
    </ul>
  `,
  imports: [CngxMenu, CngxMenuGroup, CngxMenuItemRadio],
})
class RadioHost {}

describe('CngxMenuItemRadio', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RadioHost] }));

  it('renders group role and menuitemradio ARIA', () => {
    const fixture = TestBed.createComponent(RadioHost);
    fixture.detectChanges();
    const group = fixture.debugElement.query(By.directive(CngxMenuGroup)).nativeElement as HTMLElement;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Alignment');
    const radios = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemRadio))
      .map((d) => d.nativeElement as HTMLElement);
    expect(radios).toHaveLength(3);
    radios.forEach((el) => {
      expect(el.getAttribute('role')).toBe('menuitemradio');
      expect(el.getAttribute('aria-checked')).toBe('false');
    });
  });

  it('Enter and Space on the highlighted radio select it', () => {
    const fixture = TestBed.createComponent(RadioHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const menuDe = fixture.debugElement.query(By.directive(CngxMenu));
    const menuEl = menuDe.nativeElement as HTMLElement;
    const radios = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemRadio))
      .map((d) => d.nativeElement as HTMLElement);
    const ad = menuDe.injector.get(CngxMenu).ad;
    ad.highlightByIndex(2);
    pressKey(menuEl, 'Enter');
    fixture.detectChanges();
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
    ad.highlightByIndex(0);
    pressKey(menuEl, ' ');
    fixture.detectChanges();
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios[2].getAttribute('aria-checked')).toBe('false');
  });

  it('sets aria-disabled only while disabled', () => {
    @Component({
      template: `
        <ul cngxMenu [label]="'Alignment'" tabindex="0">
          <div cngxMenuGroup [label]="'Alignment'" name="align">
            <li cngxMenuItemRadio value="left" [disabled]="off()">Left</li>
          </div>
        </ul>
      `,
      imports: [CngxMenu, CngxMenuGroup, CngxMenuItemRadio],
    })
    class DisabledRadioHost {
      readonly off = signal(false);
    }

    const fixture = TestBed.createComponent(DisabledRadioHost);
    fixture.detectChanges();
    const radio = fixture.debugElement.query(By.directive(CngxMenuItemRadio))
      .nativeElement as HTMLElement;
    expect(radio.hasAttribute('aria-disabled')).toBe(false);

    fixture.componentInstance.off.set(true);
    fixture.detectChanges();
    expect(radio.getAttribute('aria-disabled')).toBe('true');
  });

  it('click on one radio selects it and deselects others', () => {
    const fixture = TestBed.createComponent(RadioHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const radios = fixture.debugElement
      .queryAll(By.directive(CngxMenuItemRadio))
      .map((d) => d.nativeElement as HTMLElement);
    radios[1].click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(radios[0].getAttribute('aria-checked')).toBe('false');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(radios[2].getAttribute('aria-checked')).toBe('false');
    radios[2].click();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(radios[1].getAttribute('aria-checked')).toBe('false');
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
  });
});

@Component({
  template: `
    <ul cngxMenu [label]="'View'" tabindex="0">
      <li cngxMenuItemRadio value="list">List</li>
    </ul>
  `,
  imports: [CngxMenu, CngxMenuItemRadio],
})
class UngroupedRadioHost {}

describe('CngxMenuItemRadio outside a group (CNGX1057)', () => {
  it('throws CNGX1057 without a surrounding [cngxMenuGroup]', () => {
    expect(() => TestBed.createComponent(UngroupedRadioHost).detectChanges()).toThrow(
      expect.objectContaining({
        name: 'CngxRuntimeError',
        code: 'CNGX1057',
        message: expect.stringMatching(
          /^CNGX1057: \[cngxMenuItemRadio\] must be placed inside an element with \[cngxMenuGroup\]\./,
        ),
      }),
    );
  });
});
