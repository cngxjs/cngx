import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { describe, expect, it } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxButtonMultiToggleGroup } from './button-multi-toggle-group.component';
import { CNGX_BUTTON_MULTI_TOGGLE_GROUP } from './button-multi-toggle-group.token';
import { CngxButtonToggle } from './button-toggle.directive';

@Component({
  template: `
    <cngx-button-multi-toggle-group
      label="Filters"
      [(selectedValues)]="picked"
      [disabled]="off()"
    >
      <button cngxButtonToggle value="open">Open</button>
      <button cngxButtonToggle value="closed">Closed</button>
      <button cngxButtonToggle value="archived" [disabled]="archivedOff()">
        Archived
      </button>
    </cngx-button-multi-toggle-group>
  `,
  imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
})
class Host {
  picked = signal<string[]>([]);
  off = signal(false);
  archivedOff = signal(false);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(
    By.directive(CngxButtonMultiToggleGroup),
  );
  const toggleDes = fixture.debugElement.queryAll(By.directive(CngxButtonToggle));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxButtonMultiToggleGroup),
    groupEl: groupDe.nativeElement as HTMLElement,
    toggles: toggleDes.map((de) => ({
      dir: de.injector.get(CngxButtonToggle),
      el: de.nativeElement as HTMLElement,
    })),
    groupDe,
  };
}

describe('CngxButtonMultiToggleGroup + CngxButtonToggle (multi mode)', () => {
  it('group provides CNGX_BUTTON_MULTI_TOGGLE_GROUP and CNGX_CONTROL_VALUE useExisting', () => {
    const { group, groupDe } = setup();
    expect(groupDe.injector.get(CNGX_BUTTON_MULTI_TOGGLE_GROUP)).toBe(group);
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('renders role="toolbar" on the group and aria-pressed on each leaf (NOT aria-checked)', () => {
    const { groupEl, toggles } = setup();
    expect(groupEl.getAttribute('role')).toBe('toolbar');
    toggles.forEach(({ el }) => {
      // Multi leaves stay native buttons: implicit role="button" carries
      // aria-pressed, so no explicit role is set.
      expect(el.tagName).toBe('BUTTON');
      expect(el.getAttribute('role')).toBeNull();
      expect(el.getAttribute('aria-pressed')).toBe('false');
      expect(el.getAttribute('aria-checked')).toBeNull();
      // Regression guard: the listbox selected state is undefined for
      // role="button" and must never come back on a multi leaf.
      expect(el.getAttribute('aria-selected')).toBeNull();
    });
  });

  it('clicking a toggle adds it; clicking again removes it (toggle semantics)', () => {
    const { fixture, host, toggles } = setup();
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['open']);
    expect(toggles[0].el.getAttribute('aria-pressed')).toBe('true');

    toggles[1].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['open', 'closed']);

    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['closed']);
    expect(toggles[0].el.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows an aria-hidden check on every pressed toggle, outside its name', () => {
    const { fixture, host, toggles } = setup();
    const indicator = (el: HTMLElement) =>
      el.querySelector<HTMLElement>(':scope > .cngx-button-toggle__indicator');

    host.picked.set(['open', 'archived']);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(toggles.map(({ el }) => indicator(el) !== null)).toEqual([true, false, true]);
    expect(toggles[0].el.firstElementChild).toBe(indicator(toggles[0].el));
    expect(indicator(toggles[0].el)?.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[2].el.textContent?.trim()).toBe('Archived');

    host.picked.set(['closed']);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(toggles.map(({ el }) => indicator(el) !== null)).toEqual([false, true, false]);
  });

  it('Space and Enter keydown alone change nothing: the native button click toggles membership', () => {
    const { fixture, host, toggles } = setup();
    // jsdom does not synthesize the click a real button fires for Space / Enter.
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    toggles[0].el.dispatchEvent(space);
    toggles[1].el.dispatchEvent(enter);
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
    expect(space.defaultPrevented).toBe(false);
    expect(enter.defaultPrevented).toBe(false);
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['open']);
  });

  it('CngxButtonToggle resolves the multi-token (not the single-token) when hosted here', () => {
    const { toggles, groupDe } = setup();
    const leafInjector = groupDe.queryAll(By.directive(CngxButtonToggle))[0]
      .injector;
    expect(leafInjector.get(CNGX_BUTTON_MULTI_TOGGLE_GROUP)).toBe(
      groupDe.injector.get(CngxButtonMultiToggleGroup),
    );
    // aria-pressed is the multi-mode marker; aria-checked stays null.
    expect(toggles[0].el.getAttribute('aria-pressed')).toBe('false');
    expect(toggles[0].el.getAttribute('aria-checked')).toBeNull();
  });

  it('group disabled cascades to all leaves and blocks toggle()', () => {
    const { fixture, host, toggles } = setup();
    host.off.set(true);
    fixture.detectChanges();
    toggles.forEach(({ el }) =>
      expect(el.getAttribute('aria-disabled')).toBe('true'),
    );
    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
  });

  it('per-toggle disabled blocks only that leaf', () => {
    const { fixture, host, toggles } = setup();
    host.archivedOff.set(true);
    fixture.detectChanges();
    expect(toggles[2].el.getAttribute('aria-disabled')).toBe('true');
    toggles[2].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);

    toggles[0].el.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual(['open']);
  });

  for (const source of ['group', 'toggle'] as const) {
    it(`a ${source}-disabled leaf renders aria-disabled only, stays focusable and refuses activation`, () => {
      const { fixture, host, toggles } = setup();
      document.body.appendChild(fixture.nativeElement);
      try {
        (source === 'group' ? host.off : host.archivedOff).set(true);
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
        expect(host.picked()).toEqual([]);
        expect(el.getAttribute('aria-pressed')).toBe('false');
      } finally {
        fixture.nativeElement.remove();
      }
    });
  }

  it('CNGX_CONTROL_VALUE.value carries the multi ModelSignal<T[]> shape', () => {
    const { fixture, host, groupDe } = setup();
    const cv = groupDe.injector.get(CNGX_CONTROL_VALUE);
    expect(cv.value()).toEqual([]);
    cv.value.set(['open', 'closed']);
    fixture.detectChanges();
    expect(host.picked()).toEqual(['open', 'closed']);
  });

  it('aria-orientation reflects the orientation input default', () => {
    const { groupEl } = setup();
    expect(groupEl.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('carries the horizontal class only while the orientation is horizontal', () => {
    @Component({
      template: `
        <cngx-button-multi-toggle-group label="Axis" [orientation]="orientation()">
          <button cngxButtonToggle value="x">X</button>
        </cngx-button-multi-toggle-group>
      `,
      imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
    })
    class AxisHost {
      readonly orientation = signal<'horizontal' | 'vertical'>('horizontal');
    }

    const fixture = TestBed.createComponent(AxisHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(
      By.directive(CngxButtonMultiToggleGroup),
    ).nativeElement as HTMLElement;
    expect(groupEl.classList.contains('cngx-button-multi-toggle-group--horizontal')).toBe(true);

    fixture.componentInstance.orientation.set('vertical');
    fixture.detectChanges();
    expect(groupEl.classList.contains('cngx-button-multi-toggle-group--horizontal')).toBe(false);
  });

  it('aria-busy reflects state.status() === "loading" reactively', () => {
    @Component({
      template: `
        <cngx-button-multi-toggle-group label="Async" [state]="state">
          <button cngxButtonToggle value="x">X</button>
        </cngx-button-multi-toggle-group>
      `,
      imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
    })
    class StateHost {
      readonly state: ManualAsyncState<string> = createManualState<string>();
    }

    const fixture = TestBed.createComponent(StateHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(
      By.directive(CngxButtonMultiToggleGroup),
    ).nativeElement as HTMLElement;
    expect(groupEl.getAttribute('aria-busy')).toBeNull();

    fixture.componentInstance.state.set('loading');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBe('true');

    fixture.componentInstance.state.setSuccess('ok');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-busy')).toBeNull();
  });

  it('isSelected returns a stable signal identity per value (selection-controller invariant)', () => {
    const { group } = setup();
    const a = group.isSelected('open');
    const b = group.isSelected('open');
    expect(a).toBe(b);
  });

  it('renders a null selectedValues binding as an empty selection (forms reset)', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.picked.set(null as unknown as string[]);

    expect(() => fixture.detectChanges()).not.toThrow();

    const groupDe = fixture.debugElement.query(By.directive(CngxButtonMultiToggleGroup));
    expect(groupDe.injector.get(CngxButtonMultiToggleGroup).empty()).toBe(true);
    fixture.debugElement
      .queryAll(By.directive(CngxButtonToggle))
      .forEach((de) => expect(de.nativeElement.getAttribute('aria-pressed')).toBe('false'));
  });

  it('keyFn keeps membership stable across re-emitted object values and removes by key', () => {
    interface Tag {
      readonly id: number;
      readonly name: string;
    }

    @Component({
      template: `
        <cngx-button-multi-toggle-group label="Tags" [keyFn]="byId" [(selectedValues)]="picked">
          @for (tag of pool(); track tag.id) {
            <button cngxButtonToggle [value]="tag">{{ tag.name }}</button>
          }
        </cngx-button-multi-toggle-group>
      `,
      imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
    })
    class ObjectHost {
      readonly byId = (t: Tag): number => t.id;
      pool = signal<readonly Tag[]>([
        { id: 1, name: 'Bug' },
        { id: 2, name: 'Docs' },
      ]);
      picked = signal<Tag[]>([{ id: 1, name: 'Bug' }]);
    }

    const fixture = TestBed.createComponent(ObjectHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const group = fixture.debugElement
      .query(By.directive(CngxButtonMultiToggleGroup))
      .injector.get(CngxButtonMultiToggleGroup) as CngxButtonMultiToggleGroup<Tag>;
    const pressed = () =>
      fixture.debugElement
        .queryAll(By.directive(CngxButtonToggle))
        .map((de) => (de.nativeElement as HTMLElement).getAttribute('aria-pressed'));

    expect(pressed()).toEqual(['true', 'false']);
    expect(group.selectedValues().length).toBe(1);

    host.pool.set([
      { id: 1, name: 'Bug' },
      { id: 2, name: 'Docs' },
    ]);
    host.picked.set([{ id: 1, name: 'Bug' }]);
    fixture.detectChanges();
    expect(pressed()).toEqual(['true', 'false']);
    expect(group.selectedValues().length).toBe(1);

    const first = fixture.debugElement.queryAll(By.directive(CngxButtonToggle))[0]
      .nativeElement as HTMLButtonElement;
    first.click();
    fixture.detectChanges();
    expect(host.picked()).toEqual([]);
    expect(pressed()).toEqual(['false', 'false']);
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects invalid() alone (no form-field host)', () => {
      @Component({
        template: `<cngx-button-multi-toggle-group label="L" [(invalid)]="bad"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-multi-toggle-group>`,
        imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
      })
      class InvalidHost {
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(InvalidHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement
        .query(By.directive(CngxButtonMultiToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBeNull();
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-button-multi-toggle-group label="L"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-multi-toggle-group>`,
        imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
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
      control.set(fixture.debugElement.query(By.directive(CngxButtonMultiToggleGroup)).injector.get(CngxButtonMultiToggleGroup));
      fixture.detectChanges();
      const groupEl = fixture.debugElement
        .query(By.directive(CngxButtonMultiToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage tracks errorMessageId regardless of invalid state when bound', () => {
      @Component({
        template: `<cngx-button-multi-toggle-group label="L" [errorMessageId]="msgId()" [(invalid)]="bad"><button cngxButtonToggle [value]="'a'">A</button></cngx-button-multi-toggle-group>`,
        imports: [CngxButtonMultiToggleGroup, CngxButtonToggle],
      })
      class MsgHost {
        msgId = signal<string | null>('bmtg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement
        .query(By.directive(CngxButtonMultiToggleGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('bmtg-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('bmtg-err');
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-button-multi-toggle-group label="Discovered" /> `,
  imports: [CngxButtonMultiToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-button-multi-toggle-group label="Override" [state]="inputState" /> `,
  imports: [CngxButtonMultiToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-button-multi-toggle-group label="Bare" state /> `,
  imports: [CngxButtonMultiToggleGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxButtonMultiToggleGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxButtonMultiToggleGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxButtonMultiToggleGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxButtonMultiToggleGroup)).nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});

describe('CngxButtonMultiToggleGroup tab stop', () => {
  it('keeps the tab stop on the first toggle when a later one is selected', () => {
    const { fixture, host, toggles } = setup();
    host.picked.set(['archived']);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(toggles[2].el.getAttribute('aria-pressed')).toBe('true');
    expect(toggles.map(({ el }) => el.getAttribute('tabindex')).join(',')).toBe('0,-1,-1');
  });
});
