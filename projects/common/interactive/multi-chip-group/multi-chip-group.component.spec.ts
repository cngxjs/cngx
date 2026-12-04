import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { CngxChip } from '@cngx/common/display';
import { describe, expect, it, vi } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CngxChipInGroup } from '../chip-in-group/chip-in-group.directive';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CNGX_CHIP_GROUP_HOST } from '../chip-group/chip-group-host.token';
import { CngxMultiChipGroup } from './multi-chip-group.component';

@Component({
  template: `
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="picked" [disabled]="off()">
      <cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip>
      <cngx-chip cngxChipInGroup [value]="'b'">B</cngx-chip>
      <cngx-chip cngxChipInGroup [value]="'c'">C</cngx-chip>
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxChipInGroup, CngxMultiChipGroup],
})
class Host {
  picked = signal<string[]>([]);
  off = signal(false);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(By.directive(CngxMultiChipGroup));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxMultiChipGroup) as CngxMultiChipGroup<string>,
    groupEl: groupDe.nativeElement as HTMLElement,
    groupDe,
    chipEls: fixture.debugElement
      .queryAll(By.directive(CngxChipInGroup))
      .map((d) => d.nativeElement as HTMLElement),
  };
}

describe('CngxMultiChipGroup', () => {
  it('renders role="listbox" with aria-multiselectable="true"', () => {
    const { groupEl } = setup();
    expect(groupEl.getAttribute('role')).toBe('listbox');
    expect(groupEl.getAttribute('aria-multiselectable')).toBe('true');
    expect(groupEl.getAttribute('aria-label')).toBe('Tags');
  });

  it('emits aria-orientation from orientation', () => {
    const { groupEl } = setup();
    expect(groupEl.getAttribute('aria-orientation')).toBe('horizontal');

    @Component({
      template: `<cngx-multi-chip-group label="L" orientation="vertical"
        ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
      >`,
      imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
    })
    class VerticalHost {}
    const fixture = TestBed.createComponent(VerticalHost);
    fixture.detectChanges();
    const vertical = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
      .nativeElement as HTMLElement;
    expect(vertical.getAttribute('aria-orientation')).toBe('vertical');
  });

  it('moves focus to the next chip when the focused chip leaves the list', async () => {
    @Component({
      template: `
        <cngx-multi-chip-group label="Tags" [(selectedValues)]="picked">
          @for (tag of tags(); track tag) {
            <cngx-chip cngxChipInGroup [value]="tag">{{ tag }}</cngx-chip>
          }
        </cngx-multi-chip-group>
      `,
      imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
    })
    class RemovalHost {
      readonly tags = signal(['a', 'b', 'c']);
      picked = signal<string[]>([]);
    }
    const fixture = TestBed.createComponent(RemovalHost);
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    try {
      settle();
      const chip = (label: string): HTMLElement =>
        fixture.debugElement
          .queryAll(By.directive(CngxChipInGroup))
          .map((d) => d.nativeElement as HTMLElement)
          .find((c) => c.textContent?.trim() === label)!;
      chip('b').focus();
      settle();
      fixture.componentInstance.tags.set(['a', 'c']);
      settle();
      await fixture.whenStable();
      settle();
      expect(document.activeElement).toBe(chip('c'));
    } finally {
      root.remove();
    }
  });

  it('provides BOTH CNGX_CHIP_GROUP_HOST and CNGX_CONTROL_VALUE via useExisting', () => {
    const { group, groupDe } = setup();
    expect(groupDe.injector.get(CNGX_CHIP_GROUP_HOST)).toBe(group);
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('selectedValues two-way binds; multi-select adds and removes independently', () => {
    const { fixture, host, chipEls } = setup();
    chipEls[0].click();
    chipEls[2].click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['a', 'c']);
    expect(chipEls[0].getAttribute('aria-selected')).toBe('true');
    expect(chipEls[1].getAttribute('aria-selected')).toBe('false');
    expect(chipEls[2].getAttribute('aria-selected')).toBe('true');
  });

  it('selectedCount derives from controller and stays in sync', () => {
    const { fixture, group, host } = setup();
    expect(group.selectedCount()).toBe(0);
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(2);
  });

  it('a null model renders without throwing and reports empty (P9)', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.picked.set(null as unknown as string[]);

    expect(() => fixture.detectChanges()).not.toThrow();

    const group = fixture.debugElement
      .query(By.directive(CngxMultiChipGroup))
      .injector.get(CngxMultiChipGroup) as CngxMultiChipGroup<string>;
    expect(group.empty()).toBe(true);
    expect(group.selectedCount()).toBe(0);
  });

  it('CngxChipGroupHost.toggle/remove from the contract round-trip through the controller', () => {
    const { fixture, group, host } = setup();
    group.toggle('a');
    group.toggle('b');
    fixture.detectChanges();
    expect(host.picked()).toEqual(['a', 'b']);
    group.remove('a');
    fixture.detectChanges();
    expect(host.picked()).toEqual(['b']);
  });

  it('disabled cascades aria-disabled and blocks toggle/remove from leaves', () => {
    const { fixture, host, groupEl, chipEls } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-disabled')).toBe('true');
    chipEls[0].click();
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
  });

  it('cascade-witness: selectedCount stable across structurally-equal selectedValues re-emissions', () => {
    const { fixture, group, host } = setup();
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    const witness = vi.fn(() => group.selectedCount());
    const probe = computed(witness);
    probe();
    const baseline = witness.mock.calls.length;
    // Fresh-but-equal array: same length + same per-entry references
    host.picked.set(['a', 'b']);
    fixture.detectChanges();
    probe();
    // The controller's structural-equal selected guard prevents
    // selectedCount from re-emitting; the computed read does NOT
    // re-trigger the witness.
    expect(witness.mock.calls.length).toBe(baseline);
  });

  it('keyFn enables stable membership across re-emissions of object-valued items', () => {
    interface Tag {
      readonly id: number;
      readonly label: string;
    }

    @Component({
      template: `
        <cngx-multi-chip-group label="Object Tags" [keyFn]="byId" [(selectedValues)]="picked">
          <cngx-chip cngxChipInGroup [value]="alice()">Alice</cngx-chip>
        </cngx-multi-chip-group>
      `,
      imports: [CngxChip, CngxChipInGroup, CngxMultiChipGroup],
    })
    class ObjHost {
      readonly byId = (t: Tag): number => t.id;
      alice = signal<Tag>({ id: 1, label: 'Alice' });
      picked = signal<Tag[]>([]);
    }

    const fixture = TestBed.createComponent(ObjHost);
    fixture.detectChanges();
    const group = fixture.debugElement
      .query(By.directive(CngxMultiChipGroup))
      .injector.get(CngxMultiChipGroup) as CngxMultiChipGroup<Tag>;
    const initial = fixture.componentInstance.alice();
    group.toggle(initial);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(1);
    // Refetch with fresh reference, same id; membership must hold.
    fixture.componentInstance.alice.set({ id: 1, label: 'Alice' });
    fixture.componentInstance.picked.set([{ id: 1, label: 'Alice' }]);
    fixture.detectChanges();
    expect(group.selectedCount()).toBe(1);
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects invalid() alone (no form-field host)', () => {
      @Component({
        template: `<cngx-multi-chip-group label="L" [(invalid)]="bad"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
      })
      class InvalidHost {
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(InvalidHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBeNull();
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-multi-chip-group label="L"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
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
      class FieldHost {}
      const fixture = TestBed.createComponent(FieldHost);
      control.set(
        fixture.debugElement
          .query(By.directive(CngxMultiChipGroup))
          .injector.get(CngxMultiChipGroup),
      );
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage tracks errorMessageId regardless of invalid state when bound', () => {
      @Component({
        template: `<cngx-multi-chip-group label="L" [errorMessageId]="msgId()" [(invalid)]="bad"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
      })
      class MsgHost {
        msgId = signal<string | null>('mcg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('mcg-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('mcg-err');
    });
  });

  describe('field wiring', () => {
    it('aria-required follows the required model reactively', () => {
      @Component({
        template: `<cngx-multi-chip-group label="L" [required]="req()"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
      })
      class RequiredHost {
        req = signal(false);
      }
      const fixture = TestBed.createComponent(RequiredHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-required')).toBeNull();
      fixture.componentInstance.req.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-required')).toBe('true');
      fixture.componentInstance.req.set(false);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-required')).toBeNull();
    });

    it('a set label drops the field label reference, an explicit labelledBy wins', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-multi-chip-group [label]="label()" [labelledBy]="labelledBy()"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
        providers: [
          {
            provide: CNGX_FORM_FIELD_HOST,
            useValue: {
              control,
              labelId: () => 'f-label',
              showError: () => false,
              markAsTouched: () => undefined,
            },
          },
        ],
      })
      class LabelHost {
        label = signal<string | undefined>(undefined);
        labelledBy = signal<string | undefined>(undefined);
      }
      const fixture = TestBed.createComponent(LabelHost);
      const groupDe = fixture.debugElement.query(By.directive(CngxMultiChipGroup));
      control.set(groupDe.injector.get(CngxMultiChipGroup));
      fixture.detectChanges();
      const groupEl = groupDe.nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-labelledby')).toBe('f-label');

      fixture.componentInstance.label.set('Tags');
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-labelledby')).toBeNull();

      fixture.componentInstance.labelledBy.set('ext');
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-labelledby')).toBe('ext');
    });

    it('a readonly field keeps the preselected chips on Delete and Backspace, chips stay focusable', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-multi-chip-group label="Tags" [(selectedValues)]="picked"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip
          ><cngx-chip cngxChipInGroup [value]="'b'">B</cngx-chip
          ><cngx-chip cngxChipInGroup [value]="'c'">C</cngx-chip></cngx-multi-chip-group
        >`,
        imports: [CngxMultiChipGroup, CngxChip, CngxChipInGroup],
        providers: [
          {
            provide: CNGX_FORM_FIELD_HOST,
            useValue: {
              control,
              readonly: () => true,
              showError: () => false,
              markAsTouched: () => undefined,
            },
          },
        ],
      })
      class ReadonlyHost {
        picked = signal<string[]>(['a', 'b']);
      }
      const fixture = TestBed.createComponent(ReadonlyHost);
      const groupDe = fixture.debugElement.query(By.directive(CngxMultiChipGroup));
      control.set(groupDe.injector.get(CngxMultiChipGroup));
      fixture.detectChanges();
      const groupEl = groupDe.nativeElement as HTMLElement;
      const chipEls = fixture.debugElement
        .queryAll(By.directive(CngxChipInGroup))
        .map((d) => d.nativeElement as HTMLElement);
      expect(groupEl.getAttribute('aria-readonly')).toBe('true');

      for (const chip of chipEls.slice(0, 2)) {
        for (const key of ['Delete', 'Backspace']) {
          chip.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
          fixture.detectChanges();
        }
      }
      expect(fixture.componentInstance.picked()).toEqual(['a', 'b']);
      const tabindexes = chipEls.map((el) => el.getAttribute('tabindex'));
      expect(tabindexes.filter((t) => t === '0')).toHaveLength(1);
      expect(tabindexes.filter((t) => t === '-1')).toHaveLength(2);
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-multi-chip-group label="Discovered" /> `,
  imports: [CngxMultiChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-multi-chip-group label="Override" [state]="inputState" /> `,
  imports: [CngxMultiChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-multi-chip-group label="Bare" state /> `,
  imports: [CngxMultiChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxMultiChipGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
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
    const el = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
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
    const el = fixture.debugElement.query(By.directive(CngxMultiChipGroup))
      .nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});
