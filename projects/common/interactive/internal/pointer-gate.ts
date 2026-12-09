import { DestroyRef, ElementRef, inject } from '@angular/core';

/**
 * @internal
 * The gate one list or menu item gets from {@link injectPointerGate}.
 */
export interface CngxPointerGate {
  /**
   * Route the item's `pointerenter` highlight through the gate. Armed: `highlight()`
   * runs at once. Disarmed: the enter is parked and replayed by the arming
   * `pointermove` when that move lands inside the item and `disabled()` is still false.
   */
  enter(disabled: () => boolean, highlight: () => void): void;
}

interface ParkedEnter {
  readonly el: HTMLElement;
  readonly disabled: () => boolean;
  readonly highlight: () => void;
}

interface PointerGateState {
  readonly doc: Document;
  installed: boolean;
  armed: boolean;
  pending: ParkedEnter | null;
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

// State and the next one-shot are settled before the replay runs, so a
// highlight that throws or dispatches events cannot leave the gate half-armed.
function arm(state: PointerGateState, event: Event): void {
  const parked = state.pending;
  state.armed = true;
  state.pending = null;
  listen(state, 'keydown');
  if (!parked || parked.disabled() || !event.composedPath().includes(parked.el)) {
    return;
  }
  parked.highlight();
}

function gateFor(doc: Document): PointerGateState {
  const existing = GATES.get(doc);
  if (existing) {
    return existing;
  }
  const state: PointerGateState = {
    doc,
    installed: false,
    armed: true,
    pending: null,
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
 * `pointermove` for a layout change. Chromium fires `pointerenter` before
 * `pointermove` on the first real move, so the arming move replays the
 * enter that was parked while disarmed when the move lands inside that item.
 *
 * Cost: no continuous listener. Per document exactly one one-shot capture
 * listener is pending: `keydown` while armed, `pointermove` while disarmed.
 * Under zone.js each fire runs one change-detection pass, so once per switch
 * between keyboard and pointer, never per key or per move. Items add no
 * listener; a `pointerenter` costs one boolean read. The state lives on the
 * document for its lifetime, so a key pressed while no item is mounted still
 * disarms. Without a `defaultView` (SSR) the gate passes every enter through.
 *
 * Call from an injection context (reads `ElementRef` and `DestroyRef`).
 */
export function injectPointerGate(): CngxPointerGate {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const doc = host.ownerDocument;
  if (!doc.defaultView) {
    return {
      enter: (_disabled, highlight) => highlight(),
    };
  }
  const state = gateFor(doc);
  install(state);
  inject(DestroyRef).onDestroy(() => {
    if (state.pending?.el === host) {
      state.pending = null;
    }
  });
  return {
    enter(disabled, highlight): void {
      install(state);
      if (state.armed) {
        highlight();
        return;
      }
      state.pending = { el: host, disabled, highlight };
    },
  };
}

/**
 * @internal - test hook. Removes the pending one-shot listener of `doc` and
 * returns its gate to the not-installed, armed state in place, so specs
 * sharing one jsdom document start from a clean gate. Do not call from
 * production code.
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
  state.pending = null;
  state.pendingListener = null;
}
