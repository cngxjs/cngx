import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxChip } from '@cngx/common/display';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { describe, expect, it } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CngxChipInGroup } from '../chip-in-group/chip-in-group.directive';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CNGX_CHIP_GROUP_HOST } from './chip-group-host.token';
import { CngxChipGroup } from './chip-group.component';

@Component({
  template: `
    <cngx-chip-group label="Size" [(selected)]="picked" [disabled]="off()">
      <cngx-chip cngxChipInGroup [value]="'sm'">Small</cngx-chip>
      <cngx-chip cngxChipInGroup [value]="'md'">Medium</cngx-chip>
      <cngx-chip cngxChipInGroup [value]="'lg'">Large</cngx-chip>
    </cngx-chip-group>
  `,
  imports: [CngxChip, CngxChipInGroup, CngxChipGroup],
})
class Host {
  picked = signal<string | undefined>(undefined);
  off = signal(false);
}

@Component({
  template: `<cngx-chip-group label="Async" [state]="state" />`,
  imports: [CngxChipGroup],
})
class StateHost {
  readonly state: ManualAsyncState<string> = createManualState<string>();
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(By.directive(CngxChipGroup));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxChipGroup) as CngxChipGroup<string>,
    groupEl: groupDe.nativeElement as HTMLElement,
    groupDe,
    chipEls: fixture.debugElement
      .queryAll(By.directive(CngxChipInGroup))
      .map((d) => d.nativeElement as HTMLElement),
  };
}

describe('CngxChipGroup', () => {
  it('renders role="listbox" with the bound aria-label', () => {
    const { groupEl } = setup();
    expect(groupEl.getAttribute('role')).toBe('listbox');
    expect(groupEl.getAttribute('aria-label')).toBe('Size');
  });

  it('provides BOTH CNGX_CHIP_GROUP_HOST and CNGX_CONTROL_VALUE via useExisting', () => {
    const { group, groupDe } = setup();
    expect(groupDe.injector.get(CNGX_CHIP_GROUP_HOST)).toBe(group);
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('selected two-way binds with the consumer model', () => {
    const { fixture, host, chipEls } = setup();
    chipEls[1].click();
    fixture.detectChanges();
    expect(host.picked()).toBe('md');
    expect(chipEls[1].getAttribute('aria-selected')).toBe('true');
  });

  it('toggle clears selection when re-clicking the active chip (single-mode)', () => {
    const { fixture, host, chipEls } = setup();
    chipEls[0].click();
    fixture.detectChanges();
    expect(host.picked()).toBe('sm');
    chipEls[0].click();
    fixture.detectChanges();
    expect(host.picked()).toBeUndefined();
  });

  it('only one chip is aria-selected at a time (single-select semantics)', () => {
    const { fixture, chipEls } = setup();
    chipEls[0].click();
    fixture.detectChanges();
    expect(chipEls[0].getAttribute('aria-selected')).toBe('true');
    expect(chipEls[1].getAttribute('aria-selected')).toBe('false');
    chipEls[1].click();
    fixture.detectChanges();
    expect(chipEls[0].getAttribute('aria-selected')).toBe('false');
    expect(chipEls[1].getAttribute('aria-selected')).toBe('true');
  });

  it('isSelected/toggle/remove from CngxChipGroupHost contract are exposed', () => {
    const { group } = setup();
    expect(group.isSelected('sm')).toBe(false);
    group.toggle('sm');
    expect(group.isSelected('sm')).toBe(true);
    group.remove('sm');
    expect(group.isSelected('sm')).toBe(false);
  });

  it('reports empty for a null selection (form reset)', () => {
    const { group } = setup();
    group.selected.set('sm');
    expect(group.empty()).toBe(false);
    group.selected.set(null as unknown as string);
    expect(group.empty()).toBe(true);
  });

  it('disabled cascades aria-disabled and blocks toggle/remove from leaves', () => {
    const { fixture, host, groupEl, chipEls } = setup();
    expect(groupEl.getAttribute('aria-disabled')).toBeNull();
    host.off.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-disabled')).toBe('true');
    chipEls[0].click();
    fixture.detectChanges();
    expect(host.picked()).toBeUndefined();
  });

  it('aria-busy reflects state.status() === "loading" reactively', () => {
    const fixture = TestBed.createComponent(StateHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxChipGroup))
      .nativeElement as HTMLElement;
    expect(groupEl.getAttribute('aria-busy')).toBeNull();
    fixture.componentInstance.state.set('loading');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBe('true');
    fixture.componentInstance.state.setSuccess('ok');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBeNull();
  });

  it('emits aria-orientation from orientation', () => {
    const { groupEl } = setup();
    expect(groupEl.classList.contains('cngx-chip-group--horizontal')).toBe(true);
    expect(groupEl.getAttribute('aria-orientation')).toBe('horizontal');

    @Component({
      template: `<cngx-chip-group label="L" orientation="vertical"
        ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
      >`,
      imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
    })
    class VerticalHost {}
    const fixture = TestBed.createComponent(VerticalHost);
    fixture.detectChanges();
    const vertical = fixture.debugElement.query(By.directive(CngxChipGroup))
      .nativeElement as HTMLElement;
    expect(vertical.getAttribute('aria-orientation')).toBe('vertical');
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects invalid() alone (no form-field host)', () => {
      @Component({
        template: `<cngx-chip-group label="L" [(invalid)]="bad"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
      })
      class InvalidHost {
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(InvalidHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBeNull();
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-chip-group label="L"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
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
        fixture.debugElement.query(By.directive(CngxChipGroup)).injector.get(CngxChipGroup),
      );
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage tracks errorMessageId regardless of invalid state when bound', () => {
      @Component({
        template: `<cngx-chip-group label="L" [errorMessageId]="msgId()" [(invalid)]="bad"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
      })
      class MsgHost {
        msgId = signal<string | null>('cg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxChipGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('cg-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('cg-err');
    });
  });

  describe('field wiring', () => {
    it('aria-required follows the required model reactively', () => {
      @Component({
        template: `<cngx-chip-group label="L" [required]="req()"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
      })
      class RequiredHost {
        req = signal(false);
      }
      const fixture = TestBed.createComponent(RequiredHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxChipGroup))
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
        template: `<cngx-chip-group [label]="label()" [labelledBy]="labelledBy()"
          ><cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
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
      const groupDe = fixture.debugElement.query(By.directive(CngxChipGroup));
      control.set(groupDe.injector.get(CngxChipGroup));
      fixture.detectChanges();
      const groupEl = groupDe.nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-labelledby')).toBe('f-label');

      fixture.componentInstance.label.set('Size');
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-labelledby')).toBeNull();

      fixture.componentInstance.labelledBy.set('ext');
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-labelledby')).toBe('ext');
    });

    it('a readonly field keeps the preselected chip on Delete and Backspace, chips stay focusable', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-chip-group label="Size" [(selected)]="picked"
          ><cngx-chip cngxChipInGroup [value]="'sm'">Small</cngx-chip
          ><cngx-chip cngxChipInGroup [value]="'md'">Medium</cngx-chip
          ><cngx-chip cngxChipInGroup [value]="'lg'">Large</cngx-chip></cngx-chip-group
        >`,
        imports: [CngxChipGroup, CngxChip, CngxChipInGroup],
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
        picked = signal<string | undefined>('md');
      }
      const fixture = TestBed.createComponent(ReadonlyHost);
      const groupDe = fixture.debugElement.query(By.directive(CngxChipGroup));
      const group = groupDe.injector.get(CngxChipGroup) as CngxChipGroup<string>;
      control.set(group);
      fixture.detectChanges();
      const groupEl = groupDe.nativeElement as HTMLElement;
      const chipEls = fixture.debugElement
        .queryAll(By.directive(CngxChipInGroup))
        .map((d) => d.nativeElement as HTMLElement);
      expect(groupEl.getAttribute('aria-readonly')).toBe('true');

      for (const key of ['Delete', 'Backspace']) {
        chipEls[1].dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
        fixture.detectChanges();
        expect(group.selected()).toBe('md');
        expect(fixture.componentInstance.picked()).toBe('md');
      }
      expect(chipEls.map((el) => el.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-chip-group label="Discovered" /> `,
  imports: [CngxChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-chip-group label="Override" [state]="inputState" /> `,
  imports: [CngxChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-chip-group label="Bare" state /> `,
  imports: [CngxChipGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxChipGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxChipGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxChipGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxChipGroup)).nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});
