import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';

import { CngxPopover } from '@cngx/common/popover';

import { CngxSelectAnnouncer } from '../announcer';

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

    it('pessimistic success announces the pick before the close', () => {
      const { m, pending } = setup('pessimistic');
      m.pickAt(0);
      const hide = vi.spyOn(
        m.fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover),
        'hide',
      );
      const announce = vi.spyOn(TestBed.inject(CngxSelectAnnouncer), 'announce');
      announce.mockClear();
      resolve(m, pending());
      expect(m.events.some((e) => e.name === 'selectionChange')).toBe(true);
      expect(announce).toHaveBeenCalled();
      expect(hide).toHaveBeenCalled();
      expect(Math.max(...announce.mock.invocationCallOrder)).toBeLessThan(
        Math.min(...hide.mock.invocationCallOrder),
      );
    });

    it('pessimistic pick stays open after a commit error', () => {
      const { m, pending } = setup('pessimistic');
      m.pickAt(0);
      pending().error('server down');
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
