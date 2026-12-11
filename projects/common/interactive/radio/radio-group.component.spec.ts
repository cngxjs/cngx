import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';
import { CngxRovingItem, CngxRovingTabindex } from '@cngx/common/a11y';
import { provideRadioConfig, withRadioSkin, type CngxRadioSkin } from '@cngx/common/display';
import { describe, expect, it, vi } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { CNGX_STATEFUL } from '@cngx/core/utils';

import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxRadioGroup } from './radio-group.component';
import { CNGX_RADIO_GROUP } from './radio-group.token';
import { CngxRadio } from './radio.component';

@Component({
  template: `
    <cngx-radio-group [(value)]="v" [disabled]="groupOff()">
      <cngx-radio value="a">A</cngx-radio>
      <cngx-radio value="b">B</cngx-radio>
      <cngx-radio value="c" [disabled]="cOff()">C</cngx-radio>
    </cngx-radio-group>
  `,
  imports: [CngxRadioGroup, CngxRadio],
})
class Host {
  v = signal<string | undefined>(undefined);
  groupOff = signal(false);
  cOff = signal(false);
}

@Component({
  template: `
    <cngx-radio-group [(value)]="v">
      <button type="button" cngxRadio value="a">A</button>
      <cngx-radio value="b">B, see <a href="#notes">notes</a></cngx-radio>
    </cngx-radio-group>
  `,
  imports: [CngxRadioGroup, CngxRadio],
})
class MixedHostsHost {
  v = signal<string | undefined>(undefined);
}

@Component({
  template: `
    <cngx-radio-group [(value)]="v" [disabled]="groupOff()">
      <cngx-radio value="a" (click)="clicks.a = clicks.a + 1">A</cngx-radio>
      <cngx-radio value="b" [disabled]="true" (click)="clicks.b = clicks.b + 1">B</cngx-radio>
    </cngx-radio-group>
  `,
  imports: [CngxRadioGroup, CngxRadio],
})
class ClickListenerHost {
  v = signal<string | undefined>(undefined);
  groupOff = signal(false);
  clicks = { a: 0, b: 0 };
}

function key(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const groupDe = fixture.debugElement.query(By.directive(CngxRadioGroup));
  const radioDes = fixture.debugElement.queryAll(By.directive(CngxRadio));
  return {
    fixture,
    host: fixture.componentInstance,
    group: groupDe.injector.get(CngxRadioGroup),
    groupEl: groupDe.nativeElement as HTMLElement,
    radios: radioDes.map((de) => ({
      dir: de.injector.get(CngxRadio),
      el: de.nativeElement as HTMLElement,
    })),
  };
}

describe('CngxRadioGroup + CngxRadio', () => {
  it('group provides CNGX_RADIO_GROUP and CNGX_CONTROL_VALUE useExisting', () => {
    const { fixture, group } = setup();
    const groupDe = fixture.debugElement.query(By.directive(CngxRadioGroup));
    expect(groupDe.injector.get(CNGX_RADIO_GROUP)).toBe(group);
    expect(groupDe.injector.get(CNGX_CONTROL_VALUE)).toBe(group);
  });

  it('radios inject the group via the token (never the concrete class)', () => {
    const { group, fixture } = setup();
    const radioDe = fixture.debugElement.query(By.directive(CngxRadio));
    expect(radioDe.injector.get(CNGX_RADIO_GROUP)).toBe(group);
  });

  it('renders role="radiogroup" on the group and role="radio" on each leaf', () => {
    const { groupEl, radios } = setup();
    expect(groupEl.getAttribute('role')).toBe('radiogroup');
    radios.forEach(({ el }) => expect(el.getAttribute('role')).toBe('radio'));
  });

  it('clicking a radio sets the group value and reflects aria-checked', () => {
    const { fixture, host, radios } = setup();
    radios[1].el.click();
    fixture.detectChanges();
    expect(host.v()).toBe('b');
    expect(radios[0].el.getAttribute('aria-checked')).toBe('false');
    expect(radios[1].el.getAttribute('aria-checked')).toBe('true');
    expect(radios[2].el.getAttribute('aria-checked')).toBe('false');
  });

  it('Space and Enter on a radio select it', () => {
    const { fixture, host, radios } = setup();
    radios[0].el.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()).toBe('a');
    radios[1].el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()).toBe('b');
  });

  describe('activation keys', () => {
    it('on a <button> leaf leaves Space and Enter to the native click: one click, one select', () => {
      const fixture = TestBed.createComponent(MixedHostsHost);
      fixture.detectChanges();
      const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      const space = key(' ');
      const enter = key('Enter');
      button.dispatchEvent(space);
      button.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBeUndefined();
      expect(space.defaultPrevented).toBe(false);
      expect(enter.defaultPrevented).toBe(false);
      button.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBe('a');
    });

    it('an auto-repeat keydown cancels the default but does not select', () => {
      const { fixture, host, radios } = setup();
      const repeat = key(' ', { repeat: true });
      radios[0].el.dispatchEvent(repeat);
      fixture.detectChanges();
      expect(host.v()).toBeUndefined();
      expect(repeat.defaultPrevented).toBe(true);
    });

    it('leaves a key from a focused descendant in the label to that descendant', () => {
      const fixture = TestBed.createComponent(MixedHostsHost);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
      const enter = key('Enter');
      link.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBeUndefined();
      expect(enter.defaultPrevented).toBe(false);
    });

    it('cancels Space on a disabled leaf so the page does not scroll, value unchanged', () => {
      const { fixture, host, radios } = setup();
      host.cOff.set(true);
      fixture.detectChanges();
      const space = key(' ');
      radios[2].el.dispatchEvent(space);
      fixture.detectChanges();
      expect(space.defaultPrevented).toBe(true);
      expect(host.v()).toBeUndefined();
    });
  });

  it('a consumer (click) runs on an enabled leaf, never on a per-radio or group-disabled one', () => {
    const fixture = TestBed.createComponent(ClickListenerHost);
    fixture.detectChanges();
    const [a, b] = fixture.debugElement
      .queryAll(By.directive(CngxRadio))
      .map((de) => de.nativeElement as HTMLElement);
    const host = fixture.componentInstance;

    b.click();
    fixture.detectChanges();
    expect(host.clicks.b).toBe(0);
    expect(host.v()).toBeUndefined();

    a.click();
    fixture.detectChanges();
    expect(host.clicks.a).toBe(1);
    expect(host.v()).toBe('a');

    host.groupOff.set(true);
    fixture.detectChanges();
    a.click();
    fixture.detectChanges();
    expect(host.clicks.a).toBe(1);
  });

  it('group.disabled cascades to radioDisabled and blocks selection', () => {
    const { fixture, host, radios } = setup();
    host.groupOff.set(true);
    fixture.detectChanges();
    radios.forEach(({ el }) =>
      expect(el.getAttribute('aria-disabled')).toBe('true'),
    );
    radios[0].el.click();
    fixture.detectChanges();
    expect(host.v()).toBeUndefined();
  });

  it('per-radio disabled blocks only that leaf, not its siblings', () => {
    const { fixture, host, radios } = setup();
    host.cOff.set(true);
    fixture.detectChanges();
    expect(radios[2].el.getAttribute('aria-disabled')).toBe('true');
    radios[2].el.click();
    fixture.detectChanges();
    expect(host.v()).toBeUndefined();
    radios[0].el.click();
    fixture.detectChanges();
    expect(host.v()).toBe('a');
  });

  it('per-radio disabled flows into CngxRovingItem so arrow-nav skips the leaf', () => {
    const { fixture, host } = setup();
    host.cOff.set(true);
    fixture.detectChanges();
    const rovingItems = fixture.debugElement
      .queryAll(By.directive(CngxRovingItem))
      .map((de) => de.injector.get(CngxRovingItem));
    expect(rovingItems[0].disabled()).toBe(false);
    expect(rovingItems[1].disabled()).toBe(false);
    expect(rovingItems[2].disabled()).toBe(true);
  });

  it('a navigation keydown selects the newly-focused leaf through the roving hook', () => {
    const { fixture, host, groupEl, radios } = setup();
    groupEl.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.v()).toBe('b');
    expect(radios[1].el.getAttribute('aria-checked')).toBe('true');
  });

  it('Tab-into-group does NOT auto-select (no preceding navigation key)', () => {
    const { group, host } = setup();
    expect(group.consumePendingArrowSelect('a')).toBe(false);
    expect(host.v()).toBeUndefined();
  });

  it('first ArrowDown from a freshly-focused group selects leaf N for every press (#135)', () => {
    const { fixture, host, groupEl, radios } = setup();
    // Real chain (no manual consume): roving raises its navigation hook before
    // moving focus, so the first press is no longer dropped. Needs a connected
    // element for .focus() to fire.
    document.body.appendChild(fixture.nativeElement);
    try {
      radios[0].el.focus();
      expect(host.v()).toBeUndefined();

      const arrowDown = () =>
        groupEl.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
        );

      arrowDown();
      fixture.detectChanges();
      expect(host.v()).toBe('b');
      expect(radios[1].el.getAttribute('aria-checked')).toBe('true');

      arrowDown();
      fixture.detectChanges();
      expect(host.v()).toBe('c');
      expect(radios[2].el.getAttribute('aria-checked')).toBe('true');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('an arrow press inside a disabled group does not select on a later focus', () => {
    const { fixture, host, groupEl, radios } = setup();
    document.body.appendChild(fixture.nativeElement);
    try {
      host.groupOff.set(true);
      fixture.detectChanges();
      radios[0].el.focus();
      groupEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      expect(document.activeElement).toBe(radios[1].el);
      expect(host.v()).toBeUndefined();

      host.groupOff.set(false);
      fixture.detectChanges();
      radios[1].el.blur();
      radios[1].el.focus();
      fixture.detectChanges();
      expect(host.v()).toBeUndefined();
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('consumePendingArrowSelect refuses a disabled leaf but still clears the flag', () => {
    const { fixture, host, group } = setup();
    const groupDe = fixture.debugElement.query(By.directive(CngxRadioGroup));
    const roving = groupDe.injector.get(CngxRovingTabindex);
    const consume = vi.spyOn(roving, 'consumeNavigationKey').mockReturnValue(true);

    expect(group.consumePendingArrowSelect('a', true)).toBe(false);
    expect(consume).toHaveBeenCalledTimes(1);
    expect(host.v()).toBeUndefined();

    expect(group.consumePendingArrowSelect('a', false)).toBe(true);
    expect(host.v()).toBe('a');
  });

  it('the navigation hook is one-shot: a non-navigation focus after an arrow does not re-select', () => {
    const { fixture, host, groupEl, radios } = setup();
    document.body.appendChild(fixture.nativeElement);
    try {
      // ArrowDown selects 'b' through the real chain and consumes the hook.
      groupEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      expect(host.v()).toBe('b');

      // A programmatic focus (no preceding navigation key) must not re-select.
      radios[0].el.focus();
      fixture.detectChanges();
      expect(host.v()).toBe('b');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('toggles aria-required reactively from the required model', () => {
    const { fixture, group, groupEl } = setup();
    expect(groupEl.getAttribute('aria-required')).toBeNull();
    group.required.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-required')).toBe('true');
  });

  it('reflects orientation as aria-orientation and the horizontal class', () => {
    @Component({
      template: `
        <cngx-radio-group [(value)]="v" [orientation]="orientation()">
          <cngx-radio value="a">A</cngx-radio>
        </cngx-radio-group>
      `,
      imports: [CngxRadioGroup, CngxRadio],
    })
    class OrientationHost {
      v = signal<string | undefined>(undefined);
      orientation = signal<'horizontal' | 'vertical'>('vertical');
    }

    const { groupEl: defaultEl } = setup();
    expect(defaultEl.getAttribute('aria-orientation')).toBe('vertical');
    expect(defaultEl.classList.contains('cngx-radio-group--horizontal')).toBe(false);

    const fixture = TestBed.createComponent(OrientationHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement.query(By.directive(CngxRadioGroup))
      .nativeElement as HTMLElement;
    fixture.componentInstance.orientation.set('horizontal');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-orientation')).toBe('horizontal');
    expect(groupEl.classList.contains('cngx-radio-group--horizontal')).toBe(true);
  });

  it('toggles aria-invalid reactively; aria-errormessage tracks errorMessageId always-in-DOM', () => {
    @Component({
      template: `
        <cngx-radio-group [(value)]="v" [(invalid)]="bad" [errorMessageId]="msgId()">
          <cngx-radio value="a">A</cngx-radio>
        </cngx-radio-group>
      `,
      imports: [CngxRadioGroup, CngxRadio],
    })
    class InvalidHost {
      v = signal<string | undefined>(undefined);
      bad = signal(false);
      msgId = signal<string | null>(null);
    }

    const fixture = TestBed.createComponent(InvalidHost);
    fixture.detectChanges();
    const groupEl = fixture.debugElement
      .query(By.directive(CngxRadioGroup))
      .nativeElement as HTMLElement;
    expect(groupEl.getAttribute('aria-invalid')).toBeNull();
    expect(groupEl.getAttribute('aria-errormessage')).toBeNull();

    fixture.componentInstance.bad.set(true);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    expect(groupEl.getAttribute('aria-errormessage')).toBeNull();

    fixture.componentInstance.msgId.set('payment-error');
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-errormessage')).toBe('payment-error');

    fixture.componentInstance.bad.set(false);
    fixture.detectChanges();
    expect(groupEl.getAttribute('aria-invalid')).toBeNull();
    expect(groupEl.getAttribute('aria-errormessage')).toBe('payment-error');
  });

  it('group exposes a stable name (auto-generated) and propagates it to leaves', () => {
    const { group, radios } = setup();
    expect(group.name()).toMatch(/^cngx-radio-group/);
    radios.forEach(({ el }) => expect(el.getAttribute('name')).toBe(group.name()));
  });

  it('renders the forwarded dotGlyph inside the indicator only while checked', () => {
    @Component({
      template: `
        <ng-template #star><span data-test="custom-dot">★</span></ng-template>
        <cngx-radio-group [(value)]="v">
          <cngx-radio value="a" [dotGlyph]="star">A</cngx-radio>
        </cngx-radio-group>
      `,
      imports: [CngxRadioGroup, CngxRadio],
    })
    class GlyphHost {
      v = signal<string | undefined>(undefined);
    }

    const fixture = TestBed.createComponent(GlyphHost);
    fixture.detectChanges();
    const indicator = fixture.debugElement.query(By.css('cngx-radio-indicator'))
      .nativeElement as HTMLElement;
    const glyph = () => indicator.querySelector('[data-test="custom-dot"]');
    expect(glyph()).toBeNull();

    fixture.componentInstance.v.set('a');
    fixture.detectChanges();
    expect(glyph()?.textContent).toBe('★');
  });

  it('reports empty for a null value (forms reset)', () => {
    const { fixture, host, group } = setup();
    host.v.set('b');
    fixture.detectChanges();
    expect(group.empty()).toBe(false);

    host.v.set(null as unknown as string);
    fixture.detectChanges();
    expect(group.empty()).toBe(true);
  });

  describe('disabled-reason describedby gating', () => {
    @Component({
      template: `
        <cngx-radio-group [(value)]="v" [disabled]="groupOff()">
          <cngx-radio value="a" [disabled]="aOff()" [disabledReason]="reason()">A</cngx-radio>
        </cngx-radio-group>
      `,
      imports: [CngxRadioGroup, CngxRadio],
    })
    class ReasonHost {
      v = signal<string | undefined>(undefined);
      groupOff = signal(false);
      aOff = signal(false);
      reason = signal('');
    }

    function reasonSetup() {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxRadio))
        .nativeElement as HTMLElement;
      return { fixture, host: fixture.componentInstance, el };
    }

    it('emits neither the reference nor a visible span for a reason on an enabled leaf', () => {
      const { fixture, host, el } = reasonSetup();
      host.reason.set('Assigned by your admin');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(
        el.querySelector('.cngx-radio__sr-only')?.getAttribute('aria-hidden'),
      ).toBe('true');
    });

    it('references the reason and un-hides the span when the leaf is disabled', () => {
      const { fixture, host, el } = reasonSetup();
      host.aOff.set(true);
      host.reason.set('Assigned by your admin');
      fixture.detectChanges();
      const id = el.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      const span = el.querySelector(`#${id}`);
      expect(span?.getAttribute('aria-hidden')).toBeNull();
      expect(span?.textContent).toContain('Assigned by your admin');
    });

    it('surfaces the reason when the group disables the leaf (radioDisabled, not per-leaf disabled)', () => {
      const { fixture, host, el } = reasonSetup();
      host.groupOff.set(true);
      host.reason.set('The whole group is locked');
      fixture.detectChanges();
      expect(el.getAttribute('aria-disabled')).toBe('true');
      const id = el.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      expect(el.querySelector(`#${id}`)?.textContent).toContain(
        'The whole group is locked',
      );
    });
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-radio-group><cngx-radio value="a">A</cngx-radio></cngx-radio-group>`,
        imports: [CngxRadioGroup, CngxRadio],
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
      control.set(fixture.debugElement.query(By.directive(CngxRadioGroup)).injector.get(CngxRadioGroup));
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxRadioGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-errormessage tracks errorMessageId regardless of invalid state when bound', () => {
      @Component({
        template: `<cngx-radio-group [errorMessageId]="msgId()" [(invalid)]="bad"><cngx-radio value="a">A</cngx-radio></cngx-radio-group>`,
        imports: [CngxRadioGroup, CngxRadio],
      })
      class MsgHost {
        msgId = signal<string | null>('rg-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const groupEl = fixture.debugElement.query(By.directive(CngxRadioGroup))
        .nativeElement as HTMLElement;
      expect(groupEl.getAttribute('aria-errormessage')).toBe('rg-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(groupEl.getAttribute('aria-errormessage')).toBe('rg-err');
    });
  });
});

const discoveredState = createManualState<string>();

@Component({
  template: ` <cngx-radio-group label="Discovered" /> `,
  imports: [CngxRadioGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryHost {}

@Component({
  template: ` <cngx-radio-group label="Override" [state]="inputState" /> `,
  imports: [CngxRadioGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryOverrideHost {
  readonly inputState: ManualAsyncState<string> = createManualState<string>();
}

@Component({
  template: ` <cngx-radio-group label="Bare" state /> `,
  imports: [CngxRadioGroup],
  providers: [{ provide: CNGX_STATEFUL, useValue: { state: discoveredState } }],
})
class DiscoveryBareAttrHost {}

describe('CngxRadioGroup stateful discovery', () => {
  it('discovers an ancestor CNGX_STATEFUL while [state] is not bound', () => {
    discoveredState.reset();
    const fixture = TestBed.createComponent(DiscoveryHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxRadioGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxRadioGroup)).nativeElement as HTMLElement;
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
    const el = fixture.debugElement.query(By.directive(CngxRadioGroup)).nativeElement as HTMLElement;
    expect(el.getAttribute('aria-busy')).toBe('true');
    discoveredState.reset();
  });
});

@Component({
  imports: [CngxRadioGroup, CngxRadio],
  template: `
    <cngx-radio-group [skin]="groupSkin()">
      <cngx-radio value="a">A</cngx-radio>
      <cngx-radio value="b" [skin]="radioSkin()">B</cngx-radio>
    </cngx-radio-group>
  `,
})
class SkinGroupHost {
  readonly groupSkin = signal<CngxRadioSkin | undefined>(undefined);
  readonly radioSkin = signal<CngxRadioSkin | undefined>(undefined);
}

describe('CngxRadioGroup skin forwarding', () => {
  function skins(fixture: { nativeElement: HTMLElement; detectChanges: () => void }): (string | null)[] {
    TestBed.flushEffects();
    fixture.detectChanges();
    return Array.from(fixture.nativeElement.querySelectorAll('cngx-radio-indicator'), (el) =>
      el.getAttribute('data-skin'),
    );
  }

  it('the group skin reaches every radio indicator', () => {
    const fixture = TestBed.createComponent(SkinGroupHost);
    fixture.componentInstance.groupSkin.set('tinted');
    expect(skins(fixture)).toEqual(['tinted', 'tinted']);
  });

  it("a radio's own skin wins over the group skin", () => {
    const fixture = TestBed.createComponent(SkinGroupHost);
    fixture.componentInstance.groupSkin.set('tinted');
    fixture.componentInstance.radioSkin.set('check');
    expect(skins(fixture)).toEqual(['tinted', 'check']);
  });

  it('with neither binding, the config skin applies', () => {
    TestBed.configureTestingModule({ providers: [provideRadioConfig(withRadioSkin('check'))] });
    const fixture = TestBed.createComponent(SkinGroupHost);
    expect(skins(fixture)).toEqual(['check', 'check']);
  });
});

describe('CngxRadioGroup tab stop on the checked radio', () => {
  function stops(radios: readonly { el: HTMLElement }[]): string {
    return radios.map(({ el }) => el.getAttribute('tabindex')).join(',');
  }

  function settle(fixture: { detectChanges(): void }): void {
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
  }

  function setupWith(v: string | undefined, cOff = false) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.v.set(v);
    fixture.componentInstance.cOff.set(cOff);
    settle(fixture);
    const groupDe = fixture.debugElement.query(By.directive(CngxRadioGroup));
    const radios = fixture.debugElement
      .queryAll(By.directive(CngxRadio))
      .map((de) => ({ el: de.nativeElement as HTMLElement }));
    return { fixture, host: fixture.componentInstance, groupEl: groupDe.nativeElement as HTMLElement, radios };
  }

  it('puts the tab stop on the checked third radio', () => {
    const { radios } = setupWith('c');
    expect(stops(radios)).toBe('-1,-1,0');
  });

  it('moves the tab stop when the value is set after render', () => {
    const { fixture, host, radios } = setupWith(undefined);
    expect(stops(radios)).toBe('0,-1,-1');
    host.v.set('c');
    settle(fixture);
    expect(stops(radios)).toBe('-1,-1,0');
  });

  it('follows a programmatic value change after the user picked and left the group', () => {
    const { fixture, host, radios } = setupWith(undefined);
    const outside = document.createElement('button');
    document.body.append(fixture.nativeElement, outside);
    try {
      radios[0].el.focus();
      radios[0].el.click();
      settle(fixture);
      expect(host.v()).toBe('a');
      outside.focus();
      settle(fixture);
      host.v.set('c');
      settle(fixture);
      expect(stops(radios)).toBe('-1,-1,0');
    } finally {
      fixture.nativeElement.remove();
      outside.remove();
    }
  });

  it('returns the stop to the checked radio after arrowing in a disabled group', () => {
    const { fixture, host, groupEl, radios } = setupWith('b');
    const outside = document.createElement('button');
    document.body.append(fixture.nativeElement, outside);
    try {
      host.groupOff.set(true);
      settle(fixture);
      radios[1].el.focus();
      groupEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      settle(fixture);
      expect(document.activeElement).toBe(radios[2].el);
      expect(host.v()).toBe('b');
      expect(stops(radios)).toBe('-1,-1,0');
      outside.focus();
      settle(fixture);
      expect(stops(radios)).toBe('-1,0,-1');
    } finally {
      fixture.nativeElement.remove();
      outside.remove();
    }
  });

  it('falls back to the first enabled radio when the checked one is disabled', () => {
    const { radios } = setupWith('c', true);
    expect(stops(radios)).toBe('0,-1,-1');
  });

  it('keeps the first radio as the stop without a value', () => {
    const { radios } = setupWith(undefined);
    expect(stops(radios)).toBe('0,-1,-1');
  });
});
