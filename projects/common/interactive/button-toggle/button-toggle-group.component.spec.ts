import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { describe, expect, it, vi } from 'vitest';
import { CngxRovingTabindex } from '@cngx/common/a11y';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxButtonMultiToggleGroup } from './button-multi-toggle-group.component';
import { CngxButtonToggleGroup } from './button-toggle-group.component';
import { CNGX_BUTTON_TOGGLE_GROUP } from './button-toggle-group.token';
import { CngxButtonToggle } from './button-toggle.directive';

@Component({
  template: `
    <cngx-button-toggle-group label="Layout" [(value)]="v" [disabled]="off()">
      <button cngxButtonToggle value="grid">Grid</button>
      <button cngxButtonToggle value="list">List</button>
      <button cngxButtonToggle value="table" [disabled]="cOff()">Table</button>
    </cngx-button-toggle-group>
  `,
  imports: [CngxButtonToggleGroup, CngxButtonToggle],
})
class Host {
  v = signal<string | undefined>(undefined);
  off = signal(false);
  cOff = signal(false);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(By.directive(CngxButtonToggleGroup));
  const toggleDes = fixture.debugElement.queryAll(By.directive(CngxButtonToggle));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxButtonToggleGroup),
    groupEl: groupDe.nativeElement as HTMLElement,
    toggles: toggleDes.map((de) => ({
      dir: de.injector.get(CngxButtonToggle),
      el: de.nativeElement as HTMLElement,
    })),
    groupDe,
  };
}

describe('CngxButtonToggleGroup + CngxButtonToggle (single mode)', () => {
  it('group provides CNGX_BUTTON_TOGGLE_GROUP and CNGX_CONTROL_VALUE useExisting', () => {
    const { group, groupDe } = setup();
    expect(groupDe.injector.get(CNGX_BUTTON_TOGGLE_GROUP)).toBe(group);
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('renders role="radiogroup" on the group and aria-checked on each leaf', () => {
    const { groupEl, toggles } = setup();
    expect(groupEl.getAttribute('role')).toBe('radiogroup');
    toggles.forEach(({ el }) => {
      // role="radio" is what makes aria-checked a valid, non-dropped state.
      expect(el.getAttribute('role')).toBe('radio');
      expect(el.getAttribute('aria-checked')).toBe('false');
      expect(el.getAttribute('aria-selected')).toBeNull();
      // Mirror of the multi guard: a single-mode leaf carries no aria-pressed.
      expect(el.getAttribute('aria-pressed')).toBeNull();
    });
  });

  it('clicking a toggle sets the group value and reflects aria-checked', () => {
    const { fixture, host, toggles } = setup();
    toggles[1].el.click();
    fixture.detectChanges();
    expect(host.v()).toBe('list');
    expect(toggles[0].el.getAttribute('aria-checked')).toBe('false');
    expect(toggles[1].el.getAttribute('aria-checked')).toBe('true');
  });

  it('shows an aria-hidden check only on the checked toggle, outside its name', () => {
    const { fixture, host, toggles } = setup();
    const indicator = (el: HTMLElement) =>
      el.querySelector<HTMLElement>(':scope > .cngx-button-toggle__indicator');
    fixture.detectChanges();
    TestBed.flushEffects();
    toggles.forEach(({ el }) => expect(indicator(el)).toBeNull());

    host.v.set('list');
    fixture.detectChanges();
    TestBed.flushEffects();
    const checked = indicator(toggles[1].el);
    expect(toggles[1].el.firstElementChild).toBe(checked);
    expect(checked?.getAttribute('aria-hidden')).toBe('true');
    expect(checked?.querySelector('svg.cngx-button-toggle__indicator-svg')).not.toBeNull();
    expect(toggles[1].el.textContent?.trim()).toBe('List');
    expect(indicator(toggles[0].el)).toBeNull();

    host.v.set('grid');
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(indicator(toggles[1].el)).toBeNull();
    expect(indicator(toggles[0].el)).not.toBeNull();
  });

  it('Space and Enter keydown alone change nothing: the native button click carries the pick', () => {
    const { fixture, host, toggles } = setup();
    // jsdom does not synthesize the click a real button fires for Space / Enter.
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    toggles[0].el.dispatchEvent(space);
    toggles[1].el.dispatchEvent(enter);
    fixture.detectChanges();
    expect(host.v()).toBeUndefined();
    expect(space.defaultPrevented).toBe(false);
    expect(enter.defaultPrevented).toBe(false);
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.v()).toBe('grid');
  });

  it('a navigation keydown selects the newly-focused leaf through the roving hook (W3C APG auto-select)', () => {
    const { fixture, host, groupEl, toggles } = setup();
    groupEl.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()).toBe('list');
    expect(toggles[1].el.getAttribute('aria-checked')).toBe('true');
  });

  it('Tab-into-group does NOT auto-select (no preceding navigation key)', () => {
    const { group, host } = setup();
    expect(group.consumePendingArrowSelect('grid')).toBe(false);
    expect(host.v()).toBeUndefined();
  });

  it('an arrow press inside a disabled group does not select on a later focus', () => {
    const { fixture, host, groupEl, toggles } = setup();
    document.body.appendChild(fixture.nativeElement);
    try {
      host.off.set(true);
      fixture.detectChanges();
      toggles[0].el.focus();
      groupEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      expect(document.activeElement).toBe(toggles[1].el);
      expect(host.v()).toBeUndefined();

      host.off.set(false);
      fixture.detectChanges();
      toggles[1].el.blur();
      toggles[1].el.focus();
      fixture.detectChanges();
      expect(host.v()).toBeUndefined();
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('consumePendingArrowSelect refuses a disabled leaf but still clears the flag', () => {
    const { host, group, groupDe } = setup();
    const roving = groupDe.injector.get(CngxRovingTabindex);
    const consume = vi.spyOn(roving, 'consumeNavigationKey').mockReturnValue(true);

    expect(group.consumePendingArrowSelect('grid', true)).toBe(false);
    expect(consume).toHaveBeenCalledTimes(1);
    expect(host.v()).toBeUndefined();

    expect(group.consumePendingArrowSelect('grid', false)).toBe(true);
    expect(host.v()).toBe('grid');
  });

  it('first ArrowRight from a freshly-focused group selects leaf N for every press (#135)', () => {
    const { fixture, host, groupEl, toggles } = setup();
    // Real chain (no manual consume): roving moves focus and raises its
    // navigation hook BEFORE the leaf (focus) handler runs, so the first press
    // is no longer dropped. Needs a connected element for .focus() to fire.
    document.body.appendChild(fixture.nativeElement);
    try {
      toggles[0].el.focus();
      expect(host.v()).toBeUndefined();

      const arrowRight = () =>
        groupEl.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
        );

      arrowRight();
      fixture.detectChanges();
      expect(host.v()).toBe('list');
      expect(toggles[1].el.getAttribute('aria-checked')).toBe('true');

      arrowRight();
      fixture.detectChanges();
      expect(host.v()).toBe('table');
      expect(toggles[2].el.getAttribute('aria-checked')).toBe('true');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('group disabled cascades to toggleDisabled and blocks click + ARIA', () => {
    const { fixture, host, toggles } = setup();
    host.off.set(true);
    fixture.detectChanges();
    toggles.forEach(({ el }) =>
      expect(el.getAttribute('aria-disabled')).toBe('true'),
    );
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.v()).toBeUndefined();
  });

  it('per-toggle disabled blocks only that leaf', () => {
    const { fixture, host, toggles } = setup();
    host.cOff.set(true);
    fixture.detectChanges();
    expect(toggles[2].el.getAttribute('aria-disabled')).toBe('true');
    toggles[2].el.click();
    fixture.detectChanges();
    expect(host.v()).toBeUndefined();
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.v()).toBe('grid');
  });

  for (const source of ['group', 'toggle'] as const) {
    it(`a ${source}-disabled leaf renders aria-disabled only, stays focusable and refuses activation`, () => {
      const { fixture, host, toggles } = setup();
      document.body.appendChild(fixture.nativeElement);
      try {
        (source === 'group' ? host.off : host.cOff).set(true);
        fixture.detectChanges();
        const { el } = toggles[2];
        expect(el.hasAttribute('disabled')).toBe(false);
        expect(el.getAttribute('aria-disabled')).toBe('true');

        el.focus();
        expect(document.activeElement).toBe(el);

        let consumerClicks = 0;
        el.addEventListener('click', () => consumerClicks++);
        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        fixture.detectChanges();
        expect(consumerClicks).toBe(0);
        expect(host.v()).toBeUndefined();
        expect(el.getAttribute('aria-checked')).toBe('false');
      } finally {
        fixture.nativeElement.remove();
      }
    });
  }

  it('aria-busy reflects state.status() === "loading" reactively', () => {
    @Component({
      template: `
        <cngx-button-toggle-group label="Async" [state]="state">
          <button cngxButtonToggle value="x">X</button>
        </cngx-button-toggle-group>
      `,
      imports: [CngxButtonToggleGroup, CngxButtonToggle],
    })
    class StateHost {
      readonly state: ManualAsyncState<string> = createManualState<string>();
    }

    const fixture = TestBed.createComponent(StateHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxButtonToggleGroup))
      .nativeElement as HTMLElement;
    expect(groupEl.getAttribute('aria-busy')).toBeNull();

    fixture.componentInstance.state.set('loading');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBe('true');

    fixture.componentInstance.state.setSuccess('ok');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBeNull();
  });

  it('CngxButtonToggle binds [attr.aria-describedby] reactively from cngxDescribedBy input', () => {
    @Component({
      template: `
        <cngx-button-toggle-group label="Layout" [(value)]="v">
          <button cngxButtonToggle value="grid" [cngxDescribedBy]="hint()">
            Grid
          </button>
        </cngx-button-toggle-group>
      `,
      imports: [CngxButtonToggleGroup, CngxButtonToggle],
    })
    class DescribedHost {
      v = signal<string | undefined>(undefined);
      hint = signal<string | null>(null);
    }

    const fixture = TestBed.createComponent(DescribedHost);
    fixture.detectChanges();
    const buttonEl = fixture.debugElement.query(By.directive(CngxButtonToggle))
      .nativeElement as HTMLElement;
    expect(buttonEl.getAttribute('aria-describedby')).toBeNull();

    fixture.componentInstance.hint.set('reason-1');
    fixture.detectChanges();
    expect(buttonEl.getAttribute('aria-describedby')).toBe('reason-1');
  });

  it('CNGX_CONTROL_VALUE.value carries the single ModelSignal<T | undefined> shape', () => {
    const { fixture, host, groupDe } = setup();
    const cv = groupDe.injector.get(CNGX_CONTROL_VALUE);
    expect(cv.value()).toBeUndefined();
    cv.value.set('grid');
    fixture.detectChanges();
    expect(host.v()).toBe('grid');
  });

  it('CngxButtonToggle (without parent group) throws a dev-mode error', () => {
    @Component({
      template: `<button cngxButtonToggle [value]="'x'">X</button>`,
      imports: [CngxButtonToggle],
    })
    class Orphan {}

    expect(() => {
      TestBed.createComponent(Orphan).detectChanges();
    }).toThrow(
      expect.objectContaining({
        name: 'CngxRuntimeError',
        code: 'CNGX1053',
        message: expect.stringMatching(/^CNGX1053: \[cngxButtonToggle\] must be placed inside <cngx-button-toggle-group>/),
      }),
    );
  });

  it('CngxButtonToggle with both single AND multi parents throws (exactly-one contract)', () => {
    @Component({
      template: `
        <cngx-button-toggle-group label="Outer" [(value)]="v">
          <cngx-button-multi-toggle-group label="Inner" [(selectedValues)]="m">
            <button cngxButtonToggle value="x">X</button>
          </cngx-button-multi-toggle-group>
        </cngx-button-toggle-group>
      `,
      imports: [
        CngxButtonToggleGroup,
        CngxButtonMultiToggleGroup,
        CngxButtonToggle,
      ],
    })
    class DualParent {
      v = signal<string | undefined>(undefined);
      m = signal<string[]>([]);
    }

    expect(() => {
      TestBed.createComponent(DualParent).detectChanges();
    }).toThrow(
      expect.objectContaining({
        name: 'CngxRuntimeError',
        code: 'CNGX1052',
        message: expect.stringMatching(
          /^CNGX1052: \[cngxButtonToggle\] both a single and a multi toggle group/,
        ),
      }),
    );
  });

  it('reports empty for a null value (forms reset)', () => {
    const { fixture, host, group } = setup();
    host.v.set('list');
    fixture.detectChanges();
    expect(group.empty()).toBe(false);

    host.v.set(null as unknown as string);
    fixture.detectChanges();
    expect(group.empty()).toBe(true);
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects invalid() alone (no form-field host)', () => {
      @Component({
        template: `<cngx-button-toggle-group label="L" [(invalid)]="bad"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-toggle-group>`,
        imports: [CngxButtonToggleGroup, CngxButtonToggle],
      })
      class InvalidHost {
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(InvalidHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxButtonToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBeNull();
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-button-toggle-group label="L"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-toggle-group>`,
        imports: [CngxButtonToggleGroup, CngxButtonToggle],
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
      control.set(fixture.debugElement.query(By.directive(CngxButtonToggleGroup)).injector.get(CngxButtonToggleGroup));
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxButtonToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage tracks errorMessageId regardless of invalid state when bound', () => {
      @Component({
        template: `<cngx-button-toggle-group label="L" [errorMessageId]="msgId()" [(invalid)]="bad"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-toggle-group>`,
        imports: [CngxButtonToggleGroup, CngxButtonToggle],
      })
      class MsgHost {
        msgId = signal<string | null>('btg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxButtonToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('btg-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('btg-err');
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-button-toggle-group label="Discovered" /> `,
  imports: [CngxButtonToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-button-toggle-group label="Override" [state]="inputState" /> `,
  imports: [CngxButtonToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-button-toggle-group label="Bare" state /> `,
  imports: [CngxButtonToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxButtonToggleGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxButtonToggleGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxButtonToggleGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxButtonToggleGroup)).nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});

describe('CngxButtonToggleGroup tab stop on the selected toggle', () => {
  function settle(fixture: { detectChanges(): void }): void {
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  function stops(toggles: readonly { el: HTMLElement }[]): string {
    return toggles.map(({ el }) => el.getAttribute('tabindex')).join(',');
  }

  it('puts the tab stop on the selected third toggle', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.v.set('table');
    settle(fixture);
    const toggles = fixture.debugElement
      .queryAll(By.directive(CngxButtonToggle))
      .map((de) => ({ el: de.nativeElement as HTMLElement }));
    expect(stops(toggles)).toBe('-1,-1,0');
  });

  it('moves the tab stop when the value changes while focus is outside', () => {
    const { fixture, host, toggles } = setup();
    settle(fixture);
    expect(stops(toggles)).toBe('0,-1,-1');
    host.v.set('list');
    settle(fixture);
    expect(stops(toggles)).toBe('-1,0,-1');
  });
});

@Component({
  template: `
    <cngx-button-toggle-group label="Layout" [(value)]="v" [orientation]="orientation()">
      <button cngxButtonToggle value="grid">Grid</button>
      <button cngxButtonToggle value="list">List</button>
      <button cngxButtonToggle value="table">Table</button>
    </cngx-button-toggle-group>
  `,
  imports: [CngxButtonToggleGroup, CngxButtonToggle],
})
class OrientationHost {
  v = signal<string | undefined>(undefined);
  orientation = signal<'horizontal' | 'vertical'>('horizontal');
}

describe('CngxButtonToggleGroup arrow axis', () => {
  function setupAxis(orientation: 'horizontal' | 'vertical') {
    const fixture = TestBed.createComponent(OrientationHost);
    fixture.componentInstance.orientation.set(orientation);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxButtonToggleGroup))
      .nativeElement as HTMLElement;
    const press = (key: string): void => {
      groupEl.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    return { host: fixture.componentInstance, groupEl, press };
  }

  it('selects the next toggle on ArrowDown in a horizontal group', () => {
    const { host, groupEl, press } = setupAxis('horizontal');
    press('ArrowDown');
    expect(host.v()).toBe('list');
    expect(groupEl.getAttribute('aria-orientation')).toBe('horizontal');
    expect(groupEl.classList.contains('cngx-button-toggle-group--horizontal')).toBe(true);
  });

  it('selects the next toggle on ArrowRight in a vertical group', () => {
    const { host, groupEl, press } = setupAxis('vertical');
    press('ArrowRight');
    expect(host.v()).toBe('list');
    expect(groupEl.getAttribute('aria-orientation')).toBe('vertical');
    expect(groupEl.classList.contains('cngx-button-toggle-group--horizontal')).toBe(false);
  });
});
