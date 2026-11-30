import { Component, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { describe, expect, it } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CngxCheckbox } from '../checkbox/checkbox.component';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxCheckboxGroup } from './checkbox-group.component';

const POOL: readonly string[] = ['a', 'b', 'c'];

function navSetup<H>(hostType: Type<H>) {
  const fixture = TestBed.createComponent(hostType);
  fixture.detectChanges();
  TestBed.flushEffects();
  const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
    .nativeElement as HTMLElement;
  const checkboxes = fixture.debugElement
    .queryAll(By.directive(CngxCheckbox))
    .map((de) => de.nativeElement as HTMLElement);
  return { fixture, host: fixture.componentInstance, groupEl, checkboxes };
}

function keydown(el: HTMLElement, key: string): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

@Component({
  template: `
    <cngx-checkbox-group
      label="Notifications"
      [(selectedValues)]="picked"
      [allValues]="pool"
      [disabled]="off()"
      [errorMessageId]="errorId()"
    />
  `,
  imports: [CngxCheckboxGroup],
})
class Host {
  readonly pool = POOL;
  picked = signal<string[]>([]);
  off = signal(false);
  errorId = signal<string | null>(null);
}

@Component({
  template: `
    <cngx-checkbox
      [value]="group.allSelected()"
      [indeterminate]="group.someSelected()"
      (valueChange)="group.toggleAll()"
      >Select all</cngx-checkbox
    >
    <cngx-checkbox-group
      #group="cngxCheckboxGroup"
      label="Pool"
      [(selectedValues)]="picked"
      [allValues]="pool"
    />
  `,
  imports: [CngxCheckbox, CngxCheckboxGroup],
})
class MasterHost {
  readonly pool = POOL;
  picked = signal<string[]>(['a']);
}

@Component({
  template: `
    <cngx-checkbox
      [value]="group.allSelected()"
      [indeterminate]="group.someSelected()"
      (valueChange)="group.toggleAll()"
      >Select all</cngx-checkbox
    >
    <cngx-checkbox-group
      #group="cngxCheckboxGroup"
      label="Pool"
      [(selectedValues)]="picked"
      [allValues]="pool"
    />
  `,
  imports: [CngxCheckbox, CngxCheckboxGroup],
})
class OutOfPoolMasterHost {
  readonly pool: readonly string[] = ['a', 'b'];
  picked = signal<string[]>(['zz']);
}

@Component({
  template: `
    <cngx-checkbox
      [value]="group.allSelected()"
      [indeterminate]="group.someSelected()"
      (valueChange)="group.toggleAll()"
      >Select all</cngx-checkbox
    >
    <cngx-checkbox-group
      #group="cngxCheckboxGroup"
      label="Locked"
      [allValues]="pool"
      [(selectedValues)]="picked"
      [disabled]="true"
    >
      @for (opt of pool; track opt) {
        <cngx-checkbox
          [value]="group.selectedValues().includes(opt)"
          (valueChange)="$event ? group.select(opt) : group.deselect(opt)"
          >{{ opt }}</cngx-checkbox
        >
      }
    </cngx-checkbox-group>
  `,
  imports: [CngxCheckbox, CngxCheckboxGroup],
})
class DisabledGroupHost {
  readonly pool = POOL;
  picked = signal<string[]>([]);
}

@Component({
  template: ` <cngx-checkbox-group label="Async" [state]="state" /> `,
  imports: [CngxCheckboxGroup],
})
class StateHost {
  readonly state: ManualAsyncState<string> = createManualState<string>();
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(By.directive(CngxCheckboxGroup));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxCheckboxGroup),
    groupEl: groupDe.nativeElement as HTMLElement,
    groupDe,
  };
}

describe('CngxCheckboxGroup', () => {
  it('renders role="group" with the required aria-label', () => {
    const { groupEl } = setup();
    expect(groupEl.getAttribute('role')).toBe('group');
    expect(groupEl.getAttribute('aria-label')).toBe('Notifications');
  });

  it('provides CNGX_CONTROL_VALUE via useExisting', () => {
    const { group, groupDe } = setup();
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('selectedValues two-way binds with the consumer model', () => {
    const { fixture, group, host } = setup();
    group.select('a');
    fixture.detectChanges();
    expect(host.picked()).toEqual(['a']);
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(2);
  });

  it('allSelected/someSelected/noneSelected derive from membership against allValues', () => {
    const { fixture, group, host } = setup();
    expect(group.noneSelected()).toBe(true);
    expect(group.someSelected()).toBe(false);
    expect(group.allSelected()).toBe(false);

    host.picked.set(['a']);
    fixture.detectChanges();
    expect(group.noneSelected()).toBe(false);
    expect(group.someSelected()).toBe(true);
    expect(group.allSelected()).toBe(false);

    host.picked.set(['a', 'b', 'c']);
    fixture.detectChanges();
    expect(group.noneSelected()).toBe(false);
    expect(group.someSelected()).toBe(false);
    expect(group.allSelected()).toBe(true);
  });

  it('toggleAll picks all when partial; clears all when full (idempotent)', () => {
    const { fixture, group, host } = setup();
    group.toggleAll();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['a', 'b', 'c']);
    group.toggleAll();
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
  });

  it('master checkbox bound to allSelected + someSelected reads aria-checked="mixed" when partial', () => {
    const fixture = TestBed.createComponent(MasterHost);
    fixture.detectChanges();
    const checkboxEl = fixture.debugElement.query(By.directive(CngxCheckbox))
      .nativeElement as HTMLElement;
    expect(checkboxEl.getAttribute('aria-checked')).toBe('mixed');

    fixture.componentInstance.picked.set(['a', 'b', 'c']);
    fixture.detectChanges();
    expect(checkboxEl.getAttribute('aria-checked')).toBe('true');

    fixture.componentInstance.picked.set([]);
    fixture.detectChanges();
    expect(checkboxEl.getAttribute('aria-checked')).toBe('false');
  });

  it('master ignores selected values outside allValues (never sticks on mixed)', () => {
    const fixture = TestBed.createComponent(OutOfPoolMasterHost);
    fixture.detectChanges();
    const masterEl = fixture.debugElement.query(By.directive(CngxCheckbox))
      .nativeElement as HTMLElement;
    expect(masterEl.getAttribute('aria-checked')).toBe('false');

    masterEl.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.picked()).toEqual(['zz', 'a', 'b']);
    expect(masterEl.getAttribute('aria-checked')).toBe('true');

    masterEl.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.picked()).toEqual(['zz']);
    expect(masterEl.getAttribute('aria-checked')).toBe('false');
  });

  it('select / deselect are idempotent and respect disabled', () => {
    const { fixture, group, host } = setup();
    group.select('a');
    group.select('a');
    fixture.detectChanges();
    expect(host.picked()).toEqual(['a']);

    group.deselect('a');
    group.deselect('a');
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);

    host.off.set(true);
    fixture.detectChanges();
    group.select('a');
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
  });

  it('disabled cascades aria-disabled on the host', () => {
    const { fixture, host, groupEl } = setup();
    expect(groupEl.getAttribute('aria-disabled')).toBeNull();
    host.off.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-disabled')).toBe('true');
  });

  it('a disabled group locks its projected leaves (aria-disabled, no flip)', () => {
    const fixture = TestBed.createComponent(DisabledGroupHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
      .nativeElement as HTMLElement;
    const leaves = Array.from(groupEl.querySelectorAll<HTMLElement>('cngx-checkbox'));
    expect(leaves.length).toBe(3);
    for (const leaf of leaves) {
      expect(leaf.getAttribute('aria-disabled')).toBe('true');
    }

    leaves[0].click();
    fixture.detectChanges();
    expect(leaves[0].getAttribute('aria-checked')).toBe('false');
    expect(fixture.componentInstance.picked()).toEqual([]);
  });

  it('a master checkbox outside the disabled group is not locked by it', () => {
    const fixture = TestBed.createComponent(DisabledGroupHost);
    fixture.detectChanges();
    const masterEl = fixture.debugElement.query(By.directive(CngxCheckbox))
      .nativeElement as HTMLElement;
    expect(masterEl.closest('cngx-checkbox-group')).toBeNull();
    expect(masterEl.hasAttribute('aria-disabled')).toBe(false);
  });

  it('aria-required / aria-invalid / aria-errormessage are reactive and gated symmetrically', () => {
    const { fixture, group, host, groupEl } = setup();
    expect(groupEl.getAttribute('aria-required')).toBeNull();
    expect(groupEl.getAttribute('aria-invalid')).toBeNull();
    expect(groupEl.getAttribute('aria-errormessage')).toBeNull();

    group.required.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-required')).toBe('true');

    host.errorId.set('err-1');
    group.invalid.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    expect(groupEl.getAttribute('aria-errormessage')).toBe('err-1');

    group.invalid.set(false);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-invalid')).toBeNull();
    expect(groupEl.getAttribute('aria-errormessage')).toBeNull();
  });

  it('aria-busy reflects state.status() === "loading" reactively', () => {
    const fixture = TestBed.createComponent(StateHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
      .nativeElement as HTMLElement;
    expect(groupEl.getAttribute('aria-busy')).toBeNull();

    fixture.componentInstance.state.set('loading');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBe('true');

    fixture.componentInstance.state.setSuccess('ok');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBeNull();
  });

  it('keyFn enables stable membership across re-emissions of object-valued items', () => {
    interface User {
      readonly id: number;
      readonly name: string;
    }

    @Component({
      template: `
        <cngx-checkbox-group
          label="Users"
          [keyFn]="byId"
          [allValues]="pool()"
          [(selectedValues)]="picked"
        />
      `,
      imports: [CngxCheckboxGroup],
    })
    class ObjectHost {
      readonly byId = (u: User): number => u.id;
      pool = signal<readonly User[]>([
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ]);
      picked = signal<User[]>([]);
    }

    const fixture = TestBed.createComponent(ObjectHost);
    fixture.detectChanges();
    const group = fixture.debugElement
      .query(By.directive(CngxCheckboxGroup))
      .injector.get(CngxCheckboxGroup) as CngxCheckboxGroup<User>;

    const alice = fixture.componentInstance.pool()[0];
    group.select(alice);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(1);

    // Refetch with a fresh reference for the same id; membership must hold.
    fixture.componentInstance.picked.set([
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
    ]);
    fixture.componentInstance.pool.set([
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
    ]);
    fixture.detectChanges();
    expect(group.allSelected()).toBe(true);
  });

  it('selected snapshot stays structurally equal across equal-array re-emissions', () => {
    const { fixture, group, host } = setup();
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    const first = group.selectedCount();
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(first);
  });

  it('renders a null selectedValues binding as an empty selection (forms reset)', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.picked.set(null as unknown as string[]);

    expect(() => fixture.detectChanges()).not.toThrow();

    const group = fixture.debugElement
      .query(By.directive(CngxCheckboxGroup))
      .injector.get(CngxCheckboxGroup);
    expect(group.empty()).toBe(true);
    expect(group.selectedCount()).toBe(0);
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-checkbox-group [allValues]="vs"
          ><cngx-checkbox [value]="false">A</cngx-checkbox></cngx-checkbox-group
        >`,
        imports: [CngxCheckboxGroup, CngxCheckbox],
        providers: [
          {
            provide: CNGX_FORM_FIELD_HOST,
            useValue: {
              showError: () => true,
              markAsTouched: () => undefined,
              control,
            },
          },
        ],
      })
      class FieldHost {
        vs = ['a'];
      }
      const fixture = TestBed.createComponent(FieldHost);
      control.set(fixture.debugElement.query(By.directive(CngxCheckboxGroup)).injector.get(CngxCheckboxGroup));
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage emits errorMessageId when invalid()', () => {
      @Component({
        template: `<cngx-checkbox-group
          [allValues]="vs"
          [errorMessageId]="msgId()"
          [(invalid)]="bad"
          ><cngx-checkbox [value]="false">A</cngx-checkbox></cngx-checkbox-group
        >`,
        imports: [CngxCheckboxGroup, CngxCheckbox],
      })
      class MsgHost {
        vs = ['a'];
        msgId = signal<string | null>('cbg-err');
        bad = signal(true);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('cbg-err');
    });

    it('aria-errormessage is null when neither invalid() nor errorState() is set', () => {
      @Component({
        template: `<cngx-checkbox-group
          [allValues]="vs"
          [errorMessageId]="msgId()"
          [(invalid)]="bad"
          ><cngx-checkbox [value]="false">A</cngx-checkbox></cngx-checkbox-group
        >`,
        imports: [CngxCheckboxGroup, CngxCheckbox],
      })
      class MsgHost {
        vs = ['a'];
        msgId = signal<string | null>('cbg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBeNull();

      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('cbg-err');
    });
  });

  describe('roving keyboard navigation', () => {
    @Component({
      template: `
        <cngx-checkbox-group label="Picks" [orientation]="orientation()">
          <cngx-checkbox>A</cngx-checkbox>
          <cngx-checkbox [disabled]="bOff()">B</cngx-checkbox>
          <cngx-checkbox>C</cngx-checkbox>
        </cngx-checkbox-group>
      `,
      imports: [CngxCheckboxGroup, CngxCheckbox],
    })
    class NavHost {
      bOff = signal(false);
      orientation = signal<'horizontal' | 'vertical'>('vertical');
    }

    it('ArrowDown advances tabindex ownership to the next leaf (vertical orientation)', () => {
      const { fixture, groupEl, checkboxes } = navSetup(NavHost);
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');

      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('0');
    });

    it('ArrowUp moves tabindex ownership to the previous leaf', () => {
      const { fixture, groupEl, checkboxes } = navSetup(NavHost);
      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[1].getAttribute('tabindex')).toBe('0');

      keydown(groupEl, 'ArrowUp');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
    });

    it('Home / End jump to first / last leaf', () => {
      const { fixture, groupEl, checkboxes } = navSetup(NavHost);
      keydown(groupEl, 'End');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[2].getAttribute('tabindex')).toBe('0');

      keydown(groupEl, 'Home');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
    });

    it('disabled leaf is skipped by arrow nav (parallel to radio-group precedent)', () => {
      const { fixture, host, groupEl, checkboxes } = navSetup(NavHost);
      host.bOff.set(true);
      fixture.detectChanges();
      TestBed.flushEffects();

      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[2].getAttribute('tabindex')).toBe('0');
    });

    it('horizontal orientation activates ArrowRight / ArrowLeft and ignores ArrowDown / ArrowUp', () => {
      const { fixture, host, groupEl, checkboxes } = navSetup(NavHost);
      host.orientation.set('horizontal');
      fixture.detectChanges();
      TestBed.flushEffects();

      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');

      keydown(groupEl, 'ArrowRight');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[1].getAttribute('tabindex')).toBe('0');

      keydown(groupEl, 'ArrowLeft');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
    });
  });

  describe('roving keyboard navigation without an [orientation] binding', () => {
    @Component({
      template: `
        <cngx-checkbox-group label="Picks">
          <cngx-checkbox>A</cngx-checkbox>
          <cngx-checkbox>B</cngx-checkbox>
          <cngx-checkbox>C</cngx-checkbox>
        </cngx-checkbox-group>
      `,
      imports: [CngxCheckboxGroup, CngxCheckbox],
    })
    class UnboundNavHost {}

    it('ArrowDown advances tabindex ownership on the default vertical layout', () => {
      const { fixture, groupEl, checkboxes } = navSetup(UnboundNavHost);
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');

      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('0');
    });

    it('ArrowRight does not move tabindex ownership on the default vertical layout', () => {
      const { fixture, groupEl, checkboxes } = navSetup(UnboundNavHost);

      keydown(groupEl, 'ArrowRight');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
    });
  });

  describe('roving keyboard navigation with a horizontal orientation set at creation', () => {
    @Component({
      template: `
        <cngx-checkbox-group label="Picks" orientation="horizontal">
          <cngx-checkbox>A</cngx-checkbox>
          <cngx-checkbox>B</cngx-checkbox>
          <cngx-checkbox>C</cngx-checkbox>
        </cngx-checkbox-group>
      `,
      imports: [CngxCheckboxGroup, CngxCheckbox],
    })
    class StaticNavHost {}

    @Component({
      template: `
        <cngx-checkbox-group label="Picks" [orientation]="'horizontal'">
          <cngx-checkbox>A</cngx-checkbox>
          <cngx-checkbox>B</cngx-checkbox>
          <cngx-checkbox>C</cngx-checkbox>
        </cngx-checkbox-group>
      `,
      imports: [CngxCheckboxGroup, CngxCheckbox],
    })
    class BoundNavHost {}

    it.each([
      { form: 'static attribute', host: StaticNavHost },
      { form: 'initial [orientation] binding', host: BoundNavHost },
    ])('$form: ArrowRight advances tabindex ownership and ArrowDown does not', ({ host }) => {
      const { fixture, groupEl, checkboxes } = navSetup(host);

      keydown(groupEl, 'ArrowDown');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');

      keydown(groupEl, 'ArrowRight');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(checkboxes[0].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('0');
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-checkbox-group label="Discovered" /> `,
  imports: [CngxCheckboxGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-checkbox-group label="Override" [state]="inputState" /> `,
  imports: [CngxCheckboxGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-checkbox-group label="Bare" state /> `,
  imports: [CngxCheckboxGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxCheckboxGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
      .nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBeNull();

    discoveredState.set('loading');
    fixture.detectChanges();
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });

  it('an explicit [state] binding wins over the discovered provider', () => {
    discoveredState.set('loading');
    const fixture = TestBed.createComponent(DiscoveryOverrideHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
      .nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBeNull();

    fixture.componentInstance.inputState.set('loading');
    fixture.detectChanges();
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });

  it('a bare state attribute is treated as unset and keeps the discovered fallback', () => {
    discoveredState.set('loading');
    const fixture = TestBed.createComponent(DiscoveryBareAttrHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxCheckboxGroup))
      .nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});
