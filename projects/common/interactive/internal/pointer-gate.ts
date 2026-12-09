import { DestroyRef, ElementRef, inject } from '@angular/core';

/**
 * @internal
 * The gate one list or menu item gets from {@link injectPointerGate}.
 */
export interface CngxPointerGate {
  /**
   * Route the item's `pointerenter` highlight through the gate. Armed: the
   * item's `highlight()` runs at once. Disarmed: the enter is ignored; the
   * arming `pointermove` highlights the item it lands on instead.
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
  installed: boolean;
  armed: boolean;
  pendingListener: 'keydown' | 'pointermove' | null;
  readonly onKeydown: () => void;
  readonly onPointermove: (event: Event) => void;
}

const KEYDOWN_OPTIONS: AddEventListenerOptions = { once: true, capture: true };
const POINTERMOVE_OPTIONS: AddEventListenerOptions = { once: true, capture: true, passive: true };

const GATES = new WeakMap<Document, PointerGateState>();

function listen(state: PointerGateState, kind: 'keydown' | 'pointermove'): void {
  state.pendingListener = kind;
  if (kind === 'keydown') {
    state.doc.addEventListener('keydown', state.onKeydown, KEYDOWN_OPTIONS);
    return;
  }
  state.doc.addEventListener('pointermove', state.onPointermove, POINTERMOVE_OPTIONS);
}

function disarm(state: PointerGateState): void {
  state.armed = false;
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
    installed: false,
    armed: true,
    pendingListener: null,
    onKeydown: () => disarm(state),
    onPointermove: (event: Event) => arm(state, event),
  };
  GATES.set(doc, state);
  return state;
}

function install(state: PointerGateState): void {
  if (state.installed) {
    return;
  }
  state.installed = true;
  listen(state, state.armed ? 'keydown' : 'pointermove');
}

/**
 * @internal
 * Pointer gate shared by `CngxOption` and the menu item core: an item's
 * `pointerenter` highlights only once the pointer has moved since the last
 * key press. A panel opened by keyboard under a resting pointer then keeps
 * the keyboard-defined highlight (Alt+ArrowDown opens without one), and the
 * first real move over an item highlights it.
 *
 * Why movement: Firefox and WebKit fire `pointerenter` on an element that a
 * layout change places under a parked pointer, but no engine fires
 * `pointermove` for a layout change. A `pointerenter` while disarmed is
 * ignored. The arming `pointermove` highlights the first registered item on
 * its `composedPath()` itself, because the boundary events around it are not
 * reliable: Chromium fires `pointerenter` before `pointermove` on the first
 * real move, and sometimes fires none at all when the item appeared under
 * the pointer through a keyboard open.
 *
 * Cost: no continuous listener. Per document exactly one one-shot capture
 * listener is pending: `keydown` while armed, `pointermove` while disarmed.
 * Under zone.js each fire runs one change-detection pass, so once per switch
 * between keyboard and pointer, never per key or per move. Items add no
 * listener; each registers its host in a per-document `WeakMap` until it is
 * destroyed, a `pointerenter` costs one boolean read, and the arming move one
 * lookup per element on its path. The state lives on the document for its
 * lifetime, so a key pressed while no item is mounted still disarms. Without
 * a `defaultView` (SSR) the gate passes every enter through.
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
  install(state);
  state.items.set(host, { disabled, highlight });
  inject(DestroyRef).onDestroy(() => state.items.delete(host));
  return {
    enter(): void {
      install(state);
      if (!state.armed) {
        return;
      }
      highlight();
    },
  };
}

/**
 * @internal - test hook. Removes the pending one-shot listener of `doc` and
 * returns its gate to the not-installed, armed state in place, so specs
 * sharing one jsdom document start from a clean gate. Registered items stay
 * registered. Do not call from production code.
 */
export function __resetPointerGate(doc: Document): void {
  const state = GATES.get(doc);
  if (!state) {
    return;
  }
  if (state.pendingListener === 'keydown') {
    doc.removeEventListener('keydown', state.onKeydown, KEYDOWN_OPTIONS);
  }
  if (state.pendingListener === 'pointermove') {
    doc.removeEventListener('pointermove', state.onPointermove, POINTERMOVE_OPTIONS);
  }
  state.installed = false;
  state.armed = true;
  state.pendingListener = null;
}
