import { Component, computed, Directive, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideDirection } from '@cngx/core';

import {
  CNGX_ROVING_ANCHOR,
  CngxRovingItem,
  CngxRovingTabindex,
  type CngxRovingAnchor,
} from './roving-tabindex.directive';

@Component({
  template: `
    <div cngxRovingTabindex [orientation]="orientation()" [loop]="loop()" #rv="cngxRovingTabindex">
      <button cngxRovingItem>One</button>
      <button cngxRovingItem>Two</button>
      <button cngxRovingItem>Three</button>
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class TestHost {
  readonly orientation = signal<'horizontal' | 'vertical' | 'both'>('horizontal');
  readonly loop = signal(true);
}

describe('CngxRovingTabindex', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [TestHost] }));

  function setup() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = fixture.debugElement.queryAll(By.css('button'));
    return { fixture, container, dir, buttons };
  }

  function tabindex(el: { nativeElement: HTMLElement }): string {
    return el.nativeElement.getAttribute('tabindex') ?? '';
  }

  it('sets tabindex="0" on first item and "-1" on others', () => {
    const { buttons } = setup();
    expect(tabindex(buttons[0])).toBe('0');
    expect(tabindex(buttons[1])).toBe('-1');
    expect(tabindex(buttons[2])).toBe('-1');
  });

  it('moves focus forward on ArrowRight (horizontal)', () => {
    const { container, buttons, fixture } = setup();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('-1');
    expect(tabindex(buttons[1])).toBe('0');
  });

  it('moves focus backward on ArrowLeft (horizontal)', () => {
    const { container, dir, buttons, fixture } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[1])).toBe('0');
  });

  it('loops from last to first when loop=true', () => {
    const { container, dir, buttons, fixture } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('0');
  });

  it('does not loop when loop=false', () => {
    const { container, dir, buttons, fixture } = setup();
    fixture.componentInstance.loop.set(false);
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[2])).toBe('0');
  });

  it('Home jumps to first item', () => {
    const { container, dir, buttons, fixture } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'Home' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('0');
  });

  it('End jumps to last item', () => {
    const { container, buttons, fixture } = setup();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'End' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[2])).toBe('0');
  });

  it('ignores ArrowDown/ArrowUp in horizontal mode', () => {
    const { container, buttons, fixture } = setup();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('0');
  });

  it('responds to ArrowDown/ArrowUp in vertical mode', () => {
    const { container, buttons, fixture } = setup();
    fixture.componentInstance.orientation.set('vertical');
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[1])).toBe('0');
  });

  it('responds to all arrows in both mode', () => {
    const { container, buttons, fixture } = setup();
    fixture.componentInstance.orientation.set('both');
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[1])).toBe('0');
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('0');
  });

  describe('consumeNavigationKey() (#135)', () => {
    it('reads true after a navigation key moved focus, then resets to false', () => {
      const { container, dir } = setup();
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(dir.consumeNavigationKey()).toBe(true);
      expect(dir.consumeNavigationKey()).toBe(false);
    });

    it('stays false when no navigation key has fired', () => {
      const { dir } = setup();
      expect(dir.consumeNavigationKey()).toBe(false);
    });

    it('stays false when a navigation key did not move the active index', () => {
      // ArrowLeft at index 0 with loop=false: nextIndex === current, no focus move.
      const { container, dir, fixture } = setup();
      fixture.componentInstance.loop.set(false);
      fixture.detectChanges();
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(dir.consumeNavigationKey()).toBe(false);
    });
  });
});

@Component({
  template: `
    <div
      cngxRovingTabindex
      orientation="vertical"
      [virtualCount]="virtualCount()"
      #rv="cngxRovingTabindex"
    >
      @for (item of renderedItems(); track item.index) {
        <button cngxRovingItem [attr.data-cngx-recycle-index]="item.index">
          Item {{ item.index }}
        </button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class VirtualTestHost {
  readonly virtualCount = signal(100);
  readonly renderedItems = signal(Array.from({ length: 10 }, (_, i) => ({ index: i })));
}

describe('CngxRovingTabindex - virtual mode', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [VirtualTestHost] }));

  function setupVirtual() {
    const fixture = TestBed.createComponent(VirtualTestHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = () => fixture.debugElement.queryAll(By.css('button'));
    return { fixture, container, dir, buttons };
  }

  function tabindex(el: { nativeElement: HTMLElement }): string {
    return el.nativeElement.getAttribute('tabindex') ?? '';
  }

  it('sets tabindex by data-cngx-recycle-index, not array position', () => {
    const { buttons } = setupVirtual();
    // First item has data-cngx-recycle-index="0" and activeIndex defaults to 0
    expect(tabindex(buttons()[0])).toBe('0');
    expect(tabindex(buttons()[1])).toBe('-1');
  });

  it('navigates with ArrowDown using virtualCount bounds', () => {
    const { container, dir, fixture } = setupVirtual();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(1);
  });

  it('Home jumps to index 0 in virtual mode', () => {
    const { container, dir, fixture } = setupVirtual();
    dir.activeIndex.set(50);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'Home' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(0);
  });

  it('End jumps to virtualCount - 1 in virtual mode', () => {
    const { container, dir, fixture } = setupVirtual();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'End' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(99);
  });

  it('sets pendingFocus when target is not in the DOM', () => {
    const { container, dir, fixture } = setupVirtual();
    // Navigate to index 9 (last rendered item)
    dir.activeIndex.set(9);
    TestBed.flushEffects();
    fixture.detectChanges();
    // Arrow down → index 10, which is NOT in the DOM
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(10);
    expect(dir.pendingFocus()).toBe(10);
  });

  it('does not set pendingFocus when target is in the DOM', () => {
    const { container, dir, fixture } = setupVirtual();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(1);
    expect(dir.pendingFocus()).toBeNull();
  });

  it('clears pendingFocus via clearPendingFocus()', () => {
    const { container, dir, fixture } = setupVirtual();
    dir.activeIndex.set(9);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    expect(dir.pendingFocus()).toBe(10);
    dir.clearPendingFocus();
    expect(dir.pendingFocus()).toBeNull();
  });

  it('does not clamp activeIndex to contentChildren length in virtual mode', () => {
    const { dir, fixture } = setupVirtual();
    // 10 items in DOM, but virtualCount is 100 - activeIndex 50 should not be clamped
    dir.activeIndex.set(50);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(50);
  });

  it('loops in virtual mode when loop=true', () => {
    const { container, dir, fixture } = setupVirtual();
    dir.activeIndex.set(99);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(0);
  });
});

describe('CngxRovingTabindex under dir=rtl', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [provideDirection('rtl')],
    }),
  );

  function setup() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = fixture.debugElement.queryAll(By.css('button'));
    return { fixture, container, dir, buttons };
  }

  function tabindex(el: { nativeElement: HTMLElement }): string {
    return el.nativeElement.getAttribute('tabindex') ?? '';
  }

  it('moves focus backward on ArrowRight (horizontal reading order is reversed)', () => {
    const { container, dir, buttons, fixture } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[1])).toBe('0');
  });

  it('moves focus forward on ArrowLeft (horizontal reading order is reversed)', () => {
    const { container, buttons, fixture } = setup();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[0])).toBe('-1');
    expect(tabindex(buttons[1])).toBe('0');
  });

  it('leaves the vertical axis direction-invariant (ArrowDown still advances)', () => {
    const { container, buttons, fixture } = setup();
    fixture.componentInstance.orientation.set('vertical');
    fixture.detectChanges();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons[1])).toBe('0');
  });
});

/* --- Keyboard hygiene: modifiers, focusin, clamps ------------------------ */

@Component({
  template: `
    <div cngxRovingTabindex orientation="horizontal" #rv="cngxRovingTabindex">
      @for (item of items(); track item.label) {
        <button cngxRovingItem [cngxRovingItemDisabled]="item.disabled">
          {{ item.label }}
        </button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class DynamicHost {
  readonly items = signal<Array<{ label: string; disabled: boolean }>>([
    { label: 'One', disabled: false },
    { label: 'Two', disabled: false },
    { label: 'Three', disabled: false },
  ]);
}

describe('CngxRovingTabindex - keyboard hygiene', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [DynamicHost] }));

  function setup() {
    const fixture = TestBed.createComponent(DynamicHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = () => fixture.debugElement.queryAll(By.css('button'));
    return { fixture, container, dir, buttons };
  }

  function tabindex(el: { nativeElement: HTMLElement }): string {
    return el.nativeElement.getAttribute('tabindex') ?? '';
  }

  it('ignores arrow keys with ctrl/meta/alt held (browser shortcuts pass through)', () => {
    const { container, dir } = setup();
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', ...modifier });
      container.triggerEventHandler('keydown', event);
      TestBed.flushEffects();
      expect(dir.activeIndex()).toBe(0);
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it('follows real focus via focusin (pointer click moves the tab stop)', () => {
    const { fixture, dir, buttons } = setup();
    buttons()[2].nativeElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(2);
    expect(tabindex(buttons()[2])).toBe('0');
    expect(tabindex(buttons()[0])).toBe('-1');
  });

  it('falls back to the first enabled item when the initial target is disabled', () => {
    const { fixture, dir, buttons } = setup();
    fixture.componentInstance.items.set([
      { label: 'One', disabled: true },
      { label: 'Two', disabled: false },
      { label: 'Three', disabled: false },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(tabindex(buttons()[0])).toBe('-1');
    expect(tabindex(buttons()[1])).toBe('0');
    expect(dir.activeIndex()).toBe(1);
  });

  it('clamps the activeIndex model when the item list shrinks below it', () => {
    const { fixture, dir, buttons } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    fixture.componentInstance.items.set([
      { label: 'One', disabled: false },
      { label: 'Two', disabled: false },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.activeIndex()).toBe(1);
    expect(tabindex(buttons()[1])).toBe('0');
  });

  it('keeps the activeIndex model untouched while the list is empty', () => {
    const { fixture, dir } = setup();
    dir.activeIndex.set(2);
    TestBed.flushEffects();
    fixture.detectChanges();
    fixture.componentInstance.items.set([]);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(2);
  });
});

describe('CngxRovingTabindex - item identity', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [DynamicHost] }));

  function setup() {
    const fixture = TestBed.createComponent(DynamicHost);
    fixture.componentInstance.items.set(
      ['One', 'Two', 'Three', 'Four'].map((label) => ({ label, disabled: false })),
    );
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = () => fixture.debugElement.queryAll(By.css('button'));
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    return { fixture, container, dir, buttons, settle };
  }

  function label(el: { nativeElement: HTMLElement }): string {
    return el.nativeElement.textContent?.trim() ?? '';
  }

  it('keeps the tab stop on the active item when an item before it is removed', () => {
    const { fixture, container, dir, buttons, settle } = setup();
    dir.activeIndex.set(2);
    settle();
    fixture.componentInstance.items.update((items) => items.filter((i) => i.label !== 'One'));
    settle();

    expect(dir.activeIndex()).toBe(1);
    const stop = buttons().find((b) => b.nativeElement.getAttribute('tabindex') === '0');
    expect(stop && label(stop)).toBe('Three');

    container.triggerEventHandler(
      'keydown',
      new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }),
    );
    settle();
    expect(label(buttons()[dir.activeIndex()])).toBe('Four');
  });

  it('follows the active item through a reorder', () => {
    const { fixture, dir, buttons, settle } = setup();
    dir.activeIndex.set(0);
    settle();
    fixture.componentInstance.items.update((items) => [...items].reverse());
    settle();

    expect(dir.activeIndex()).toBe(3);
    expect(label(buttons()[3])).toBe('One');
    expect(buttons()[3].nativeElement.getAttribute('tabindex')).toBe('0');
  });
});

describe('CngxRovingTabindex - disabled items', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [DynamicHost] }));

  function setup(disabled: string[]) {
    const fixture = TestBed.createComponent(DynamicHost);
    fixture.componentInstance.items.set(
      ['One', 'Two', 'Three', 'Four'].map((label) => ({
        label,
        disabled: disabled.includes(label),
      })),
    );
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const key = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    return { dir, key };
  }

  it('skips a disabled item with the arrows in both directions', () => {
    const { dir, key } = setup(['Two']);
    key('ArrowRight');
    expect(dir.activeIndex()).toBe(2);
    key('ArrowLeft');
    expect(dir.activeIndex()).toBe(0);
  });

  it('lands Home and End on the first and last enabled item', () => {
    const { dir, key } = setup(['One', 'Four']);
    expect(dir.activeIndex()).toBe(1);
    key('End');
    expect(dir.activeIndex()).toBe(2);
    key('Home');
    expect(dir.activeIndex()).toBe(1);
  });

  it('wraps past disabled items at the ends when loop is on', () => {
    const { dir, key } = setup(['One']);
    dir.activeIndex.set(3);
    key('ArrowRight');
    expect(dir.activeIndex()).toBe(1);
  });
});

@Component({
  template: `
    <div cngxRovingTabindex orientation="horizontal" data-testid="toolbar">
      <button cngxRovingItem data-testid="bold">Bold</button>
      <input cngxRovingItem type="text" data-testid="text" />
      <input cngxRovingItem type="date" data-testid="date" />
      <div cngxRovingItem tabindex="-1" data-testid="group">
        <input type="range" data-testid="range" />
        <span role="slider" tabindex="0" aria-valuenow="1" data-testid="slider">Zoom</span>
      </div>
      <button cngxRovingItem data-testid="italic">Italic</button>
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class EditableToolbarHost {}

describe('CngxRovingTabindex - fields and nested widgets', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [EditableToolbarHost] }));

  function setup() {
    const fixture = TestBed.createComponent(EditableToolbarHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const root = fixture.nativeElement as HTMLElement;
    const byTestId = (id: string): HTMLElement =>
      root.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const press = (el: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      el.dispatchEvent(event);
      TestBed.flushEffects();
      fixture.detectChanges();
      return event;
    };
    return { dir, byTestId, press };
  }

  for (const field of ['text', 'date']) {
    it(`leaves the caret keys of a ${field} input item to the field`, () => {
      const { dir, byTestId, press } = setup();
      const index = field === 'text' ? 1 : 2;
      dir.activeIndex.set(index);
      for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
        expect(press(byTestId(field), key).defaultPrevented, key).toBe(false);
        expect(dir.activeIndex(), key).toBe(index);
      }
    });
  }

  for (const widget of ['range', 'slider']) {
    it(`leaves the arrows of a nested ${widget} to it`, () => {
      const { dir, byTestId, press } = setup();
      dir.activeIndex.set(3);
      expect(press(byTestId(widget), 'ArrowRight').defaultPrevented).toBe(false);
      expect(dir.activeIndex()).toBe(3);
    });
  }

  it('ignores the keys of an IME composition', () => {
    const { dir, byTestId, press } = setup();
    expect(press(byTestId('bold'), 'ArrowRight', { isComposing: true }).defaultPrevented).toBe(
      false,
    );
    expect(dir.activeIndex()).toBe(0);
  });

  it('leaves a key a nested composite already handled alone', () => {
    const { dir, byTestId } = setup();
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();
    byTestId('bold').dispatchEvent(event);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(0);
  });

  it('still navigates from a plain button item', () => {
    const { dir, byTestId, press } = setup();
    expect(press(byTestId('bold'), 'ArrowRight').defaultPrevented).toBe(true);
    expect(dir.activeIndex()).toBe(1);
  });
});

describe('CngxRovingTabindex - server render', () => {
  beforeEach(() => {
    // afterNextRender reads the ngServerMode global, not PLATFORM_ID.
    vi.stubGlobal('ngServerMode', true);
    TestBed.configureTestingModule({ imports: [TestHost] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('writes the tab stops without waiting for a browser render', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const buttons = fixture.debugElement.queryAll(By.css('button'));
    expect(buttons.map((b) => b.nativeElement.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
  });
});

describe('CngxRovingTabindex - virtual tab stop', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [VirtualTestHost] }));

  it('keeps one rendered item in the tab order while the active index is outside the window', () => {
    const fixture = TestBed.createComponent(VirtualTestHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxRovingTabindex))
      .injector.get(CngxRovingTabindex);
    dir.activeIndex.set(50);
    TestBed.flushEffects();
    fixture.detectChanges();

    const stops = fixture.debugElement
      .queryAll(By.css('button'))
      .filter((b) => b.nativeElement.getAttribute('tabindex') === '0');
    expect(stops.length).toBe(1);
    expect(stops[0].nativeElement.getAttribute('data-cngx-recycle-index')).toBe('9');
    expect(dir.activeIndex()).toBe(50);
  });
});

@Component({
  template: `
    <div cngxRovingTabindex [(activeIndex)]="index">
      @for (item of items; track item.label) {
        <button cngxRovingItem [cngxRovingItemDisabled]="item.disabled">{{ item.label }}</button>
      }
    </div>
    <span data-testid="bound">{{ index }}</span>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class TwoWayHost {
  index = 5;
  items = [
    { label: 'One', disabled: true },
    { label: 'Two', disabled: false },
  ];
}

describe('CngxRovingTabindex - two-way initial write-back', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [TwoWayHost] }));

  it.each([
    ['out of range', 5],
    ['on a disabled item', 0],
  ])('settles an initial index %s without a changed-after-checked error', (_, start) => {
    const fixture = TestBed.createComponent(TwoWayHost);
    fixture.componentInstance.index = start;
    expect(() => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    }).not.toThrow();
    expect(fixture.componentInstance.index).toBe(1);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="bound"]')?.textContent,
    ).toBe('1');
  });
});

@Directive({
  selector: '[testAnchor]',
  providers: [{ provide: CNGX_ROVING_ANCHOR, useExisting: TestAnchor }],
})
class TestAnchor implements CngxRovingAnchor {
  readonly rovingAnchor = input(false, { alias: 'testAnchor' });
}

@Component({
  template: `
    <div cngxRovingTabindex>
      @for (label of labels; track label; let i = $index) {
        <button
          cngxRovingItem
          [testAnchor]="anchor() === i"
          [cngxRovingItemDisabled]="disabled() === i"
        >
          {{ label }}
        </button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem, TestAnchor],
})
class AnchorHost {
  readonly labels = ['One', 'Two', 'Three'];
  readonly anchor = signal(-1);
  readonly disabled = signal(-1);
}

@Component({
  template: `
    <div cngxRovingTabindex orientation="vertical" [virtualCount]="20">
      @for (i of rendered; track i) {
        <button cngxRovingItem [attr.data-cngx-recycle-index]="i" [testAnchor]="i === 3">
          Item {{ i }}
        </button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem, TestAnchor],
})
class VirtualAnchorHost {
  readonly rendered = [0, 1, 2, 3, 4];
}

describe('CngxRovingTabindex - anchor item', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [AnchorHost, VirtualAnchorHost] }));

  const attached: HTMLElement[] = [];
  afterEach(() => attached.splice(0).forEach((el) => el.remove()));

  function setup(anchor = -1, disabled = -1) {
    const fixture = TestBed.createComponent(AnchorHost);
    attached.push(document.body.appendChild(fixture.nativeElement as HTMLElement));
    fixture.componentInstance.anchor.set(anchor);
    fixture.componentInstance.disabled.set(disabled);
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    settle();
    const container = fixture.debugElement.query(By.directive(CngxRovingTabindex));
    const dir = container.injector.get(CngxRovingTabindex);
    const buttons = fixture.debugElement
      .queryAll(By.css('button'))
      .map((b) => b.nativeElement as HTMLButtonElement);
    const stops = (): string => buttons.map((b) => b.getAttribute('tabindex')).join(',');
    const outside = document.createElement('button');
    const focusIn = (i: number): void => {
      buttons[i].focus();
      buttons[i].dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      settle();
    };
    const focusOut = (i: number, relatedTarget: EventTarget | null): void => {
      buttons[i].dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
      settle();
    };
    const moveAnchor = (i: number): void => {
      fixture.componentInstance.anchor.set(i);
      settle();
    };
    return { dir, buttons, stops, outside, focusIn, focusOut, moveAnchor };
  }

  it('leaves the tab stop on the active item without an anchor', () => {
    const { stops, dir } = setup();
    expect(stops()).toBe('0,-1,-1');
    expect(dir.activeIndex()).toBe(0);
  });

  it('puts the tab stop on the anchor without writing activeIndex', () => {
    const { stops, dir, moveAnchor } = setup(2);
    const changes = vi.fn();
    dir.activeIndex.subscribe(changes);
    expect(stops()).toBe('-1,-1,0');
    expect(dir.activeIndex()).toBe(0);
    moveAnchor(1);
    expect(stops()).toBe('-1,0,-1');
    expect(dir.activeIndex()).toBe(0);
    expect(changes).not.toHaveBeenCalled();
  });

  it('moves activeIndex to the anchor when Tab lands on it', () => {
    const { dir, focusIn } = setup(2);
    focusIn(2);
    expect(dir.activeIndex()).toBe(2);
  });

  it('ignores the anchor while focus is inside and hands the stop back on leaving', () => {
    const { stops, focusIn, focusOut, moveAnchor, outside } = setup();
    focusIn(0);
    moveAnchor(2);
    expect(stops()).toBe('0,-1,-1');
    focusOut(0, outside);
    expect(stops()).toBe('-1,-1,0');
  });

  it('keeps the stop when focus moves to another item inside the group', () => {
    const { stops, focusIn, focusOut, moveAnchor, buttons } = setup();
    focusIn(0);
    moveAnchor(2);
    focusOut(0, buttons[1]);
    expect(stops()).toBe('0,-1,-1');
  });

  it('falls back to the first enabled item when the anchor item is disabled', () => {
    const { stops } = setup(2, 2);
    expect(stops()).toBe('0,-1,-1');
  });

  it('returns the stop to the focused item after a window blur and refocus', () => {
    const { stops, dir, focusIn, focusOut } = setup(2);
    focusIn(0);
    expect(stops()).toBe('0,-1,-1');
    focusOut(0, null);
    expect(stops()).toBe('-1,-1,0');
    focusIn(0);
    expect(stops()).toBe('0,-1,-1');
    expect(dir.activeIndex()).toBe(0);
  });

  it('ignores an anchor in virtual mode', () => {
    const fixture = TestBed.createComponent(VirtualAnchorHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const stops = fixture.debugElement
      .queryAll(By.css('button'))
      .map((b) => (b.nativeElement as HTMLElement).getAttribute('tabindex'))
      .join(',');
    expect(stops).toBe('0,-1,-1,-1,-1');
  });
});

@Directive({
  selector: '[requiredAnchor]',
  providers: [{ provide: CNGX_ROVING_ANCHOR, useExisting: RequiredAnchor }],
})
class RequiredAnchor implements CngxRovingAnchor {
  readonly checked = input.required<boolean>({ alias: 'requiredAnchor' });
  readonly rovingAnchor = computed(() => this.checked());
}

@Component({
  template: `
    <div cngxRovingTabindex>
      @for (label of labels(); track label; let i = $index) {
        <button cngxRovingItem [requiredAnchor]="i === 2">{{ label }}</button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem, RequiredAnchor],
})
class RequiredAnchorHost {
  readonly labels = signal(['One', 'Two', 'Three']);
}

describe('CngxRovingTabindex - anchor from a required input', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RequiredAnchorHost] }));

  function settle(fixture: { detectChanges(): void }): void {
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  function stops(fixture: { nativeElement: HTMLElement }): string {
    return Array.from(fixture.nativeElement.querySelectorAll('button'))
      .map((b) => b.getAttribute('tabindex'))
      .join(',');
  }

  it('reads the anchor only after the item inputs are bound (items in @for)', () => {
    const fixture = TestBed.createComponent(RequiredAnchorHost);
    expect(() => settle(fixture)).not.toThrow();
    expect(stops(fixture)).toBe('-1,-1,0');
  });

  it('reads the anchor of an item added later only after its inputs are bound', () => {
    const fixture = TestBed.createComponent(RequiredAnchorHost);
    settle(fixture);
    fixture.componentInstance.labels.set(['Zero', 'One', 'Two', 'Three']);
    expect(() => settle(fixture)).not.toThrow();
    expect(stops(fixture)).toBe('-1,-1,0,-1');
  });
});

@Component({
  template: `
    <div cngxRovingTabindex>
      @for (label of labels(); track label) {
        <button cngxRovingItem [testAnchor]="label === anchor()">{{ label }}</button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem, TestAnchor],
})
class RemovableAnchorHost {
  readonly labels = signal(['One', 'Two', 'Three']);
  readonly anchor = signal('Three');
}

describe('CngxRovingTabindex - anchor after the focused item is removed', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RemovableAnchorHost] }));

  it('moves focus to the successor when the focused item is removed without a focusout', async () => {
    const fixture = TestBed.createComponent(RemovableAnchorHost);
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    try {
      settle();
      const first = root.querySelector('button') as HTMLButtonElement;
      first.focus();
      settle();
      const stops = (): string =>
        Array.from(root.querySelectorAll('button'))
          .map((b) => b.getAttribute('tabindex'))
          .join(',');
      expect(stops()).toBe('0,-1,-1');
      fixture.componentInstance.labels.set(['Two', 'Three']);
      settle();
      await fixture.whenStable();
      settle();
      expect(document.activeElement?.textContent?.trim()).toBe('Two');
      expect(stops()).toBe('0,-1');
    } finally {
      root.remove();
    }
  });

  it('resets focus tracking when the list empties, so arrows follow the stop again', async () => {
    const fixture = TestBed.createComponent(RemovableAnchorHost);
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const buttons = (): HTMLButtonElement[] => Array.from(root.querySelectorAll('button'));
    try {
      settle();
      buttons()[0].focus();
      settle();
      fixture.componentInstance.labels.set([]);
      settle();
      await fixture.whenStable();
      settle();
      fixture.componentInstance.labels.set(['One', 'Two', 'Three']);
      settle();
      buttons()[0].focus();
      settle();
      root
        .querySelector('[cngxRovingTabindex]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      settle();
      expect(document.activeElement?.textContent?.trim()).toBe('Two');
      expect(buttons().map((b) => b.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    } finally {
      root.remove();
    }
  });
});

@Component({
  template: `
    <button class="outside">Outside</button>
    <input class="outside-input" />
    <div cngxRovingTabindex orientation="horizontal" #rv="cngxRovingTabindex">
      @for (item of items(); track item.label) {
        <button cngxRovingItem [cngxRovingItemDisabled]="item.disabled">{{ item.label }}</button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class RemovalHost {
  readonly items = signal(
    ['One', 'Two', 'Three', 'Four'].map((label) => ({ label, disabled: false })),
  );
}

@Component({
  template: `
    <div cngxRovingTabindex orientation="vertical" [virtualCount]="20">
      @for (i of rendered(); track i) {
        <button cngxRovingItem [attr.data-cngx-recycle-index]="i">Item {{ i }}</button>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class VirtualRemovalHost {
  readonly rendered = signal([0, 1, 2, 3]);
}

@Component({
  template: `
    <div cngxRovingTabindex>
      @for (label of labels(); track label) {
        <div cngxRovingItem tabindex="-1">
          {{ label }}
          @if (label === 'Two' && showChild()) {
            <button class="child">Edit</button>
          }
        </div>
      }
    </div>
  `,
  imports: [CngxRovingTabindex, CngxRovingItem],
})
class ChildRemovalHost {
  readonly labels = signal(['One', 'Two', 'Three']);
  readonly showChild = signal(true);
}

describe('CngxRovingTabindex - focus after removal', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [RemovalHost, VirtualRemovalHost, ChildRemovalHost],
    }),
  );

  const attached: HTMLElement[] = [];
  afterEach(() => attached.splice(0).forEach((el) => el.remove()));

  function setup() {
    const fixture = TestBed.createComponent(RemovalHost);
    const root = fixture.nativeElement as HTMLElement;
    attached.push(document.body.appendChild(root));
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    const flush = async (): Promise<void> => {
      settle();
      await fixture.whenStable();
      settle();
    };
    settle();
    const dir = fixture.debugElement
      .query(By.directive(CngxRovingTabindex))
      .injector.get(CngxRovingTabindex);
    const item = (label: string): HTMLButtonElement =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('[cngxRovingItem]')).find(
        (b) => b.textContent?.trim() === label,
      )!;
    const focus = (label: string): void => {
      item(label).focus();
      settle();
    };
    const remove = (...labels: string[]): void =>
      fixture.componentInstance.items.update((list) =>
        list.filter((i) => !labels.includes(i.label)),
      );
    const disable = (label: string): void =>
      fixture.componentInstance.items.update((list) =>
        list.map((i) => (i.label === label ? { ...i, disabled: true } : i)),
      );
    const active = (): string | undefined => document.activeElement?.textContent?.trim();
    const outside = root.querySelector<HTMLButtonElement>('.outside')!;
    const outsideInput = root.querySelector<HTMLInputElement>('.outside-input')!;
    return {
      fixture,
      dir,
      settle,
      flush,
      item,
      focus,
      remove,
      disable,
      active,
      outside,
      outsideInput,
    };
  }

  it('moves focus to the next item when the focused item is removed', async () => {
    const { dir, flush, focus, remove, active } = setup();
    focus('Two');
    remove('Two');
    await flush();
    expect(active()).toBe('Three');
    expect(dir.activeIndex()).toBe(1);
  });

  it('moves focus to the new last item when the last item is removed', async () => {
    const { flush, focus, remove, active } = setup();
    focus('Four');
    remove('Four');
    await flush();
    expect(active()).toBe('Three');
  });

  it('keeps the removed item when the focusout of the removal (Chromium) sees a detached node', async () => {
    const { flush, focus, remove, active, item, settle } = setup();
    focus('Two');
    const two = item('Two');
    two.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    remove('Two');
    settle();
    await flush();
    expect(active()).toBe('Three');
  });

  it('moves no focus when focus already left for an outside element', async () => {
    const { flush, focus, remove, outside, settle } = setup();
    focus('Two');
    outside.focus();
    settle();
    await Promise.resolve();
    remove('Two');
    await flush();
    expect(document.activeElement).toBe(outside);
  });

  it('moves no focus when another item than the focused one is removed', async () => {
    const { flush, focus, remove, active } = setup();
    focus('Two');
    const spy = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      remove('One');
      await flush();
      expect(active()).toBe('Two');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('moves focus to the first enabled item when the successor is disabled', async () => {
    const { flush, focus, remove, disable, active, settle } = setup();
    disable('Three');
    settle();
    focus('Two');
    remove('Two');
    await flush();
    expect(active()).toBe('One');
  });

  it('leaves focus on body when every item is removed', async () => {
    const { fixture, flush, focus } = setup();
    focus('Two');
    fixture.componentInstance.items.set([]);
    await expect(flush()).resolves.toBeUndefined();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to the successor when the removal leaves focus on <html>', async () => {
    const { flush, focus, remove, item } = setup();
    focus('Two');
    const three = item('Three');
    const focusSpy = vi.spyOn(three, 'focus');
    // The hand-off reads activeElement after render; a browser reports
    // `<html>` there when the document element holds focus.
    const activeSpy = vi
      .spyOn(document, 'activeElement', 'get')
      .mockReturnValue(document.documentElement);
    try {
      remove('Two');
      await flush();
      expect(focusSpy).toHaveBeenCalled();
    } finally {
      activeSpy.mockRestore();
      focusSpy.mockRestore();
    }
  });

  it('keeps focus a consumer moved outside after the removal', async () => {
    const { fixture, focus, remove, outsideInput } = setup();
    focus('Two');
    remove('Two');
    fixture.detectChanges();
    TestBed.flushEffects();
    outsideInput.focus();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(outsideInput);
  });

  it('hands focus back to the tab stop when a focused disabled item is removed', async () => {
    const { flush, focus, remove, disable, active, item, settle } = setup();
    disable('Two');
    settle();
    focus('Two');
    expect(item('One').getAttribute('tabindex')).toBe('0');
    remove('Two');
    await flush();
    expect(active()).toBe('One');
    expect(item('One').getAttribute('tabindex')).toBe('0');
  });

  it('forgets the item when only a focused child inside a live item is removed', async () => {
    const fixture = TestBed.createComponent(ChildRemovalHost);
    const root = fixture.nativeElement as HTMLElement;
    attached.push(document.body.appendChild(root));
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    settle();
    const child = root.querySelector<HTMLButtonElement>('.child')!;
    child.focus();
    settle();
    // Chromium shape: focusout with a null relatedTarget, then the child leaves.
    child.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    fixture.componentInstance.showChild.set(false);
    settle();
    await Promise.resolve();
    expect(document.activeElement).toBe(document.body);

    fixture.componentInstance.labels.set(['One', 'Three']);
    settle();
    await fixture.whenStable();
    settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves no focus in virtual mode', async () => {
    const fixture = TestBed.createComponent(VirtualRemovalHost);
    const root = fixture.nativeElement as HTMLElement;
    attached.push(document.body.appendChild(root));
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    settle();
    await fixture.whenStable();
    settle();
    root.querySelector<HTMLButtonElement>('[data-cngx-recycle-index="1"]')!.focus();
    settle();
    fixture.componentInstance.rendered.set([0, 2, 3]);
    settle();
    await fixture.whenStable();
    settle();
    expect(document.activeElement).toBe(document.body);
  });
});
