import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideDirection } from '@cngx/core';

import { createChipStripRoving } from './chip-strip-roving';

function makeContainer(chipCount: number): HTMLElement {
  const root = document.createElement('div');
  for (let i = 0; i < chipCount; i++) {
    const chip = document.createElement('span');
    chip.setAttribute('data-reorder-index', String(i));
    chip.setAttribute('tabindex', '-1');
    root.appendChild(chip);
  }
  document.body.appendChild(root);
  return root;
}

describe('createChipStripRoving', () => {
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    injector = TestBed.inject(Injector);
  });

  it('starts with activeIndex=0', () => {
    const container = signal<HTMLElement | null>(null);
    const count = signal(3);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    expect(ctrl.activeIndex()).toBe(0);
  });

  it('honours an explicit direction option over the ambient signal (controlled wins)', () => {
    const root = makeContainer(4);
    const container = signal<HTMLElement | null>(root);
    const count = signal(4);
    // Ambient DOM direction is ltr here; the rtl option must win.
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count, direction: signal<'ltr' | 'rtl'>('rtl') }),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(ctrl.activeIndex()).toBe(1);
    root.remove();
  });

  it('plain ArrowRight / ArrowLeft move activeIndex within bounds and focus the chip', () => {
    const root = makeContainer(4);
    const container = signal<HTMLElement | null>(root);
    const count = signal(4);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(ctrl.activeIndex()).toBe(1);
    expect(document.activeElement).toBe(
      root.querySelector('[data-reorder-index="1"]'),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(ctrl.activeIndex()).toBe(2);
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(ctrl.activeIndex()).toBe(1);
    root.remove();
  });

  it('Home / End jump to extremes', () => {
    const root = makeContainer(5);
    const container = signal<HTMLElement | null>(root);
    const count = signal(5);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'End' }));
    expect(ctrl.activeIndex()).toBe(4);
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(ctrl.activeIndex()).toBe(0);
    root.remove();
  });

  it('ignores modifier-pressed keys (belong to paired reorder directive)', () => {
    const root = makeContainer(3);
    const container = signal<HTMLElement | null>(root);
    const count = signal(3);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.handleKeydown(
      new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true }),
    );
    ctrl.handleKeydown(
      new KeyboardEvent('keydown', { key: 'End', altKey: true }),
    );
    ctrl.handleKeydown(
      new KeyboardEvent('keydown', { key: 'Home', metaKey: true }),
    );
    expect(ctrl.activeIndex()).toBe(0);
    root.remove();
  });

  it('clamps activeIndex when count shrinks (removed chip case)', () => {
    const container = signal<HTMLElement | null>(null);
    const count = signal(5);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.setActive(4);
    expect(ctrl.activeIndex()).toBe(4);
    count.set(2);
    expect(ctrl.activeIndex()).toBe(1);
    count.set(0);
    expect(ctrl.activeIndex()).toBe(0);
  });

  it('clamps the argument of setActive and focusAt to the chip count', () => {
    const root = makeContainer(3);
    const container = signal<HTMLElement | null>(root);
    const count = signal(3);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.setActive(9);
    expect(ctrl.activeIndex()).toBe(2);
    ctrl.setActive(0);
    ctrl.focusAt(7);
    expect(ctrl.activeIndex()).toBe(2);
    expect(document.activeElement).toBe(root.querySelector('[data-reorder-index="2"]'));
    root.remove();
  });

  it('keeps the clamped index when the count grows again', () => {
    const container = signal<HTMLElement | null>(null);
    const count = signal(5);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.setActive(4);
    count.set(2);
    // linkedSignal recomputes on read, so the shrink has to be observed.
    expect(ctrl.activeIndex()).toBe(1);
    count.set(5);
    expect(ctrl.activeIndex()).toBe(1);
  });

  it('markFocused syncs the index to the currently focused chip', () => {
    const container = signal<HTMLElement | null>(null);
    const count = signal(5);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.markFocused(3);
    expect(ctrl.activeIndex()).toBe(3);
  });

  it('focusAt sets the index and focuses the matching chip element', () => {
    const root = makeContainer(4);
    const container = signal<HTMLElement | null>(root);
    const count = signal(4);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.focusAt(2);
    expect(ctrl.activeIndex()).toBe(2);
    expect(document.activeElement).toBe(
      root.querySelector('[data-reorder-index="2"]'),
    );
    root.remove();
  });

  it('honors a custom indexAttr for non-reorder hosts', () => {
    const root = document.createElement('div');
    for (let i = 0; i < 3; i++) {
      const chip = document.createElement('span');
      chip.setAttribute('data-chip-index', String(i));
      chip.setAttribute('tabindex', '-1');
      root.appendChild(chip);
    }
    document.body.appendChild(root);
    const container = signal<HTMLElement | null>(root);
    const count = signal(3);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({
        container,
        count,
        indexAttr: 'data-chip-index',
      }),
    );
    ctrl.focusAt(1);
    expect(document.activeElement).toBe(
      root.querySelector('[data-chip-index="1"]'),
    );
    root.remove();
  });
});

describe('createChipStripRoving under dir=rtl', () => {
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideDirection('rtl')] });
    injector = TestBed.inject(Injector);
  });

  it('ArrowLeft roves forward and ArrowRight back in reading order', () => {
    const root = makeContainer(4);
    const container = signal<HTMLElement | null>(root);
    const count = signal(4);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(ctrl.activeIndex()).toBe(1);
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(ctrl.activeIndex()).toBe(0);
    root.remove();
  });

  it('ArrowUp / ArrowDown stay direction-invariant', () => {
    const root = makeContainer(4);
    const container = signal<HTMLElement | null>(root);
    const count = signal(4);
    const ctrl = runInInjectionContext(injector, () =>
      createChipStripRoving({ container, count }),
    );
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(ctrl.activeIndex()).toBe(1);
    ctrl.handleKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(ctrl.activeIndex()).toBe(0);
    root.remove();
  });
});
