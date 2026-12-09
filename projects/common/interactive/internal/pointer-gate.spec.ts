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
  const item: Item = {
    el,
    highlight: vi.fn<() => void>(),
    disabled: false,
    enter: () => gate.enter(),
    destroy: () => injector.destroy(),
  };
  const gate = runInInjectionContext(injector, () =>
    injectPointerGate(
      () => item.disabled,
      () => item.highlight(),
    ),
  );
  return item;
}

function pressKey(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
}

function moveOn(target: EventTarget): void {
  target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
}

/** A move outside every item: arms the gate without highlighting. */
function moveAway(): void {
  moveOn(document.body);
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

  it('highlights on enter once the pointer moved after the item mounted', () => {
    const item = createItem();
    moveAway();
    item.enter();
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('ignores the enter of a newly mounted item until the pointer moves, with no key pressed', () => {
    const item = createItem();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
    moveOn(item.el);
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('disarms again when an item mounts after the pointer moved', () => {
    const first = createItem();
    moveOn(document.body);
    const next = createItem();
    next.enter();
    expect(next.highlight).not.toHaveBeenCalled();
    moveOn(next.el);
    expect(next.highlight).toHaveBeenCalledTimes(1);
    expect(first.highlight).not.toHaveBeenCalled();
  });

  it('ignores the enter after a key press', () => {
    const item = createItem();
    moveAway();
    pressKey();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('highlights the item the arming move lands on, once', () => {
    const item = createItem();
    moveAway();
    pressKey();
    item.enter();
    moveOn(item.el.firstElementChild as HTMLElement);
    expect(item.highlight).toHaveBeenCalledTimes(1);
    moveOn(item.el);
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('highlights the item under the arming move without any pointerenter', () => {
    const item = createItem();
    pressKey();
    moveOn(item.el);
    expect(item.highlight).toHaveBeenCalledTimes(1);
  });

  it('highlights the item under the arming move, not the one entered while disarmed', () => {
    const entered = createItem();
    const under = createItem();
    pressKey();
    entered.enter();
    moveOn(under.el);
    expect(under.highlight).toHaveBeenCalledTimes(1);
    expect(entered.highlight).not.toHaveBeenCalled();
  });

  it('highlights nothing when the arming move lands outside every item', () => {
    const item = createItem();
    pressKey();
    item.enter();
    moveOn(document.body);
    expect(item.highlight).not.toHaveBeenCalled();
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('skips a disabled item under the arming move', () => {
    const item = createItem();
    item.disabled = true;
    pressKey();
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('forgets a destroyed item', () => {
    const item = createItem();
    item.destroy();
    pressKey();
    moveOn(item.el);
    expect(item.highlight).not.toHaveBeenCalled();
  });

  it('is armed again after the arming move, so the next enter highlights at once', () => {
    const item = createItem();
    pressKey();
    moveOn(item.el);
    item.enter();
    expect(item.highlight).toHaveBeenCalledTimes(2);
  });

  it('keeps exactly one one-shot document listener pending', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const item = createItem();
    expect(add.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['pointermove', { once: true, capture: true, passive: true }],
    ]);
    add.mockClear();
    moveAway();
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

  it('disarms for a newly mounted item after a key that no listener saw', () => {
    pressKey();
    const item = createItem();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
    moveOn(item.el);
    expect(item.highlight).toHaveBeenCalledTimes(1);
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
      ['pointermove', { once: true, capture: true, passive: true }],
    ]);
    const item = createItem();
    moveAway();
    pressKey();
    item.enter();
    expect(item.highlight).not.toHaveBeenCalled();
  });
});
