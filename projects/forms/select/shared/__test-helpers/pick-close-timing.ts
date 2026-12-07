import { afterEach, describe, expect, it } from 'vitest';
import { Subject } from 'rxjs';

import { KINDS, cleanupRoots, mount, type Mount } from './review-probe-host';

/**
 * Who closes the panel after a pick with a `commitAction`, on the pointer and
 * the keyboard path. The listbox trigger binds `[closeOnSelect]="false"` in
 * every scalar composite, so the composite alone decides: optimistic closes at
 * the pick, pessimistic stays open while pending and closes on success.
 *
 * @internal
 */
export function describePickCloseTiming(kindKey: 'select' | 'shell' | 'typeahead' | 'actionSelect'): void {
  const kind = KINDS[kindKey];

  describe(`${kind.name} - close timing after a pick with a commitAction`, () => {
    afterEach(() => cleanupRoots());

    function setup(mode: 'optimistic' | 'pessimistic'): { m: Mount; pending: () => Subject<unknown> } {
      let last: Subject<unknown> | null = null;
      const m = mount(kind, {
        mode,
        commit: () => {
          last = new Subject<unknown>();
          return last.asObservable();
        },
      });
      return { m, pending: () => last! };
    }

    function keyPick(m: Mount): void {
      const trigger = m.el.querySelector<HTMLElement>('[role="combobox"]')!;
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      m.settle();
      expect(m.v.panelOpen()).toBe(true);
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      m.settle();
    }

    function resolve(m: Mount, pending: Subject<unknown>): void {
      pending.next('red');
      pending.complete();
      m.settle();
    }

    it('pessimistic keyboard pick stays open while pending and closes on success', () => {
      const { m, pending } = setup('pessimistic');
      keyPick(m);
      expect(m.h.calls).toEqual(['red']);
      expect(m.v.panelOpen()).toBe(true);
      resolve(m, pending());
      expect(m.v.panelOpen()).toBe(false);
    });

    it('pessimistic pointer pick stays open while pending and closes on success', () => {
      const { m, pending } = setup('pessimistic');
      m.pickAt(0);
      expect(m.h.calls).toEqual(['red']);
      expect(m.v.panelOpen()).toBe(true);
      resolve(m, pending());
      expect(m.v.panelOpen()).toBe(false);
    });

    it('pessimistic pick stays open after a commit error', () => {
      const { m, pending } = setup('pessimistic');
      m.pickAt(0);
      pending().error(new Error('server down'));
      m.settle();
      expect(m.v.panelOpen()).toBe(true);
    });

    it('optimistic keyboard pick closes at the pick', () => {
      const { m } = setup('optimistic');
      keyPick(m);
      expect(m.h.calls).toEqual(['red']);
      expect(m.v.panelOpen()).toBe(false);
    });

    it('optimistic pointer pick closes at the pick', () => {
      const { m } = setup('optimistic');
      m.pickAt(0);
      expect(m.h.calls).toEqual(['red']);
      expect(m.v.panelOpen()).toBe(false);
    });
  });
}
