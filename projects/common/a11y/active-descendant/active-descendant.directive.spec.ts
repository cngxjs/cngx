import {
  Component,
  Directive,
  HostAttributeToken,
  computed,
  effect,
  inject,
  input,
  signal,
  type Provider,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideDirection } from '@cngx/core';
import { provideLocale, provideNestedInteractiveSelector } from '@cngx/core/utils';

import { CNGX_AD_ITEM, type ActiveDescendantItem, type CngxAdItemHandle } from './ad-item.token';
import { CngxActiveDescendant } from './active-descendant.directive';

/* --- Item harness: emits its own handle via CNGX_AD_ITEM ---------------- */

let itemCounter = 0;

@Directive({
  selector: '[testAdItem]',
  standalone: true,
  providers: [{ provide: CNGX_AD_ITEM, useExisting: TestAdItem }],
  host: {
    '[id]': 'id',
    '[class.active]': 'isActive()',
  },
})
class TestAdItem implements CngxAdItemHandle {
  readonly id = `test-ad-item-${itemCounter++}`;
  readonly value = input<unknown>(undefined);
  readonly label = input<string>('');
  readonly disabled = input<boolean>(false);
  private readonly ad = inject(CngxActiveDescendant, { optional: true });
  readonly isActive = () => this.ad?.activeId() === this.id;
}

@Component({
  template: `
    <div
      cngxActiveDescendant
      [orientation]="orientation()"
      [loop]="loop()"
      [typeahead]="typeahead()"
      [typeaheadDebounce]="typeaheadDebounce()"
      [autoHighlightFirst]="autoHighlightFirst()"
      [skipDisabled]="skipDisabled()"
      #ad="cngxActiveDescendant"
      tabindex="0"
    >
      @for (opt of options(); track opt.value) {
        <div
          testAdItem
          [value]="opt.value"
          [label]="opt.label"
          [disabled]="opt.disabled ?? false"
        >
          {{ opt.label }}
        </div>
      }
    </div>
  `,
  imports: [CngxActiveDescendant, TestAdItem],
})
class TestHost {
  readonly orientation = signal<'vertical' | 'horizontal'>('vertical');
  readonly loop = signal(true);
  readonly typeahead = signal(true);
  readonly typeaheadDebounce = signal(300);
  readonly autoHighlightFirst = signal(false);
  readonly skipDisabled = signal(true);
  readonly options = signal<Array<{ value: string; label: string; disabled?: boolean }>>([
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Cherry' },
  ]);
}

function setup(): {
  fixture: ReturnType<typeof TestBed.createComponent<TestHost>>;
  host: HTMLElement;
  dir: CngxActiveDescendant;
  key: (k: string) => void;
} {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
  const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
  const dir = container.injector.get(CngxActiveDescendant);
  const host = container.nativeElement as HTMLElement;
  const key = (k: string): void => {
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
    TestBed.flushEffects();
    fixture.detectChanges();
  };
  return { fixture, host, dir, key };
}

describe('CngxActiveDescendant - registration & activeId', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('exposes no activeId by default', () => {
    const { dir } = setup();
    expect(dir.activeId()).toBeNull();
    expect(dir.activeItem()).toBeNull();
  });

  it('auto-highlights first when autoHighlightFirst=true', () => {
    TestBed.overrideComponent(TestHost, { set: { template: '' } });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.autoHighlightFirst.set(true);
    // Reuse default template via forceReset path:
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fx = TestBed.createComponent(TestHost);
    fx.componentInstance.autoHighlightFirst.set(true);
    fx.detectChanges();
    TestBed.flushEffects();
    fx.detectChanges();
    const container = fx.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    expect(dir.activeId()).not.toBeNull();
    expect(dir.activeItem()?.value).toBe('a');
  });

  it('reflects activeId on host via aria-activedescendant', () => {
    const { host, dir } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    expect(host.getAttribute('aria-activedescendant')).toBe(dir.activeId());
  });
});

describe('CngxActiveDescendant - primitives', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('highlightNext moves forward', () => {
    const { dir } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    dir.highlightNext();
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('highlightPrev moves backward', () => {
    const { dir } = setup();
    dir.highlightByIndex(2);
    TestBed.flushEffects();
    dir.highlightPrev();
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('highlightLast jumps to last', () => {
    const { dir } = setup();
    dir.highlightLast();
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('c');
  });

  it('highlightByValue highlights matching item', () => {
    const { dir } = setup();
    dir.highlightByValue('c');
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('c');
  });

  it('resetHighlight clears activeId', () => {
    const { dir } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    dir.resetHighlight();
    TestBed.flushEffects();
    expect(dir.activeId()).toBeNull();
  });

  it('activateCurrent emits activated with the current value', () => {
    const { dir } = setup();
    const spy = vi.fn<(v: unknown) => void>();
    dir.activated.subscribe(spy);
    dir.highlightByValue('b');
    TestBed.flushEffects();
    dir.activateCurrent();
    expect(spy).toHaveBeenCalledWith('b');
  });

  it('activateCurrent is a no-op when no active item', () => {
    const { dir } = setup();
    const spy = vi.fn<(v: unknown) => void>();
    dir.activated.subscribe(spy);
    dir.activateCurrent();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('CngxActiveDescendant - skipDisabled', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('skips disabled items on highlightNext', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'a', label: 'Apple' },
      { value: 'b', label: 'Banana', disabled: true },
      { value: 'c', label: 'Cherry' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightFirst();
    TestBed.flushEffects();
    dir.highlightNext();
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('c');
  });

  it('highlightByValue on disabled item is rejected when skipDisabled=true', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'a', label: 'Apple' },
      { value: 'b', label: 'Banana', disabled: true },
    ]);
    fixture.componentInstance.skipDisabled.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightByValue('b');
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
  });
});

describe('CngxActiveDescendant - keyboard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('ArrowDown moves next in vertical', () => {
    const { dir, key } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('ArrowUp moves prev in vertical', () => {
    const { dir, key } = setup();
    dir.highlightByIndex(2);
    TestBed.flushEffects();
    key('ArrowUp');
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('Home jumps to first', () => {
    const { dir, key } = setup();
    dir.highlightLast();
    TestBed.flushEffects();
    key('Home');
    expect(dir.activeItem()?.value).toBe('a');
  });

  it('End jumps to last', () => {
    const { dir, key } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    key('End');
    expect(dir.activeItem()?.value).toBe('c');
  });

  it('Enter activates current', () => {
    const { dir, key } = setup();
    const spy = vi.fn<(v: unknown) => void>();
    dir.activated.subscribe(spy);
    dir.highlightByValue('b');
    TestBed.flushEffects();
    key('Enter');
    expect(spy).toHaveBeenCalledWith('b');
  });

  it('loops from last to first when loop=true', () => {
    const { dir, key } = setup();
    dir.highlightLast();
    TestBed.flushEffects();
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('a');
  });

  it('does not loop when loop=false', () => {
    const { fixture, dir, key } = setup();
    fixture.componentInstance.loop.set(false);
    fixture.detectChanges();
    dir.highlightLast();
    TestBed.flushEffects();
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('c');
  });

  it('ignores vertical arrows in horizontal mode, handles horizontal', () => {
    const { fixture, dir, key } = setup();
    fixture.componentInstance.orientation.set('horizontal');
    fixture.detectChanges();
    dir.highlightFirst();
    TestBed.flushEffects();
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('a');
    key('ArrowRight');
    expect(dir.activeItem()?.value).toBe('b');
  });
});

describe('CngxActiveDescendant - typeahead', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('jumps to first label starting with typed character', () => {
    const { dir, key } = setup();
    key('b');
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('takes a space into a running term instead of activating', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'nj', label: 'New Jersey' },
      { value: 'ny', label: 'New York' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const activated: unknown[] = [];
    dir.activated.subscribe((v) => activated.push(v));
    const press = (k: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key: k, cancelable: true });
      container.triggerEventHandler('keydown', event);
      TestBed.flushEffects();
      return event;
    };
    expect(dir.typeaheadActive()).toBe(false);
    for (const k of 'new') {
      press(k);
    }
    expect(dir.typeaheadActive()).toBe(true);
    expect(press(' ').defaultPrevented).toBe(true);
    press('y');
    expect(dir.activeItem()?.value).toBe('ny');
    expect(activated).toEqual([]);
  });

  it('chains characters within debounce window', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'ca', label: 'Cabbage' },
      { value: 'ch', label: 'Cherry' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const press = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
    };
    press('c');
    expect(dir.activeItem()?.value).toBe('ca');
    press('h');
    expect(dir.activeItem()?.value).toBe('ch');
  });

  it('clears buffer after debounce expires', () => {
    const { dir, key } = setup();
    key('c');
    expect(dir.activeItem()?.value).toBe('c');
    vi.advanceTimersByTime(400);
    // Next key starts a fresh buffer
    key('a');
    expect(dir.activeItem()?.value).toBe('a');
  });

  it('matches accent-tolerant and lowercases with the app locale', () => {
    TestBed.configureTestingModule({ providers: [provideLocale('tr')] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'is', label: 'Istanbul' },
      { value: 'iz', label: 'İzmir' },
      { value: 'u', label: 'Üsküdar' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const press = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
      vi.advanceTimersByTime(400);
    };
    press('i');
    expect(dir.activeItem()?.value).toBe('iz');
    press('I');
    expect(dir.activeItem()?.value).toBe('is');
    press('u');
    expect(dir.activeItem()?.value).toBe('u');
  });

  it('skips typeahead when typeahead=false', () => {
    const { fixture, dir, key } = setup();
    fixture.componentInstance.typeahead.set(false);
    fixture.detectChanges();
    key('b');
    expect(dir.activeItem()).toBeNull();
  });

  it('cycles through matches on repeated same-letter presses (APG)', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'ap', label: 'Apple' },
      { value: 'av', label: 'Avocado' },
      { value: 'al', label: 'Almond' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const press = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
    };
    press('a');
    expect(dir.activeItem()?.value).toBe('ap');
    press('a');
    expect(dir.activeItem()?.value).toBe('av');
    press('a');
    expect(dir.activeItem()?.value).toBe('al');
    press('a');
    expect(dir.activeItem()?.value).toBe('ap');
  });

  it('emits typeaheadMissed with the resolved term when no rendered label matches', () => {
    const { dir, key } = setup();
    const missed: string[] = [];
    dir.typeaheadMissed.subscribe((t) => missed.push(t));
    key('z');
    expect(missed).toEqual(['z']);
    expect(dir.activeItem()).toBeNull();
  });

  it('does not emit typeaheadMissed on a hit', () => {
    const { dir, key } = setup();
    const missed: string[] = [];
    dir.typeaheadMissed.subscribe((t) => missed.push(t));
    key('b');
    expect(dir.activeItem()?.value).toBe('b');
    expect(missed).toEqual([]);
  });

  it('emits typeaheadMissed when the only matching candidates are disabled', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.options.set([
      { value: 'a', label: 'Apple' },
      { value: 'b', label: 'Banana', disabled: true },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const missed: string[] = [];
    dir.typeaheadMissed.subscribe((t) => missed.push(t));
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'b' }));
    TestBed.flushEffects();
    expect(missed).toEqual(['b']);
    expect(dir.activeItem()).toBeNull();
  });

  it('emits the buffered multi-character term on a miss', () => {
    const { dir, key } = setup();
    const missed: string[] = [];
    dir.typeaheadMissed.subscribe((t) => missed.push(t));
    key('b');
    key('x');
    expect(missed).toEqual(['bx']);
    // The hit for 'b' stays in place - the miss does not move the highlight.
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('single character searches after the active item, wrapping past it', () => {
    const { dir, key } = setup();
    dir.highlightByValue('b');
    TestBed.flushEffects();
    // Active is Banana; 'a' must not stick on a match before the wrap point.
    key('a');
    expect(dir.activeItem()?.value).toBe('a');
  });
});

/* --- Deferred-render re-apply (non-virtual) ------------------------------ */

// Mirrors the OD5 deferred-render seam: the option rows are gated on a
// visibility signal, so a highlight gesture can fire while the AD item space
// is still empty. The gesture must be held as intent and re-applied once the
// rows render, not lost against the empty space.
@Component({
  template: `
    <div cngxActiveDescendant #ad="cngxActiveDescendant" tabindex="0">
      @if (visible()) {
        @for (opt of options; track opt.value) {
          <div testAdItem [value]="opt.value" [label]="opt.label">{{ opt.label }}</div>
        }
      }
    </div>
  `,
  imports: [CngxActiveDescendant, TestAdItem],
})
class DeferredItemsHost {
  readonly visible = signal(false);
  readonly options = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Cherry' },
  ];
}

describe('CngxActiveDescendant - deferred-render re-apply', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DeferredItemsHost] });
  });

  function setupDeferred(): {
    fixture: ReturnType<typeof TestBed.createComponent<DeferredItemsHost>>;
    container: ReturnType<typeof TestBed.createComponent<DeferredItemsHost>>['debugElement'];
    dir: CngxActiveDescendant;
  } {
    const fixture = TestBed.createComponent(DeferredItemsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    return { fixture, container, dir: container.injector.get(CngxActiveDescendant) };
  }

  function render(fixture: ReturnType<typeof setupDeferred>['fixture']): void {
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
  }

  it('stores nothing for an arrow key in an empty list, so later rows carry no highlight', () => {
    const { fixture, container, dir } = setupDeferred();
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();

    render(fixture);
    expect(dir.activeItem()).toBeNull();
    expect(dir.activeIndex()).toBe(-1);
  });

  it('drops a stored open gesture once an arrow key moves the highlight', () => {
    const { fixture, container, dir } = setupDeferred();
    dir.highlightLast();
    render(fixture);
    expect(dir.activeValue()).toBe('c');

    container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(dir.activeValue()).toBe('b');
    // The rows going away and coming back no longer re-apply the gesture.
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    TestBed.flushEffects();
    render(fixture);
    expect(dir.activeValue()).not.toBe('c');
  });

  it('re-resolves an untouched open gesture when the item space empties and refills', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightLast();
    render(fixture);
    expect(dir.activeValue()).toBe('c');

    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    TestBed.flushEffects();
    render(fixture);
    expect(dir.activeValue()).toBe('c');
  });

  it('re-applies highlightFirst once the rows arrive', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightFirst();
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
    render(fixture);
    expect(dir.activeValue()).toBe('a');
  });

  it('re-applies highlightLast once the rows arrive', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightLast();
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
    render(fixture);
    expect(dir.activeValue()).toBe('c');
  });

  it('re-applies highlightByIndex against the populated space', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightByIndex(1);
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
    render(fixture);
    expect(dir.activeValue()).toBe('b');
  });

  it('re-applies highlightByValue against the populated space', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightByValue('c');
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
    render(fixture);
    expect(dir.activeValue()).toBe('c');
  });

  it('resetHighlight drops a gesture still pending a deferred render', () => {
    const { fixture, dir } = setupDeferred();
    dir.highlightFirst();
    TestBed.flushEffects();
    dir.resetHighlight();
    render(fixture);
    expect(dir.activeItem()).toBeNull();
  });

  it('applies a highlight synchronously once the rows are already present', () => {
    const { fixture, dir } = setupDeferred();
    render(fixture);
    dir.highlightFirst();
    TestBed.flushEffects();
    expect(dir.activeValue()).toBe('a');
  });
});

/* --- Virtual mode -------------------------------------------------------- */

@Component({
  template: `
    <div cngxActiveDescendant [virtualCount]="virtualCount()" tabindex="0">
      @for (it of rendered(); track it.id) {
        <div testAdItem [value]="it.id" [label]="it.label">
          {{ it.label }}
        </div>
      }
    </div>
  `,
  imports: [CngxActiveDescendant, TestAdItem],
})
class VirtualHost {
  readonly virtualCount = signal(100);
  readonly rendered = signal(
    Array.from({ length: 10 }, (_, i) => ({ id: i, label: `Item ${i}` })),
  );
}

describe('CngxActiveDescendant - virtual mode', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [VirtualHost] });
  });

  it('sets pendingHighlight when target is out of rendered range', () => {
    const fixture = TestBed.createComponent(VirtualHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightByIndex(50);
    TestBed.flushEffects();
    expect(dir.pendingHighlight()).toBe(50);
  });

  it('clearPendingHighlight resets the signal', () => {
    const fixture = TestBed.createComponent(VirtualHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightByIndex(50);
    TestBed.flushEffects();
    dir.clearPendingHighlight();
    expect(dir.pendingHighlight()).toBeNull();
  });

  it('does not set pendingHighlight when target is rendered', () => {
    const fixture = TestBed.createComponent(VirtualHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightByIndex(3);
    TestBed.flushEffects();
    expect(dir.pendingHighlight()).toBeNull();
  });
});

/* --- Virtual window offset (recycler start > 0) -------------------------- */

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="windowItems()"
      [virtualCount]="100"
      [windowStart]="start()"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class WindowHost {
  readonly start = signal(40);
  readonly windowItems = computed<ActiveDescendantItem[]>(() =>
    Array.from({ length: 10 }, (_, i) => {
      const abs = this.start() + i;
      return { id: `opt-${abs}`, value: abs, label: `Item ${abs}`, disabled: abs === 42 };
    }),
  );
}

describe('CngxActiveDescendant - virtual window offset', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [WindowHost] });
  });

  function setupWindow() {
    const fixture = TestBed.createComponent(WindowHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    return {
      fixture,
      host: container.nativeElement as HTMLElement,
      dir: container.injector.get(CngxActiveDescendant),
    };
  }

  it('resolves absolute indices inside a shifted window to the right item id', () => {
    const { host, dir } = setupWindow();
    dir.highlightByIndex(45);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(45);
    expect(dir.activeId()).toBe('opt-45');
    expect(dir.pendingHighlight()).toBeNull();
    expect(host.getAttribute('aria-activedescendant')).toBe('opt-45');
  });

  it('treats absolute indices before the window as unrendered (pendingHighlight)', () => {
    const { dir } = setupWindow();
    dir.highlightByIndex(10);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(10);
    expect(dir.activeId()).toBeNull();
    expect(dir.pendingHighlight()).toBe(10);
  });

  it('rejects disabled items by absolute index inside the window', () => {
    const { dir } = setupWindow();
    dir.highlightByIndex(42);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(-1);
  });

  it('skips a disabled window item during arrow navigation', () => {
    const { dir } = setupWindow();
    dir.highlightByIndex(41);
    TestBed.flushEffects();
    dir.highlightNext();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(43);
  });

  it('highlightByValue maps the rendered match back to its absolute index', () => {
    const { dir } = setupWindow();
    dir.highlightByValue(47);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(47);
    expect(dir.activeId()).toBe('opt-47');
  });

  it('keeps the absolute index when the window scrolls the active item out', () => {
    const { fixture, dir } = setupWindow();
    dir.highlightByIndex(45);
    TestBed.flushEffects();
    fixture.componentInstance.start.set(60);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(45);
    fixture.componentInstance.start.set(41);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(45);
    expect(dir.activeId()).toBe('opt-45');
  });

  it('End targets virtualCount - 1 beyond the rendered window', () => {
    const { dir } = setupWindow();
    dir.highlightLast();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(99);
    expect(dir.pendingHighlight()).toBe(99);
  });

  it('clears pendingHighlight once the window scrolls the target into range', () => {
    const { fixture, host, dir } = setupWindow();
    dir.highlightLast();
    TestBed.flushEffects();
    expect(dir.pendingHighlight()).toBe(99);

    fixture.componentInstance.start.set(90);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(dir.pendingHighlight()).toBeNull();
    expect(dir.activeId()).toBe('opt-99');
    expect(host.getAttribute('aria-activedescendant')).toBe('opt-99');
  });

  it('does not re-arm pendingHighlight when the window moves away from the highlight', () => {
    const { fixture, dir } = setupWindow();
    dir.highlightByIndex(45);
    TestBed.flushEffects();
    expect(dir.pendingHighlight()).toBeNull();

    for (const start of [60, 80, 20]) {
      fixture.componentInstance.start.set(start);
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dir.activeIndex()).toBe(45);
      expect(dir.activeId()).toBeNull();
      expect(dir.pendingHighlight()).toBeNull();
    }
  });

  it('arms pendingHighlight once for End on an unrendered index and clears it on arrival', () => {
    const { fixture, dir } = setupWindow();
    const seen: (number | null)[] = [];
    const watcher = TestBed.runInInjectionContext(() =>
      effect(() => {
        seen.push(dir.pendingHighlight());
      }),
    );
    TestBed.flushEffects();

    dir.highlightLast();
    TestBed.flushEffects();
    fixture.componentInstance.start.set(50);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.componentInstance.start.set(90);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.componentInstance.start.set(20);
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(seen).toEqual([null, 99, null]);
    watcher.destroy();
  });

  it('scrolls the row once on arrival and not again when the window moves on', async () => {
    const { fixture, dir } = setupWindow();
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    const rendered = document.createElement('div');
    rendered.id = 'opt-99';
    document.body.appendChild(rendered);
    try {
      dir.highlightLast();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(scroll).not.toHaveBeenCalled();

      fixture.componentInstance.start.set(90);
      fixture.detectChanges();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(scroll).toHaveBeenCalledTimes(1);

      fixture.componentInstance.start.set(40);
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.componentInstance.start.set(90);
      fixture.detectChanges();
      TestBed.flushEffects();
      await Promise.resolve();
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
      rendered.remove();
    }
  });

  it('typeahead matches rendered labels and sets the absolute index', () => {
    const { fixture } = setupWindow();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    container.triggerEventHandler(
      'keydown',
      new KeyboardEvent('keydown', { key: 'i' }),
    );
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(40);
    expect(dir.activeId()).toBe('opt-40');
  });
});

/* --- Typeahead over the full list of a windowed host -------------------- */

const LETTERS_FULL: ActiveDescendantItem[] = Array.from({ length: 100 }, (_, i) => ({
  id: '',
  value: i,
  // One far-down match for "z", and "m" rows both inside and far past the window.
  label: i === 90 ? 'Zebra' : i === 41 || i === 70 ? `Mango ${i}` : `Item ${i}`,
  disabled: i === 70 ? false : undefined,
}));

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="windowItems()"
      [virtualCount]="100"
      [windowStart]="40"
      [typeaheadItems]="full()"
      (typeaheadMissed)="missed.push($event)"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class WindowTypeaheadHost {
  readonly full = signal<readonly ActiveDescendantItem[] | undefined>(LETTERS_FULL);
  readonly missed: string[] = [];
  readonly windowItems = computed<ActiveDescendantItem[]>(() =>
    LETTERS_FULL.slice(40, 50).map((item, i) => ({ ...item, id: `opt-${40 + i}` })),
  );
}

describe('CngxActiveDescendant - typeaheadItems', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [WindowTypeaheadHost] });
  });

  function setupFull(bound = true) {
    const fixture = TestBed.createComponent(WindowTypeaheadHost);
    if (!bound) {
      fixture.componentInstance.full.set(undefined);
    }
    fixture.detectChanges();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const press = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
    };
    return { host: fixture.componentInstance, dir, press };
  }

  it('finds a match outside the rendered window and arms pendingHighlight', () => {
    const { dir, press } = setupFull();
    press('z');
    expect(dir.activeIndex()).toBe(90);
    expect(dir.activeId()).toBeNull();
    expect(dir.pendingHighlight()).toBe(90);
  });

  it('cycles a repeated letter past the window instead of staying inside it', () => {
    const { dir, press } = setupFull();
    press('m');
    expect(dir.activeIndex()).toBe(41);
    press('m');
    expect(dir.activeIndex()).toBe(70);
  });

  it('skips a disabled match of the full list', () => {
    const { host, dir, press } = setupFull();
    host.full.set(
      LETTERS_FULL.map((item) => (item.value === 90 ? { ...item, disabled: true } : item)),
    );
    TestBed.flushEffects();
    press('z');
    expect(dir.activeIndex()).toBe(-1);
  });

  it('reports a miss in the full list through typeaheadMissed', () => {
    const { host, press } = setupFull();
    press('q');
    expect(host.missed).toEqual(['q']);
  });

  it('keeps the rendered window as the search space while unbound', () => {
    const { host, dir, press } = setupFull(false);
    press('z');
    expect(dir.activeIndex()).toBe(-1);
    expect(host.missed).toEqual(['z']);
  });
});

/* --- Virtual window whose rendered items lag the window start ----------- */

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="windowItems()"
      [virtualCount]="virtualCount()"
      [windowStart]="start()"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class LaggingWindowHost {
  readonly virtualCount = signal<number | undefined>(100);
  // A recycler moves windowStart first; the rendered items (content
  // children) follow one render later.
  readonly start = signal(40);
  readonly itemsStart = signal(40);
  readonly windowItems = computed<ActiveDescendantItem[]>(() =>
    Array.from({ length: 10 }, (_, i) => {
      const abs = this.itemsStart() + i;
      return { id: `opt-${abs}`, value: abs, label: `Item ${abs}` };
    }),
  );
}

describe('CngxActiveDescendant - window start leading the rendered items', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LaggingWindowHost] });
  });

  function settle(fixture: { detectChanges: () => void }): void {
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  it('keeps the absolute active index when the window shifts before its items re-render', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.start.set(41);
    settle(fixture);
    fixture.componentInstance.itemsStart.set(41);
    settle(fixture);

    expect(dir.activeIndex()).toBe(45);
    expect(dir.activeId()).toBe('opt-45');
  });

  it('keeps the absolute active index across one-step window moves while arrowing down', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(49);
    TestBed.flushEffects();

    for (let next = 50; next <= 53; next++) {
      dir.highlightNext();
      TestBed.flushEffects();
      fixture.componentInstance.start.set(next - 9);
      settle(fixture);
      fixture.componentInstance.itemsStart.set(next - 9);
      settle(fixture);
      expect(dir.activeIndex()).toBe(next);
      expect(dir.activeId()).toBe(`opt-${next}`);
    }
  });

  it('keeps the absolute active index when the window moves again while the rows lag', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.start.set(43);
    settle(fixture);
    fixture.componentInstance.itemsStart.set(41);
    settle(fixture);
    expect(dir.activeIndex()).toBe(45);

    fixture.componentInstance.start.set(60);
    fixture.componentInstance.itemsStart.set(60);
    settle(fixture);
    expect(dir.activeIndex()).toBe(45);
  });

  it('holds the absolute index, not the value, when the window content changes', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.itemsStart.set(41);
    settle(fixture);

    expect(dir.activeIndex()).toBe(45);
    expect(dir.activeId()).toBe('opt-46');
  });

  it('drops the highlight when a windowed list turns into a plain one', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.virtualCount.set(undefined);
    settle(fixture);

    expect(dir.activeIndex()).toBe(-1);
  });

  it('drops the highlight when a search shrinks the windowed list under the same window start', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const picked: unknown[] = [];
    dir.activated.subscribe((value) => picked.push(value));
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.virtualCount.set(50);
    settle(fixture);
    dir.activateCurrent();

    expect(dir.activeIndex()).toBe(-1);
    expect(picked).toEqual([]);
  });

  it('drops the highlight when options arrive and the windowed list grows', () => {
    const fixture = TestBed.createComponent(LaggingWindowHost);
    fixture.componentInstance.virtualCount.set(300);
    settle(fixture);
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    dir.highlightByIndex(45);
    TestBed.flushEffects();

    fixture.componentInstance.virtualCount.set(400);
    settle(fixture);
    expect(dir.activeIndex()).toBe(-1);

    dir.highlightNext();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(0);
  });
});

/* --- highlighted emission contract --------------------------------------- */

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="dynamicItems()"
      (highlighted)="emissions.push($event)"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class EmissionHost {
  readonly emissions: (ActiveDescendantItem | null)[] = [];
  readonly dynamicItems = signal<ActiveDescendantItem[]>([
    { id: 'x-1', value: 'x', label: 'Xray' },
    { id: 'y-1', value: 'y', label: 'Yankee' },
  ]);
}

describe('CngxActiveDescendant - highlighted emissions', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EmissionHost] });
  });

  function setupEmissions() {
    const fixture = TestBed.createComponent(EmissionHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    return { fixture, dir, emissions: fixture.componentInstance.emissions };
  }

  it('does not emit the initial null', () => {
    const { emissions } = setupEmissions();
    expect(emissions).toEqual([]);
  });

  it('does not re-emit when a re-render produces a fresh object for the same id', () => {
    const { fixture, dir, emissions } = setupEmissions();
    dir.highlightByValue('x');
    TestBed.flushEffects();
    expect(emissions).toHaveLength(1);
    expect(emissions[0]?.id).toBe('x-1');

    fixture.componentInstance.dynamicItems.set([
      { id: 'x-1', value: 'x', label: 'Xray' },
      { id: 'y-1', value: 'y', label: 'Yankee' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(emissions).toHaveLength(1);
  });

  it('still emits null when the highlight is reset after a highlight', () => {
    const { dir, emissions } = setupEmissions();
    dir.highlightByValue('y');
    TestBed.flushEffects();
    dir.resetHighlight();
    TestBed.flushEffects();
    expect(emissions).toHaveLength(2);
    expect(emissions[1]).toBeNull();
  });
});

/* --- aria-owns layout: options outside the host subtree ------------------ */

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="items"
      aria-owns="owned-a owned-b"
      tabindex="0"
    ></div>
    <div id="owned-a">Alpha</div>
    <div id="owned-b">Beta</div>
  `,
  imports: [CngxActiveDescendant],
})
class AriaOwnsHost {
  readonly items: ActiveDescendantItem[] = [
    { id: 'owned-a', value: 'a', label: 'Alpha' },
    { id: 'owned-b', value: 'b', label: 'Beta' },
  ];
}

describe('CngxActiveDescendant - aria-owns scroll', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AriaOwnsHost] });
  });

  it('scrolls an owned option outside the host subtree into view', async () => {
    const fixture = TestBed.createComponent(AriaOwnsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    const owned = fixture.nativeElement.querySelector('#owned-b') as HTMLElement;
    const scrollSpy = vi.fn();
    owned.scrollIntoView = scrollSpy;

    dir.highlightByIndex(1);
    TestBed.flushEffects();
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });
});

/* --- Items input override ------------------------------------------------ */

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="dynamicItems()"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class InputItemsHost {
  readonly dynamicItems = signal<ActiveDescendantItem[]>([
    { id: 'x-1', value: 'x', label: 'Xray' },
    { id: 'y-1', value: 'y', label: 'Yankee' },
  ]);
}

describe('CngxActiveDescendant - items input', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [InputItemsHost] });
  });

  it('uses items input when provided, ignoring contentChildren', () => {
    const fixture = TestBed.createComponent(InputItemsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    dir.highlightByValue('y');
    TestBed.flushEffects();
    expect(dir.activeId()).toBe('y-1');
    expect(dir.activeItem()?.label).toBe('Yankee');
  });

  function setupItems() {
    const fixture = TestBed.createComponent(InputItemsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    return { fixture, host: fixture.componentInstance, dir };
  }

  it('keeps the highlight on its value when the items reorder', () => {
    const { host, dir } = setupItems();
    dir.highlightByValue('y');
    TestBed.flushEffects();
    host.dynamicItems.set([
      { id: 'y-1', value: 'y', label: 'Yankee' },
      { id: 'z-1', value: 'z', label: 'Zulu' },
      { id: 'x-1', value: 'x', label: 'Xray' },
    ]);
    TestBed.flushEffects();
    expect(dir.activeValue()).toBe('y');
    expect(dir.activeIndex()).toBe(0);
  });

  it('derives the re-resolved index on read, without waiting for an effect flush', () => {
    const { fixture, host, dir } = setupItems();
    dir.highlightByValue('y');
    host.dynamicItems.set([
      { id: 'y-1', value: 'y', label: 'Yankee' },
      { id: 'z-1', value: 'z', label: 'Zulu' },
      { id: 'x-1', value: 'x', label: 'Xray' },
    ]);
    fixture.componentRef.changeDetectorRef.detectChanges();
    expect(dir.activeIndex()).toBe(0);
    dir.highlightNext();
    expect(dir.activeValue()).toBe('z');
  });

  it('never moves the highlight to another value when the items swap', () => {
    const { host, dir } = setupItems();
    dir.highlightByValue('y');
    TestBed.flushEffects();
    host.dynamicItems.set([
      { id: 'a-1', value: 'a', label: 'Alpha' },
      { id: 'b-1', value: 'b', label: 'Bravo' },
    ]);
    TestBed.flushEffects();
    expect(dir.activeValue()).toBeNull();
    expect(dir.activeIndex()).toBe(-1);
  });

  it('keeps the value when a shrink would clamp the index onto another item', () => {
    const { host, dir } = setupItems();
    host.dynamicItems.set([
      { id: 'x-1', value: 'x', label: 'Xray' },
      { id: 'y-1', value: 'y', label: 'Yankee' },
      { id: 'z-1', value: 'z', label: 'Zulu' },
    ]);
    TestBed.flushEffects();
    dir.highlightByValue('z');
    TestBed.flushEffects();
    host.dynamicItems.set([
      { id: 'z-1', value: 'z', label: 'Zulu' },
      { id: 'x-1', value: 'x', label: 'Xray' },
    ]);
    TestBed.flushEffects();
    expect(dir.activeValue()).toBe('z');
  });
});

/* --- compareWith on an items swap ---------------------------------------- */

interface Row {
  readonly id: number;
}

const byId = (a: Row, b: Row): boolean => a?.id === b?.id;

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="rows()"
      [compareWith]="compare()"
      #ad="cngxActiveDescendant"
      (activated)="take(ad)"
      tabindex="0"
    ></div>
  `,
  imports: [CngxActiveDescendant],
})
class CompareWithHost {
  readonly compare = signal<(a: Row, b: Row) => boolean>(Object.is);
  // A typed comparator must not narrow the ref: it still passes as a plain
  // CngxActiveDescendant (template type check).
  take(ad: CngxActiveDescendant): CngxActiveDescendant {
    return ad;
  }
  readonly rows = signal<ActiveDescendantItem[]>(rowItems());
}

function rowItems(): ActiveDescendantItem[] {
  return [1, 2, 3].map((id) => ({ id: `row-${id}`, value: { id } as Row, label: `Row ${id}` }));
}

describe('CngxActiveDescendant - compareWith', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CompareWithHost] });
  });

  function setupRows(compare?: (a: Row, b: Row) => boolean) {
    const fixture = TestBed.createComponent(CompareWithHost);
    if (compare) {
      fixture.componentInstance.compare.set(compare);
    }
    fixture.detectChanges();
    TestBed.flushEffects();
    const dir = fixture.debugElement
      .query(By.directive(CngxActiveDescendant))
      .injector.get(CngxActiveDescendant);
    return { fixture, dir };
  }

  function swapForNewIdentities(fixture: ReturnType<typeof setupRows>['fixture']): void {
    fixture.componentInstance.rows.set([...rowItems()].reverse());
    fixture.detectChanges();
    TestBed.flushEffects();
  }

  it('keeps the highlight on an equal value re-fetched as a new object', () => {
    const { fixture, dir } = setupRows(byId);
    dir.highlightByIndex(0);
    TestBed.flushEffects();
    swapForNewIdentities(fixture);
    expect((dir.activeValue() as Row | null)?.id).toBe(1);
    expect(dir.activeIndex()).toBe(2);
  });

  it('highlightByValue finds an equal value through compareWith', () => {
    const { dir } = setupRows(byId);
    dir.highlightByValue({ id: 2 } as Row);
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(1);
  });

  it('resolves a deferred by-value highlight through compareWith once rows render', () => {
    const { fixture, dir } = setupRows(byId);
    fixture.componentInstance.rows.set([]);
    fixture.detectChanges();
    TestBed.flushEffects();
    dir.highlightByValue({ id: 3 } as Row);
    fixture.componentInstance.rows.set(rowItems());
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dir.activeIndex()).toBe(2);
  });

  it('drops the highlight under the default Object.is', () => {
    const { fixture, dir } = setupRows();
    dir.highlightByIndex(0);
    TestBed.flushEffects();
    swapForNewIdentities(fixture);
    expect(dir.activeValue()).toBeNull();
    expect(dir.activeIndex()).toBe(-1);
  });
});

/* --- Keyboard hygiene: modifiers, RTL, state clamp ------------------------ */

describe('CngxActiveDescendant - keyboard hygiene', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  it('ignores nav keys with ctrl/meta/alt held (browser shortcuts pass through)', () => {
    const { fixture, dir } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const event = new KeyboardEvent('keydown', { key: 'ArrowDown', ...modifier });
      container.triggerEventHandler('keydown', event);
      TestBed.flushEffects();
      expect(dir.activeItem()?.value).toBe('a');
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it('does not swallow Ctrl+C style combos into typeahead', () => {
    const { fixture, dir } = setup();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const event = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true });
    container.triggerEventHandler('keydown', event);
    TestBed.flushEffects();
    expect(dir.activeItem()).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });

  it('prevents the page scroll for Home / End deferred while no row is rendered', () => {
    const { fixture } = setup();
    fixture.componentInstance.options.set([]);
    fixture.detectChanges();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    for (const k of ['Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key: k, cancelable: true });
      container.triggerEventHandler('keydown', event);
      expect(event.defaultPrevented, k).toBe(true);
    }
  });

  it('drops the highlight when its item turns disabled', () => {
    const { fixture, dir } = setup();
    dir.highlightByValue('b');
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('b');

    fixture.componentInstance.options.update((opts) =>
      opts.map((o) => (o.value === 'b' ? { ...o, disabled: true } : o)),
    );
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(dir.activeItem()).toBeNull();
  });

  it('leaves a key a nested widget already handled alone', () => {
    const { fixture, dir } = setup();
    dir.highlightFirst();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    event.preventDefault();
    container.triggerEventHandler('keydown', event);
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('a');
  });

  it('drops the active state, not just the display, when its item leaves the list', () => {
    const { fixture, dir, key } = setup();
    dir.highlightByIndex(2);
    TestBed.flushEffects();
    expect(dir.activeItem()?.value).toBe('c');

    fixture.componentInstance.options.set([{ value: 'a', label: 'Apple' }]);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    // The highlight never lands on another value and no ghost index remains.
    expect(dir.activeIndex()).toBe(-1);
    expect(dir.activeItem()).toBeNull();
    // Navigation starts fresh from the remaining items.
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('a');
  });
});

describe('CngxActiveDescendant under dir=rtl', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [provideDirection('rtl')],
    });
  });

  function setupRtl() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.orientation.set('horizontal');
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const dir = container.injector.get(CngxActiveDescendant);
    const key = (k: string): void => {
      container.triggerEventHandler('keydown', new KeyboardEvent('keydown', { key: k }));
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    return { fixture, dir, key };
  }

  it('ArrowLeft advances in reading order (reversed horizontal axis)', () => {
    const { dir, key } = setupRtl();
    dir.highlightFirst();
    TestBed.flushEffects();
    key('ArrowLeft');
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('ArrowRight retreats in reading order (reversed horizontal axis)', () => {
    const { dir, key } = setupRtl();
    dir.highlightByIndex(2);
    TestBed.flushEffects();
    key('ArrowRight');
    expect(dir.activeItem()?.value).toBe('b');
  });

  it('leaves the vertical axis direction-invariant', () => {
    const { fixture, dir, key } = setupRtl();
    fixture.componentInstance.orientation.set('vertical');
    fixture.detectChanges();
    dir.highlightFirst();
    TestBed.flushEffects();
    key('ArrowDown');
    expect(dir.activeItem()?.value).toBe('b');
  });
});

/* --- Enter / Space ownership: page scroll, text hosts, nested controls ----- */

const SPACE_ITEMS: ActiveDescendantItem[] = [
  { id: 'space-a', value: 'a', label: 'Apple' },
  { id: 'space-b', value: 'b', label: 'Banana' },
];

@Component({
  template: `
    <div cngxActiveDescendant [items]="items" tabindex="0" data-testid="div-host">
      <button type="button" data-testid="nested-button">Retry</button>
      <a href="#retry" data-testid="nested-link">Retry link</a>
      <span role="button" tabindex="0" data-testid="nested-role-button">Role button</span>
      <select data-testid="nested-select"><option>One</option></select>
      <textarea data-testid="nested-textarea"></textarea>
      <details><summary data-testid="nested-summary">More</summary></details>
      <span role="checkbox" aria-checked="false" tabindex="0" data-testid="nested-checkbox">Check</span>
      <span role="switch" aria-checked="false" tabindex="0" data-testid="nested-switch">Switch</span>
      <span role="menuitem" tabindex="-1" data-testid="nested-menuitem">Item</span>
      <span role="menuitemcheckbox" aria-checked="false" tabindex="-1" data-testid="nested-menuitemcheckbox">Check item</span>
      <span role="menuitemradio" aria-checked="false" tabindex="-1" data-testid="nested-menuitemradio">Radio item</span>
      <span role="radio" aria-checked="false" tabindex="0" data-testid="nested-radio">Radio</span>
      <span role="tab" aria-selected="false" tabindex="0" data-testid="nested-tab">Tab</span>
      <span role="slider" aria-valuenow="1" tabindex="0" data-testid="nested-slider">Slider</span>
      <span contenteditable="true" data-testid="nested-editable">Edit me</span>
      <span contenteditable="false" tabindex="0" data-testid="not-editable">Read only</span>
      <span role="menuitemcheckbox" aria-checked="false" tabindex="-1" id="space-b" data-testid="own-item">Banana</span>
      <span role="radio" aria-checked="false" tabindex="-1" id="space-a" data-testid="own-radio-item">Apple</span>
    </div>
    <input type="text" cngxActiveDescendant [items]="items" data-testid="input-host" />
    <textarea cngxActiveDescendant [items]="items" data-testid="textarea-host"></textarea>
  `,
  imports: [CngxActiveDescendant],
})
class SpaceKeyHost {
  readonly items = SPACE_ITEMS;
}

describe('CngxActiveDescendant - Enter and Space ownership', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SpaceKeyHost] });
  });

  function setupSpace() {
    const fixture = TestBed.createComponent(SpaceKeyHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const byTestId = (id: string): HTMLElement =>
      root.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const adOf = (id: string): CngxActiveDescendant =>
      fixture.debugElement
        .query(By.css(`[data-testid="${id}"]`))
        .injector.get(CngxActiveDescendant);
    const press = (el: HTMLElement, key: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      TestBed.flushEffects();
      fixture.detectChanges();
      return event;
    };
    return { byTestId, adOf, press };
  }

  it('prevents the page scroll for Space on a focused host with no active option', () => {
    const { byTestId, adOf, press } = setupSpace();
    expect(adOf('div-host').activeItem()).toBeNull();
    expect(press(byTestId('div-host'), ' ').defaultPrevented).toBe(true);
  });

  it('leaves Enter alone on a host with no active option', () => {
    const { byTestId, press } = setupSpace();
    expect(press(byTestId('div-host'), 'Enter').defaultPrevented).toBe(false);
  });

  it('lets Space type into a text input host with no active option', () => {
    const { byTestId, adOf, press } = setupSpace();
    expect(adOf('input-host').activeItem()).toBeNull();
    expect(press(byTestId('input-host'), ' ').defaultPrevented).toBe(false);
  });

  it('lets Space type into a textarea host with no active option', () => {
    const { byTestId, press } = setupSpace();
    expect(press(byTestId('textarea-host'), ' ').defaultPrevented).toBe(false);
  });

  for (const key of ['Enter', ' ']) {
    for (const nested of [
      'nested-button',
      'nested-link',
      'nested-role-button',
      'nested-select',
      'nested-textarea',
      'nested-summary',
      'nested-checkbox',
      'nested-switch',
      'nested-menuitem',
      'nested-menuitemcheckbox',
      'nested-menuitemradio',
      'nested-radio',
      'nested-tab',
      'nested-slider',
      'nested-editable',
    ]) {
      it(`leaves ${key === ' ' ? 'Space' : key} on ${nested} to that control, not the active item`, () => {
        const { byTestId, adOf, press } = setupSpace();
        const ad = adOf('div-host');
        const spy = vi.fn<(v: unknown) => void>();
        ad.activated.subscribe(spy);
        ad.highlightByValue('b');
        TestBed.flushEffects();
        expect(ad.activeItem()?.value).toBe('b');

        const event = press(byTestId(nested), key);

        expect(event.defaultPrevented).toBe(false);
        expect(spy).not.toHaveBeenCalled();
        expect(ad.activeItem()?.value).toBe('b');
      });
    }
  }

  it("still activates the active item for Enter on the host's own item element", () => {
    const { byTestId, adOf, press } = setupSpace();
    const ad = adOf('div-host');
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);
    ad.highlightByValue('b');
    TestBed.flushEffects();
    const event = press(byTestId('own-item'), 'Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(spy).toHaveBeenCalledWith('b');
  });

  it('still activates the active item for Enter on an own item with a radio role', () => {
    const { byTestId, adOf, press } = setupSpace();
    const ad = adOf('div-host');
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);
    ad.highlightByValue('a');
    TestBed.flushEffects();
    const event = press(byTestId('own-radio-item'), 'Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(spy).toHaveBeenCalledWith('a');
  });

  it('activates the active item for Enter on a contenteditable="false" descendant', () => {
    const { byTestId, adOf, press } = setupSpace();
    const ad = adOf('div-host');
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);
    ad.highlightByValue('a');
    TestBed.flushEffects();
    expect(press(byTestId('not-editable'), 'Enter').defaultPrevented).toBe(true);
    expect(spy).toHaveBeenCalledWith('a');
  });

  it('still activates the active item for Enter on the host itself', () => {
    const { byTestId, adOf, press } = setupSpace();
    const ad = adOf('div-host');
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);
    ad.highlightByValue('a');
    TestBed.flushEffects();
    const event = press(byTestId('div-host'), 'Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(spy).toHaveBeenCalledWith('a');
  });
});


describe('CngxActiveDescendant - editable host and IME composition', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SpaceKeyHost] });
  });

  function setupEditable() {
    const fixture = TestBed.createComponent(SpaceKeyHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const byTestId = (id: string): HTMLElement =>
      root.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const adOf = (id: string): CngxActiveDescendant =>
      fixture.debugElement
        .query(By.css(`[data-testid="${id}"]`))
        .injector.get(CngxActiveDescendant);
    const press = (el: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      el.dispatchEvent(event);
      TestBed.flushEffects();
      fixture.detectChanges();
      return event;
    };
    return { byTestId, adOf, press };
  }

  for (const hostId of ['input-host', 'textarea-host']) {
    it(`lets printable keys reach the ${hostId} instead of typeahead`, () => {
      const { byTestId, adOf, press } = setupEditable();
      const ad = adOf(hostId);
      expect(press(byTestId(hostId), 'b').defaultPrevented).toBe(false);
      expect(ad.activeItem()).toBeNull();
    });

    it(`lets Space type into the ${hostId} while an item is active`, () => {
      const { byTestId, adOf, press } = setupEditable();
      const ad = adOf(hostId);
      const spy = vi.fn<(v: unknown) => void>();
      ad.activated.subscribe(spy);
      ad.highlightByValue('a');
      TestBed.flushEffects();

      expect(press(byTestId(hostId), ' ').defaultPrevented).toBe(false);
      expect(spy).not.toHaveBeenCalled();
    });

    it(`leaves Home / End to the caret of the ${hostId}`, () => {
      const { byTestId, adOf, press } = setupEditable();
      const ad = adOf(hostId);
      ad.highlightByValue('a');
      TestBed.flushEffects();

      expect(press(byTestId(hostId), 'End').defaultPrevented).toBe(false);
      expect(ad.activeItem()?.value).toBe('a');
      expect(press(byTestId(hostId), 'Home').defaultPrevented).toBe(false);
      expect(ad.activeItem()?.value).toBe('a');
    });
  }

  it('keeps arrows and Enter on an input host (combobox)', () => {
    const { byTestId, adOf, press } = setupEditable();
    const ad = adOf('input-host');
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);

    expect(press(byTestId('input-host'), 'ArrowDown').defaultPrevented).toBe(true);
    expect(ad.activeItem()?.value).toBe('a');
    expect(press(byTestId('input-host'), 'Enter').defaultPrevented).toBe(true);
    expect(spy).toHaveBeenCalledWith('a');
  });

  for (const init of [{ isComposing: true }, { keyCode: 229 }] as KeyboardEventInit[]) {
    it(`ignores every key of an IME composition (${JSON.stringify(init)})`, () => {
      const { byTestId, adOf, press } = setupEditable();
      const ad = adOf('input-host');
      const spy = vi.fn<(v: unknown) => void>();
      ad.activated.subscribe(spy);
      ad.highlightByValue('a');
      TestBed.flushEffects();

      expect(press(byTestId('input-host'), 'Enter', init).defaultPrevented).toBe(false);
      expect(press(byTestId('input-host'), 'ArrowDown', init).defaultPrevented).toBe(false);
      expect(spy).not.toHaveBeenCalled();
      expect(ad.activeItem()?.value).toBe('a');
    });
  }

  it('skips a date field nested in the host', () => {
    const { byTestId, adOf, press } = setupEditable();
    const ad = adOf('div-host');
    const date = document.createElement('input');
    date.type = 'date';
    byTestId('div-host').appendChild(date);

    expect(press(date, 'Home').defaultPrevented).toBe(false);
    expect(ad.activeItem()).toBeNull();
  });
});

@Component({
  template: `
    <div cngxActiveDescendant [items]="items" tabindex="0" data-testid="host">
      <span tabindex="0" class="app-rating" data-testid="custom">Rating</span>
    </div>
  `,
  imports: [CngxActiveDescendant],
})
class CustomNestedHost {
  readonly items = SPACE_ITEMS;
}

describe('CngxActiveDescendant - provideNestedInteractiveSelector', () => {
  function pressEnterOnCustom(providers: Provider[]): { prevented: boolean; activated: boolean } {
    TestBed.configureTestingModule({ imports: [CustomNestedHost], providers });
    const fixture = TestBed.createComponent(CustomNestedHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const ad = fixture.debugElement
      .query(By.css('[data-testid="host"]'))
      .injector.get(CngxActiveDescendant);
    const spy = vi.fn<(v: unknown) => void>();
    ad.activated.subscribe(spy);
    ad.highlightByValue('a');
    TestBed.flushEffects();
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    (fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="custom"]')!
      .dispatchEvent(event);
    return { prevented: event.defaultPrevented, activated: spy.mock.calls.length > 0 };
  }

  it('activates through a descendant the default list does not name', () => {
    expect(pressEnterOnCustom([])).toEqual({ prevented: true, activated: true });
  });

  it('leaves Enter to a descendant the provider adds', () => {
    expect(pressEnterOnCustom(provideNestedInteractiveSelector('.app-rating'))).toEqual({
      prevented: false,
      activated: false,
    });
  });
});

/* --- Item activation hook ------------------------------------------------- */

const activationLog: string[] = [];

@Directive({
  selector: '[testHookItem]',
  standalone: true,
  providers: [{ provide: CNGX_AD_ITEM, useExisting: TestHookItem }],
  host: { '[id]': 'id' },
})
class TestHookItem implements CngxAdItemHandle {
  readonly id = inject(new HostAttributeToken('testHookItem'));
  readonly value = input<unknown>(undefined);
  readonly label = input<string>('');
  readonly withHook = input<boolean>(true);
  private readonly ad = inject(CngxActiveDescendant);
  readonly onActivate = (): void => {
    if (this.withHook()) {
      activationLog.push(`hook:${this.id}:${String(this.ad.activationKey())}`);
    }
  };
}

@Component({
  template: `
    <div
      cngxActiveDescendant
      [items]="explicitItems()"
      (activated)="onActivated($event)"
      tabindex="0"
    >
      <div testHookItem="h-a" value="a" label="Alpha"></div>
      <div testHookItem="h-b" value="b" label="Bravo" [withHook]="secondHasHook()"></div>
    </div>
  `,
  imports: [CngxActiveDescendant, TestHookItem],
})
class HookHost {
  readonly explicitItems = signal<ActiveDescendantItem[] | undefined>(undefined);
  readonly secondHasHook = signal(true);
  ad!: CngxActiveDescendant;
  onActivated(value: unknown): void {
    activationLog.push(`activated:${String(value)}:${String(this.ad.activationKey())}`);
  }
}

describe('CngxActiveDescendant - item activation hook', () => {
  beforeEach(() => {
    activationLog.length = 0;
    TestBed.configureTestingModule({ imports: [HookHost] });
  });

  function setupHook() {
    const fixture = TestBed.createComponent(HookHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const container = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const ad = container.injector.get(CngxActiveDescendant);
    fixture.componentInstance.ad = ad;
    const press = (k: string): void => {
      container.triggerEventHandler(
        'keydown',
        new KeyboardEvent('keydown', { key: k, cancelable: true }),
      );
      TestBed.flushEffects();
    };
    return { fixture, ad, press };
  }

  it('runs the active item hook once, before activated emits', () => {
    const { ad } = setupHook();
    ad.highlightByIndex(0);
    ad.activateCurrent();
    expect(activationLog).toEqual(['hook:h-a:null', 'activated:a:null']);
  });

  it('runs only the active item hook', () => {
    const { ad } = setupHook();
    ad.highlightByIndex(1);
    ad.activateCurrent();
    expect(activationLog).toEqual(['hook:h-b:null', 'activated:b:null']);
  });

  it('still emits activated for an item without a hook', () => {
    const { fixture, ad } = setupHook();
    fixture.componentInstance.secondHasHook.set(false);
    fixture.detectChanges();
    ad.highlightByIndex(1);
    ad.activateCurrent();
    expect(activationLog).toEqual(['activated:b:null']);
  });

  it('skips the hook when an explicit items list is bound', () => {
    const { fixture, ad } = setupHook();
    fixture.componentInstance.explicitItems.set([
      { id: 'h-a', value: 'a', label: 'Alpha' },
      { id: 'h-b', value: 'b', label: 'Bravo' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    ad.highlightByIndex(0);
    ad.activateCurrent();
    expect(activationLog).toEqual(['activated:a:null']);
  });

  it('is a no-op with nothing active', () => {
    const { ad } = setupHook();
    ad.activateCurrent('Enter');
    expect(activationLog).toEqual([]);
  });

  it('reads the activation key inside the hook and the activated listener', () => {
    const { ad, press } = setupHook();
    ad.highlightByIndex(0);
    press('Enter');
    press(' ');
    expect(activationLog).toEqual([
      'hook:h-a:Enter',
      'activated:a:Enter',
      'hook:h-a: ',
      'activated:a: ',
    ]);
  });

  it('reads null after the emission', () => {
    const { ad } = setupHook();
    ad.highlightByIndex(0);
    ad.activateCurrent('Enter');
    expect(activationLog).toEqual(['hook:h-a:Enter', 'activated:a:Enter']);
    expect(ad.activationKey()).toBeNull();
  });
});
