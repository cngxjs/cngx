import {
  createEnvironmentInjector,
  ElementRef,
  EnvironmentInjector,
  runInInjectionContext,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { __resetPointerGate, injectPointerGate } from './pointer-gate';

interface Item {
  readonly el: HTMLElement;
  readonly highlight: ReturnType<typeof vi.fn<() => void>>;
  disabled: boolean;
  enter(): void;
  destroy(): void;
}

const attached: HTMLElement[] = [];

function createItem(doc: Document = document): Item {
  const el = doc.createElement('div');
  const child = doc.createElement('span');
  el.appendChild(child);
  if (doc === document) {
    document.body.appendChild(el);
    attached.push(el);
  }
  const injector = createEnvironmentInjector(
    [{ provide: ElementRef, useValue: new ElementRef(el) }],
    TestBed.inject(EnvironmentInjector),
  );
  const gate = runInInjectionContext(injector, () => injectPointerGate());
  const item: Item = {
    el,
    highlight: vi.fn<() => void>(),
    disabled: false,
    enter: () =>
      gate.enter(
        () => item.disabled,
        () => item.highlight(),
      ),
    destroy: () => injector.destroy(),
  };
  return item;
}

function pressKey(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
}

function moveOn(target: EventTarget): void {
  target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
}

describe('injectPointerGate', () => {
  beforeEach(() => {
    __resetPointerGate(document);
  });

  afterEach(() => {
    __resetPointerGate(document);
    vi.restoreAllMocks();
    for (const el of attached.splice(0)) {
      el.remove();
    }
  });

  it('highlights on enter while armed (no key pressed yet)', () => {
    const item = createItem();
    item.enter();
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('parks the enter after a key press instead of highlighting', () => {
    const item = createItem();
    pressKey();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('replays the parked enter once when the arming move lands inside the item', () => {
    const item = createItem();
    pressKey();
    item.enter();
    moveOn(item.el.firstElementChild as HTMLElement);
    expect(item.highlight).toHaveBeenCalledTimes(1);
    moveOn(item.el);
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('drops the parked enter when the arming move lands outside the item', () => {
    const item = createItem();
    pressKey();
    item.enter();
    moveOn(document.body);
    expect(item.highlight).not.toHaveBeenCalled();
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('skips the replay when the parked item became disabled', () => {
    const item = createItem();
    pressKey();
    item.enter();
    item.disabled = true;
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('clears the parked enter when the parked item is destroyed', () => {
    const item = createItem();
    pressKey();
    item.enter();
    item.destroy();
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('is armed again after the replay, so the next enter highlights at once', () => {
    const item = createItem();
    pressKey();
    item.enter();
    moveOn(item.el);
    item.enter();
    expect(item.highlight).toHaveBeenCalledTimes(2);
  });

  it('keeps exactly one one-shot document listener pending', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const item = createItem();
    expect(add.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['keydown', { once: true, capture: true }],
    ]);
    add.mockClear();
    pressKey();
    expect(add.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['pointermove', { once: true, capture: true, passive: true }],
    ]);
    add.mockClear();
    pressKey();
    pressKey();
    expect(add).not.toHaveBeenCalled();
    moveOn(item.el);
    expect(add.mock.calls.map((c) => c[0])).toEqual(['keydown']);
  });

  it('adds no listener for a second item of the same document', () => {
    createItem();
    const add = vi.spyOn(document, 'addEventListener');
    createItem();
    expect(add).not.toHaveBeenCalled();
  });

  it('remembers a key pressed while no gated item is mounted', () => {
    const first = createItem();
    first.destroy();
    pressKey();
    const next = createItem();
    next.enter();
    expect(next.highlight).not.toHaveBeenCalled();
  });

  it('passes every enter through without a defaultView (SSR) and adds no listener', () => {
    const ssrDoc = document.implementation.createHTMLDocument();
    const add = vi.spyOn(ssrDoc, 'addEventListener');
    const item = createItem(ssrDoc);
    item.enter();
    expect(item.highlight).toHaveBeenCalledTimes(1);
    expect(add).not.toHaveBeenCalled();
  });

  it('reset removes the pending one-shot listener', () => {
    createItem();
    const remove = vi.spyOn(document, 'removeEventListener');
    __resetPointerGate(document);
    expect(remove.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['keydown', { once: true, capture: true }],
    ]);
    const item = createItem();
    pressKey();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
  });
});
