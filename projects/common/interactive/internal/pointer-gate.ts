import { DestroyRef, ElementRef, inject } from '@angular/core';

/**
 * @internal
 * The gate one list or menu item gets from {@link injectPointerGate}.
 */
export interface CngxPointerGate {
  /**
   * Route the item's `pointerenter` highlight through the gate. Armed: the
   * item's `highlight()` runs at once. Disarmed (after a key press, or after
   * an item registered): the enter is ignored; the arming `pointermove`
   * highlights the item it lands on instead.
   */
  enter(): void;
}

interface GatedItem {
  readonly disabled: () => boolean;
  readonly highlight: () => void;
}

interface PointerGateState {
  readonly doc: Document;
  readonly items: WeakMap<EventTarget, GatedItem>;
  armed: boolean;
  pendingListener: 'keydown' | 'pointermove' | null;
  readonly onKeydown: () => void;
  readonly onPointermove: (event: Event) => void;
}

const KEYDOWN_OPTIONS: AddEventListenerOptions = { once: true, capture: true };
const POINTERMOVE_OPTIONS: AddEventListenerOptions = { once: true, capture: true, passive: true };

const GATES = new WeakMap<Document, PointerGateState>();

function stopListening(state: PointerGateState): void {
  if (state.pendingListener === 'keydown') {
    state.doc.removeEventListener('keydown', state.onKeydown, KEYDOWN_OPTIONS);
  }
  if (state.pendingListener === 'pointermove') {
    state.doc.removeEventListener('pointermove', state.onPointermove, POINTERMOVE_OPTIONS);
  }
  state.pendingListener = null;
}

function listen(state: PointerGateState, kind: 'keydown' | 'pointermove'): void {
  stopListening(state);
  state.pendingListener = kind;
  if (kind === 'keydown') {
    state.doc.addEventListener('keydown', state.onKeydown, KEYDOWN_OPTIONS);
    return;
  }
  state.doc.addEventListener('pointermove', state.onPointermove, POINTERMOVE_OPTIONS);
}

// Runs on a key press and on every item registration. A second disarm while
// the pointermove one-shot is pending changes nothing.
function disarm(state: PointerGateState): void {
  state.armed = false;
  if (state.pendingListener === 'pointermove') {
    return;
  }
  listen(state, 'pointermove');
}

function itemUnder(state: PointerGateState, event: Event): GatedItem | undefined {
  for (const target of event.composedPath()) {
    const item = state.items.get(target);
    if (item) {
      return item;
    }
  }
  return undefined;
}

// State and the next one-shot are settled before the highlight runs, so a
// highlight that throws or dispatches events cannot leave the gate half-armed.
function arm(state: PointerGateState, event: Event): void {
  state.armed = true;
  listen(state, 'keydown');
  const item = itemUnder(state, event);
  if (!item || item.disabled()) {
    return;
  }
  item.highlight();
}

function gateFor(doc: Document): PointerGateState {
  const existing = GATES.get(doc);
  if (existing) {
    return existing;
  }
  const state: PointerGateState = {
    doc,
    items: new WeakMap(),
    armed: false,
    pendingListener: null,
    onKeydown: () => disarm(state),
    onPointermove: (event: Event) => arm(state, event),
  };
  GATES.set(doc, state);
  return state;
}

/**
 * @internal
 * Pointer gate shared by `CngxOption` and the menu item core. Two rules: a
 * newly shown item never highlights until the pointer moves, and no item
 * highlights after a key press until the pointer moves. Registering an item
 * and pressing a key both disarm the gate; the next `pointermove` arms it. A
 * panel opened under a resting pointer, by keyboard or by mouse, then keeps
 * the highlight it opened with (Alt+ArrowDown opens without one), and the
 * first real move over an item highlights it.
 *
 * Why movement: engines fire `pointerenter` on an item that a layout change
 * places under a parked pointer. With the gate bypassed (Playwright 1.64.1,
 * `e2e/resting-pointer-highlight.spec.ts`) that highlights the parked item
 * on Chromium and Firefox for every covered surface and on WebKit for
 * `CngxSelect`. The e2e passes with the gate on all three engines, so none
 * of them fired `pointermove` for those layout changes. A `pointerenter`
 * while disarmed is ignored. The arming `pointermove` highlights the first
 * registered item on its `composedPath()` itself, because the boundary
 * events around it are not reliable: Chromium fires `pointerenter` before
 * `pointermove` on the first real move, and sometimes fires none at all when
 * the item appeared under the pointer through a keyboard open.
 *
 * Cost: no continuous listener. Per document exactly one one-shot capture
 * listener is pending: `keydown` while armed, `pointermove` while disarmed.
 * Under zone.js each fire runs one change-detection pass, so once per switch
 * between keyboard and pointer, never per key or per move. Items add no
 * listener; each registers its host in a per-document `WeakMap` until it is
 * destroyed. A registration while armed swaps the pending listener once;
 * further registrations before the next move change nothing. A
 * `pointerenter` costs one boolean read, the arming move one lookup per
 * element on its path. The first registered item creates the state, which
 * then lives on the document for its lifetime. A key pressed before any item
 * registered reaches no listener and needs none: the registration that
 * follows disarms the gate. Without a `defaultView` (SSR) the gate passes
 * every enter through.
 *
 * Call from an injection context (reads `ElementRef` and `DestroyRef`).
 * `disabled` and `highlight` are read lazily, never during the call.
 */
export function injectPointerGate(
  disabled: () => boolean,
  highlight: () => void,
): CngxPointerGate {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const doc = host.ownerDocument;
  if (!doc.defaultView) {
    return {
      enter: () => highlight(),
    };
  }
  const state = gateFor(doc);
  state.items.set(host, { disabled, highlight });
  disarm(state);
  inject(DestroyRef).onDestroy(() => state.items.delete(host));
  return {
    enter(): void {
      if (!state.armed) {
        return;
      }
      highlight();
    },
  };
}

/**
 * @internal - test hook. Removes the pending one-shot listener of `doc` and
 * returns its gate to the state before any item registered (disarmed, no
 * listener) in place, so specs sharing one jsdom document start from a clean
 * gate. Registered items stay registered; the next registration installs the
 * `pointermove` one-shot again. Do not call from production code.
 */
export function __resetPointerGate(doc: Document): void {
  const state = GATES.get(doc);
  if (!state) {
    return;
  }
  stopListening(state);
  state.armed = false;
}
