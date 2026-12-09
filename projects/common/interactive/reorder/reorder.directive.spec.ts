import { Component, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideDirection } from '@cngx/core';

import { CngxReorder, matchesReorderGesture, type CngxReorderEvent } from './reorder.directive';

interface Item {
  readonly id: string;
  readonly label: string;
}

const ITEMS: readonly Item[] = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Bravo' },
  { id: 'c', label: 'Charlie' },
  { id: 'd', label: 'Delta' },
];

@Component({
  template: `
    <ul
      class="list"
      [cngxReorder]="valuesSignal"
      [disabled]="disabled()"
      (reordered)="handleReorder($event)"
      (dragStart)="dragStarts.push($event)"
      (dragEnd)="onDragEnd()"
    >
      @for (item of values(); track item.id; let i = $index) {
        <li
          class="item"
          [attr.data-reorder-index]="i"
          [attr.data-id]="item.id"
          tabindex="0"
        >
          <button type="button" cngxReorderHandle>⋮⋮</button>
          {{ item.label }}
        </li>
      }
    </ul>
  `,
  imports: [CngxReorder],
})
class TestHost {
  readonly values = signal<readonly Item[]>(ITEMS);
  readonly valuesSignal: Signal<readonly Item[]> = this.values.asReadonly();
  readonly disabled = signal(false);
  readonly reorders: CngxReorderEvent<Item>[] = [];
  readonly dragStarts: number[] = [];
  dragEnds = 0;

  handleReorder(event: CngxReorderEvent<Item>): void {
    this.reorders.push(event);
    this.values.set(event.next.slice());
  }

  onDragEnd(): void {
    this.dragEnds += 1;
  }
}

describe('CngxReorder', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  function setup() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const debugEl = fixture.debugElement.query(By.directive(CngxReorder));
    const dir = debugEl.injector.get(CngxReorder<Item>);
    const listEl = debugEl.nativeElement as HTMLElement;
    return { fixture, host, dir, listEl };
  }

  function itemAt(listEl: HTMLElement, index: number): HTMLElement {
    const el = listEl.querySelector<HTMLElement>(
      `[data-reorder-index="${index}"]`,
    );
    if (!el) {
      throw new Error(`no item at index ${index}`);
    }
    return el;
  }

  function handleOf(itemEl: HTMLElement): HTMLElement {
    const handle = itemEl.querySelector<HTMLElement>('[cngxReorderHandle]');
    if (!handle) {
      throw new Error('no handle inside item');
    }
    return handle;
  }

  function pointerDown(
    target: HTMLElement,
    init: { clientX?: number; clientY?: number; pointerId?: number; button?: number } = {},
  ): PointerEvent {
    const event = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId: init.pointerId ?? 1,
      button: init.button ?? 0,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
    });
    target.dispatchEvent(event);
    return event;
  }

  function pointerMoveOver(
    targetEl: HTMLElement,
    pointerId = 1,
  ): void {
    // jsdom does not implement elementFromPoint - define + stub it so
    // the directive's drop-target resolver can pick the right index.
    const proto = Document.prototype as unknown as {
      elementFromPoint?: (x: number, y: number) => Element | null;
    };
    const original = proto.elementFromPoint;
    proto.elementFromPoint = () => targetEl;
    try {
      document.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId,
          clientX: 123,
          clientY: 456,
        }),
      );
    } finally {
      if (original) {
        proto.elementFromPoint = original;
      } else {
        delete proto.elementFromPoint;
      }
    }
  }

  function pointerUp(pointerId = 1): void {
    document.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId }),
    );
  }

  function pointerCancel(pointerId = 1): void {
    document.dispatchEvent(
      new PointerEvent('pointercancel', { bubbles: true, pointerId }),
    );
  }

  function pressEscape(): void {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  }

  function fireKey(
    target: HTMLElement,
    key: string,
    modifiers: { ctrl?: boolean; alt?: boolean; meta?: boolean } = { alt: true },
  ): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ctrlKey: modifiers.ctrl ?? false,
      altKey: modifiers.alt ?? false,
      metaKey: modifiers.meta ?? false,
    });
    target.dispatchEvent(event);
    return event;
  }

  it('pointer drag-right: moves an item forward in the list', () => {
    const { host, listEl } = setup();
    const itemA = itemAt(listEl, 0);
    pointerDown(handleOf(itemA));
    pointerMoveOver(itemAt(listEl, 2));
    pointerUp();
    expect(host.reorders).toHaveLength(1);
    expect(host.reorders[0].fromIndex).toBe(0);
    expect(host.reorders[0].toIndex).toBe(2);
    expect(host.reorders[0].next.map((i) => i.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(host.dragStarts).toEqual([0]);
    expect(host.dragEnds).toBe(1);
  });

  it('routes suppressor cleanup through one destroy hook - watchdog timers die with the fixture', () => {
    vi.useFakeTimers();
    const { fixture, listEl } = setup();
    // Two completed drags = two open click-suppressor windows.
    pointerDown(handleOf(itemAt(listEl, 0)));
    pointerMoveOver(itemAt(listEl, 2));
    pointerUp();
    fixture.detectChanges();
    pointerDown(handleOf(itemAt(listEl, 0)));
    pointerMoveOver(itemAt(listEl, 2));
    pointerUp(1);
    const before = vi.getTimerCount();

    fixture.destroy();
    // Both 50ms watchdogs cleared; a later click is no longer swallowed.
    expect(vi.getTimerCount()).toBe(before - 2);
    const probe = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.dispatchEvent(probe);
    expect(probe.defaultPrevented).toBe(false);
  });

  it('pointer drag-left: moves an item back in the list', () => {
    const { host, listEl } = setup();
    const itemD = itemAt(listEl, 3);
    pointerDown(handleOf(itemD));
    pointerMoveOver(itemAt(listEl, 1));
    pointerUp();
    expect(host.reorders).toHaveLength(1);
    expect(host.reorders[0].fromIndex).toBe(3);
    expect(host.reorders[0].toIndex).toBe(1);
    expect(host.reorders[0].next.map((i) => i.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('Escape during drag cancels the move - no (reordered), dragEnd still fires', () => {
    const { host, listEl, dir } = setup();
    pointerDown(handleOf(itemAt(listEl, 0)));
    pointerMoveOver(itemAt(listEl, 2));
    expect(dir.dragging()).toBe(true);
    pressEscape();
    expect(host.reorders).toHaveLength(0);
    expect(host.dragEnds).toBe(1);
    expect(dir.dragging()).toBe(false);
  });

  it('pointercancel with the drag pointer cancels the move - no (reordered), dragEnd fires', () => {
    const { host, listEl, dir } = setup();
    pointerDown(handleOf(itemAt(listEl, 0)), { pointerId: 7 });
    pointerMoveOver(itemAt(listEl, 2), 7);
    expect(dir.dragging()).toBe(true);
    pointerCancel(7);
    expect(host.reorders).toHaveLength(0);
    expect(host.dragEnds).toBe(1);
    expect(dir.dragging()).toBe(false);
  });

  it('ignores pointercancel from another pointer; the following pointerup commits', () => {
    const { host, listEl, dir } = setup();
    pointerDown(handleOf(itemAt(listEl, 0)), { pointerId: 1 });
    pointerMoveOver(itemAt(listEl, 2), 1);
    pointerCancel(2);
    expect(dir.dragging()).toBe(true);
    expect(host.dragEnds).toBe(0);
    pointerUp(1);
    expect(host.dragEnds).toBe(1);
    expect(host.reorders).toHaveLength(1);
    expect(host.reorders[0].fromIndex).toBe(0);
    expect(host.reorders[0].toIndex).toBe(2);
  });

  it('consumes the cancelling Escape so no document listener sees it during a drag', () => {
    const { listEl } = setup();
    const bubbleSeen: KeyboardEvent[] = [];
    const captureSeen: KeyboardEvent[] = [];
    const onBubble = (e: KeyboardEvent): void => void bubbleSeen.push(e);
    const onCapture = (e: KeyboardEvent): void => void captureSeen.push(e);
    document.addEventListener('keydown', onBubble);
    document.addEventListener('keydown', onCapture, { capture: true });
    const escapeOnItem = (): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      itemAt(listEl, 0).dispatchEvent(event);
      return event;
    };
    try {
      pointerDown(handleOf(itemAt(listEl, 0)));
      const during = escapeOnItem();
      expect(during.defaultPrevented).toBe(true);
      expect(bubbleSeen).toHaveLength(0);
      expect(captureSeen).toHaveLength(0);

      const after = escapeOnItem();
      expect(after.defaultPrevented).toBe(false);
      expect(bubbleSeen).toEqual([after]);
      expect(captureSeen).toEqual([after]);
    } finally {
      document.removeEventListener('keydown', onBubble);
      document.removeEventListener('keydown', onCapture, { capture: true });
    }
  });

  it('Ctrl+ArrowRight / ArrowLeft / Home / End drive keyboard moves', () => {
    const { host, listEl } = setup();
    fireKey(itemAt(listEl, 0), 'ArrowRight', { alt: true });
    expect(host.reorders.at(-1)?.toIndex).toBe(1);
    // After the host updates the signal, 'b' ist the new index-0 chip.
    fireKey(itemAt(listEl, 2), 'ArrowLeft', { alt: true });
    expect(host.reorders.at(-1)?.toIndex).toBe(1);
    fireKey(itemAt(listEl, 2), 'End', { alt: true });
    expect(host.reorders.at(-1)?.toIndex).toBe(3);
    fireKey(itemAt(listEl, 3), 'Home', { alt: true });
    expect(host.reorders.at(-1)?.toIndex).toBe(0);
    // Four successful moves total.
    expect(host.reorders).toHaveLength(4);
  });

  it('ignores keyboard moves without the configured modifier', () => {
    const { host, listEl } = setup();
    fireKey(itemAt(listEl, 0), 'ArrowRight', {});
    expect(host.reorders).toHaveLength(0);
  });

  it('disabled=true blocks both pointer and keyboard flows', () => {
    const { host, listEl, fixture } = setup();
    host.disabled.set(true);
    fixture.detectChanges();
    pointerDown(handleOf(itemAt(listEl, 0)));
    pointerMoveOver(itemAt(listEl, 2));
    pointerUp();
    fireKey(itemAt(listEl, 0), 'ArrowRight', { alt: true });
    expect(host.reorders).toHaveLength(0);
    expect(host.dragStarts).toEqual([]);
  });

  it('pointerdown outside a drag-handle is a no-op', () => {
    const { host, listEl } = setup();
    // Fire on the item body, not the handle - no drag should start.
    pointerDown(itemAt(listEl, 0));
    pointerMoveOver(itemAt(listEl, 2));
    pointerUp();
    expect(host.reorders).toHaveLength(0);
    expect(host.dragStarts).toEqual([]);
  });

  it('second pointerdown while a drag is active is ignored', () => {
    const { host, listEl, dir } = setup();
    pointerDown(handleOf(itemAt(listEl, 0)), { pointerId: 1 });
    expect(dir.dragging()).toBe(true);
    // Second pointer from a different pointerId while the first drag is
    // still active must not start a fresh gesture.
    pointerDown(handleOf(itemAt(listEl, 1)), { pointerId: 2 });
    pointerUp(1);
    expect(host.dragStarts).toEqual([0]);
    expect(host.reorders).toHaveLength(0);
  });

  it('clamps the emitted toIndex to array bounds on End from the last item', () => {
    const { host, listEl } = setup();
    const event = fireKey(itemAt(listEl, 3), 'End', { alt: true });
    expect(host.reorders).toHaveLength(0);
    expect(event.defaultPrevented).toBe(true);
  });

  it('consumes every boundary press without emitting', () => {
    const { host, listEl } = setup();
    const presses = [
      ...['ArrowUp', 'ArrowLeft', 'Home'].map((key) => fireKey(itemAt(listEl, 0), key)),
      ...['ArrowDown', 'ArrowRight', 'End'].map((key) => fireKey(itemAt(listEl, 3), key)),
    ];
    expect(presses.map((e) => e.defaultPrevented)).toEqual([true, true, true, true, true, true]);
    expect(host.reorders).toHaveLength(0);
  });

  it('leaves a reorder gesture from outside any item unconsumed', () => {
    const { host, listEl } = setup();
    const event = fireKey(listEl, 'ArrowRight');
    expect(event.defaultPrevented).toBe(false);
    expect(host.reorders).toHaveLength(0);
  });
});

describe('CngxReorder - ignoreSelector', () => {
  @Component({
    template: `
      <ul
        class="list"
        [cngxReorder]="valuesSignal"
        handleSelector="[data-reorder-index]"
        ignoreSelector="button, [data-protected]"
        (reordered)="handleReorder($event)"
      >
        @for (item of values(); track item.id; let i = $index) {
          <li class="item" [attr.data-reorder-index]="i">
            <button type="button" class="protected-btn">✕</button>
            <span data-protected>noop zone</span>
            <span class="body">{{ item.label }}</span>
          </li>
        }
      </ul>
    `,
    imports: [CngxReorder],
  })
  class IgnoreHost {
    readonly values = signal<readonly Item[]>(ITEMS);
    readonly valuesSignal: Signal<readonly Item[]> = this.values.asReadonly();
    readonly reorders: CngxReorderEvent<Item>[] = [];
    handleReorder(e: CngxReorderEvent<Item>): void {
      this.reorders.push(e);
      this.values.set(e.next.slice());
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [IgnoreHost] });
  });

  function proto() {
    return Document.prototype as unknown as {
      elementFromPoint?: (x: number, y: number) => Element | null;
    };
  }

  it('drags when the pointer hits the item body (whole-row drag)', () => {
    const fixture = TestBed.createComponent(IgnoreHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const body = root.querySelector<HTMLElement>(
      '[data-reorder-index="0"] .body',
    );
    const drop = root.querySelector<HTMLElement>('[data-reorder-index="2"]');
    body!.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 1,
        button: 0,
      }),
    );
    const original = proto().elementFromPoint;
    proto().elementFromPoint = () => drop!;
    try {
      document.dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, pointerId: 1 }),
      );
    } finally {
      if (original) {
        proto().elementFromPoint = original;
      } else {
        delete proto().elementFromPoint;
      }
    }
    document.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }),
    );
    expect(fixture.componentInstance.reorders).toHaveLength(1);
    expect(fixture.componentInstance.reorders[0].toIndex).toBe(2);
  });

  it('skips the drag when the pointer hits an ignoreSelector match', () => {
    const fixture = TestBed.createComponent(IgnoreHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const btn = root.querySelector<HTMLElement>(
      '[data-reorder-index="0"] .protected-btn',
    );
    btn!.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 1,
        button: 0,
      }),
    );
    document.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }),
    );
    expect(fixture.componentInstance.reorders).toHaveLength(0);
  });
});

describe('CngxReorder under dir=rtl', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [provideDirection('rtl')],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const listEl = fixture.debugElement.query(By.directive(CngxReorder))
      .nativeElement as HTMLElement;
    return { fixture, host, listEl };
  }

  function item(listEl: HTMLElement, index: number): HTMLElement {
    const el = listEl.querySelector<HTMLElement>(`[data-reorder-index="${index}"]`);
    if (!el) {
      throw new Error(`no item at index ${index}`);
    }
    return el;
  }

  function fireAlt(target: HTMLElement, key: string): void {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, altKey: true }),
    );
  }

  it('Alt+ArrowLeft moves an item toward the end (inline flip)', () => {
    const { host, listEl } = setup();
    fireAlt(item(listEl, 0), 'ArrowLeft');
    expect(host.reorders.at(-1)?.toIndex).toBe(1);
  });

  it('Alt+ArrowRight moves an item toward the start (inline flip)', () => {
    const { host, listEl } = setup();
    fireAlt(item(listEl, 1), 'ArrowRight');
    expect(host.reorders.at(-1)?.toIndex).toBe(0);
  });

  it('Alt+ArrowDown / ArrowUp stay direction-invariant', () => {
    const { host, listEl } = setup();
    fireAlt(item(listEl, 0), 'ArrowDown');
    expect(host.reorders.at(-1)?.toIndex).toBe(1);
  });
});

@Component({
  template: `
    <ul [cngxReorder]="values" itemSelector=".row">
      <li class="row">Alpha</li>
      <li class="row" data-reorder-index="1">Bravo</li>
    </ul>
  `,
  imports: [CngxReorder],
})
class MisconfiguredHost {
  readonly values = signal<readonly Item[]>(ITEMS.slice(0, 2)).asReadonly();
}

@Component({
  template: `
    <ul [cngxReorder]="values" itemSelector=".row">
      <li class="row" data-reorder-index="">Alpha</li>
      <li class="row" data-reorder-index="-1">Bravo</li>
      <li class="row" data-reorder-index="2px">Charlie</li>
    </ul>
  `,
  imports: [CngxReorder],
})
class ParsedIndexHost {
  readonly values = signal<readonly Item[]>(ITEMS.slice(0, 3)).asReadonly();
}

describe('CngxReorder dev-mode check', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('warns with CNGX1028 when matched items carry no data-reorder-index', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ imports: [MisconfiguredHost] });
    const fixture = TestBed.createComponent(MisconfiguredHost);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^CNGX1028: \[cngxReorder\] 1 element\(s\) match itemSelector "\.row"/),
    );
  });

  it('counts the indexes the gestures reject and accepts the ones they parse', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ imports: [ParsedIndexHost] });
    const fixture = TestBed.createComponent(ParsedIndexHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const calls = warn.mock.calls.filter(([m]) => /^CNGX1028: /.test(String(m)));
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toMatch(/^CNGX1028: \[cngxReorder\] 2 element\(s\) match itemSelector "\.row"/);
  });
});

describe('matchesReorderGesture', () => {
  const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent =>
    new KeyboardEvent('keydown', { key, ...init });

  it('matches the configured modifier with an arrow, Home or End', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']) {
      expect(matchesReorderGesture(press(key, { altKey: true }), 'alt')).toBe(true);
    }
    expect(matchesReorderGesture(press('ArrowUp', { ctrlKey: true }), 'ctrl')).toBe(true);
    expect(matchesReorderGesture(press('End', { metaKey: true }), 'meta')).toBe(true);
  });

  it('rejects a plain key, another modifier and a non-move key', () => {
    expect(matchesReorderGesture(press('ArrowUp'), 'alt')).toBe(false);
    expect(matchesReorderGesture(press('ArrowUp', { ctrlKey: true }), 'alt')).toBe(false);
    expect(matchesReorderGesture(press('Enter', { altKey: true }), 'alt')).toBe(false);
    expect(matchesReorderGesture(press('PageDown', { altKey: true }), 'alt')).toBe(false);
  });
});
