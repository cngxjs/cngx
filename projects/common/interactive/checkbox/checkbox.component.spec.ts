import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxRovingItem, CngxRovingTabindex } from '@cngx/common/a11y';
import { CngxCheckboxIndicator } from '@cngx/common/display';
import { describe, expect, it } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';

import { CNGX_CHECKBOX_GROUP } from '../checkbox-group/checkbox-group.token';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxCheckbox } from './checkbox.component';

@Component({
  template: `<cngx-checkbox [(value)]="v" [(indeterminate)]="ind" [disabled]="off()">L</cngx-checkbox>`,
  imports: [CngxCheckbox],
})
class Host {
  v = signal(false);
  ind = signal(false);
  off = signal(false);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const de = fixture.debugElement.query(By.directive(CngxCheckbox));
  return {
    fixture,
    host: fixture.componentInstance,
    dir: de.injector.get(CngxCheckbox),
    el: de.nativeElement as HTMLElement,
  };
}

@Component({
  template: `<button type="button" cngxCheckbox [(value)]="v">L</button>`,
  imports: [CngxCheckbox],
})
class ButtonHost {
  v = signal(false);
}

@Component({
  template: `<cngx-checkbox [(value)]="v">I accept the <a href="#terms">terms</a></cngx-checkbox>`,
  imports: [CngxCheckbox],
})
class LinkLabelHost {
  v = signal(false);
}

function key(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
}

@Component({
  template: `<cngx-checkbox
    [(value)]="v"
    [disabled]="off()"
    [disabledReason]="reason()"
    (click)="clicks.set(clicks() + 1)"
  >L</cngx-checkbox>`,
  imports: [CngxCheckbox],
})
class ReasonHost {
  v = signal(false);
  off = signal(true);
  reason = signal('');
  clicks = signal(0);
}

const contractDisabled = signal(false);

@Component({
  template: `<cngx-checkbox [(value)]="v">L</cngx-checkbox>`,
  imports: [CngxCheckbox],
  providers: [
    {
      provide: CNGX_CHECKBOX_GROUP,
      useValue: {
        isDisabled: contractDisabled.asReadonly(),
        isReadonly: signal(false).asReadonly(),
      },
    },
  ],
})
class CustomGroupHost {
  v = signal(false);
}

describe('CngxCheckbox', () => {
  it('initialises with role=checkbox and aria-checked=false', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('checkbox');
    expect(el.getAttribute('aria-checked')).toBe('false');
  });

  it('flips value on click and propagates via two-way binding', () => {
    const { fixture, el, host } = setup();
    el.click();
    fixture.detectChanges();
    expect(host.v()).toBe(true);
    expect(el.getAttribute('aria-checked')).toBe('true');
  });

  it('reports aria-checked="mixed" when indeterminate', () => {
    const { fixture, el, host } = setup();
    host.ind.set(true);
    fixture.detectChanges();
    expect(el.getAttribute('aria-checked')).toBe('mixed');
  });

  it('clicking an indeterminate checkbox sets value=true AND indeterminate=false in one step', () => {
    const { fixture, el, host } = setup();
    host.ind.set(true);
    fixture.detectChanges();
    el.click();
    fixture.detectChanges();
    expect(host.v()).toBe(true);
    expect(host.ind()).toBe(false);
    expect(el.getAttribute('aria-checked')).toBe('true');
  });

  it('Space and Enter advance the same way as click', () => {
    const { fixture, el, host } = setup();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
    fixture.detectChanges();
    expect(host.v()).toBe(true);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();
    expect(host.v()).toBe(false);
  });

  describe('activation keys', () => {
    it('on a <button> host leaves Space and Enter to the native click: one click, one flip', () => {
      const fixture = TestBed.createComponent(ButtonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox)).nativeElement as HTMLElement;
      const space = key(' ');
      const enter = key('Enter');
      el.dispatchEvent(space);
      el.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBe(false);
      expect(space.defaultPrevented).toBe(false);
      expect(enter.defaultPrevented).toBe(false);
      el.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBe(true);
    });

    it('an auto-repeat keydown cancels the default but does not advance again', () => {
      const { fixture, el, host } = setup();
      const repeat = key(' ', { repeat: true });
      el.dispatchEvent(repeat);
      fixture.detectChanges();
      expect(host.v()).toBe(false);
      expect(repeat.defaultPrevented).toBe(true);
    });

    it('leaves a key from a focused descendant in the label to that descendant', () => {
      const fixture = TestBed.createComponent(LinkLabelHost);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
      const enter = key('Enter');
      link.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.v()).toBe(false);
      expect(enter.defaultPrevented).toBe(false);
    });

    it('cancels Space on a disabled host so the page does not scroll, value unchanged', () => {
      const { fixture, el, host } = setup();
      host.off.set(true);
      fixture.detectChanges();
      const space = key(' ');
      el.dispatchEvent(space);
      fixture.detectChanges();
      expect(space.defaultPrevented).toBe(true);
      expect(host.v()).toBe(false);
    });
  });

  it('composes <cngx-checkbox-indicator> with checkbox variant + reactive checked/indeterminate inputs', () => {
    const { fixture, host } = setup();
    const indicator = fixture.debugElement
      .query(By.directive(CngxCheckboxIndicator))
      .componentInstance as CngxCheckboxIndicator;
    expect(indicator.variant()).toBe('checkbox');
    expect(indicator.checked()).toBe(false);
    expect(indicator.indeterminate()).toBe(false);

    host.v.set(true);
    fixture.detectChanges();
    expect(indicator.checked()).toBe(true);

    host.ind.set(true);
    fixture.detectChanges();
    expect(indicator.indeterminate()).toBe(true);
  });

  it('renders the forwarded checkGlyph and dashGlyph inside the indicator', () => {
    @Component({
      template: `
        <ng-template #c><span data-test="custom-check">✔</span></ng-template>
        <ng-template #d><span data-test="custom-dash">─</span></ng-template>
        <cngx-checkbox [checkGlyph]="c" [dashGlyph]="d" [(value)]="v" [(indeterminate)]="ind">
          L
        </cngx-checkbox>
      `,
      imports: [CngxCheckbox],
    })
    class GlyphHost {
      v = signal(false);
      ind = signal(false);
    }

    const fixture = TestBed.createComponent(GlyphHost);
    fixture.detectChanges();
    const indicator = fixture.debugElement.query(By.directive(CngxCheckboxIndicator))
      .nativeElement as HTMLElement;
    const check = () => indicator.querySelector('[data-test="custom-check"]');
    const dash = () => indicator.querySelector('[data-test="custom-dash"]');
    expect(check()).toBeNull();
    expect(dash()).toBeNull();

    fixture.componentInstance.v.set(true);
    fixture.detectChanges();
    expect(check()?.textContent).toBe('✔');
    expect(dash()).toBeNull();

    fixture.componentInstance.ind.set(true);
    fixture.detectChanges();
    expect(dash()?.textContent).toBe('─');
    expect(check()).toBeNull();
  });

  it('disabled blocks click and emits aria-disabled', () => {
    const { fixture, el, host } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(el.getAttribute('aria-disabled')).toBe('true');
    el.click();
    fixture.detectChanges();
    expect(host.v()).toBe(false);
  });

  it('provides CNGX_CONTROL_VALUE useExisting', () => {
    const { dir, fixture } = setup();
    const de = fixture.debugElement.query(By.directive(CngxCheckbox));
    expect(de.injector.get(CNGX_CONTROL_VALUE)).toBe(dir);
  });

  describe('aria-invalid + aria-errormessage symmetric semantics', () => {
    it('aria-invalid reflects invalid() alone (no form-field host)', () => {
      const { fixture, dir, el } = setup();
      expect(el.getAttribute('aria-invalid')).toBeNull();
      dir.invalid.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid reflects errorState() alone (form-field host showError=true)', () => {
      const control = signal<object | undefined>(undefined);
      @Component({
        template: `<cngx-checkbox>L</cngx-checkbox>`,
        imports: [CngxCheckbox],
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
      control.set(fixture.debugElement.query(By.directive(CngxCheckbox)).injector.get(CngxCheckbox));
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid is null when both invalid() and errorState() are false', () => {
      const { el } = setup();
      expect(el.getAttribute('aria-invalid')).toBeNull();
    });

    it('aria-errormessage emits errorMessageId when invalid()', () => {
      @Component({
        template: `<cngx-checkbox [errorMessageId]="msgId()" [(invalid)]="bad">L</cngx-checkbox>`,
        imports: [CngxCheckbox],
      })
      class MsgHost {
        msgId = signal<string | null>('cb-err');
        bad = signal(true);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-errormessage')).toBe('cb-err');
    });

    it('aria-errormessage is null when neither invalid() nor errorState() is set', () => {
      @Component({
        template: `<cngx-checkbox [errorMessageId]="msgId()" [(invalid)]="bad">L</cngx-checkbox>`,
        imports: [CngxCheckbox],
      })
      class MsgHost {
        msgId = signal<string | null>('cb-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-errormessage')).toBeNull();

      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBe('cb-err');
    });
  });

  describe('aria-describedby gating (Toggle/Radio convergence)', () => {
    it('the SR-only span stays in the DOM with a stable id while nothing applies', () => {
      const { fixture } = setup();
      const srSpan = fixture.debugElement.query(By.css('.cngx-checkbox__sr-only'))
        .nativeElement as HTMLElement;
      expect(srSpan.id).toMatch(/^cngx-checkbox-desc/);
      expect(srSpan.getAttribute('aria-hidden')).toBe('true');
      expect(srSpan.textContent?.trim()).toBe('');
    });

    it('gates aria-describedby on disabled AND a reason, not the reason alone', () => {
      @Component({
        template: `<cngx-checkbox [disabled]="off()" [disabledReason]="reason()">L</cngx-checkbox>`,
        imports: [CngxCheckbox],
      })
      class GateHost {
        off = signal(false);
        reason = signal('');
      }
      const fixture = TestBed.createComponent(GateHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-describedby')).toBeNull();

      // reason set while enabled describes a state the control is not in, so
      // nothing is referenced and the span stays out of reading order
      fixture.componentInstance.reason.set('Locked by your role');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(el.querySelector('.cngx-checkbox__sr-only')?.getAttribute('aria-hidden')).toBe(
        'true',
      );

      // disabled with the reason: it now applies and is announced
      fixture.componentInstance.off.set(true);
      fixture.detectChanges();
      const id = el.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      const span = el.querySelector(`#${id}`);
      expect(span?.getAttribute('aria-hidden')).toBeNull();
      expect(span?.textContent).toContain('Locked by your role');

      // disabled without a reason: nothing to describe, no dangling reference
      fixture.componentInstance.reason.set('');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
    });
  });

  describe('roving composition', () => {
    it('standalone <cngx-checkbox> exposes tabindex="0" when enabled', () => {
      const { el } = setup();
      expect(el.getAttribute('tabindex')).toBe('0');
    });

    it('standalone <cngx-checkbox> exposes tabindex="-1" when disabled', () => {
      const { fixture, el, host } = setup();
      host.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('tabindex')).toBe('-1');
    });

    it('disabled without a reason leaves the tab order and refuses a consumer (click)', () => {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxCheckbox)).nativeElement as HTMLElement;
      expect(el.getAttribute('tabindex')).toBe('-1');
      el.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.clicks()).toBe(0);
      expect(fixture.componentInstance.v()).toBe(false);
    });

    it('disabled with a reason stays a tab stop, announces the reason and refuses activation', () => {
      const fixture = TestBed.createComponent(ReasonHost);
      fixture.componentInstance.reason.set('Locked by your role');
      fixture.detectChanges();
      document.body.appendChild(fixture.nativeElement);
      try {
        const el = fixture.debugElement.query(By.directive(CngxCheckbox))
          .nativeElement as HTMLElement;
        expect(el.getAttribute('tabindex')).toBe('0');
        expect(el.getAttribute('aria-disabled')).toBe('true');
        el.focus();
        expect(document.activeElement).toBe(el);
        const id = el.getAttribute('aria-describedby');
        expect(id).toBeTruthy();
        expect(el.querySelector(`#${id}`)?.textContent).toContain('Locked by your role');

        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.clicks()).toBe(0);
        expect(fixture.componentInstance.v()).toBe(false);

        fixture.componentInstance.reason.set('');
        fixture.detectChanges();
        expect(el.getAttribute('tabindex')).toBe('-1');
      } finally {
        fixture.nativeElement.remove();
      }
    });

    it('projected into a CngxRovingTabindex parent, the host yields tabindex ownership', () => {
      @Component({
        template: `
          <div cngxRovingTabindex>
            <cngx-checkbox>A</cngx-checkbox>
            <cngx-checkbox>B</cngx-checkbox>
            <cngx-checkbox>C</cngx-checkbox>
          </div>
        `,
        imports: [CngxCheckbox, CngxRovingTabindex],
      })
      class RovingHost {}

      const fixture = TestBed.createComponent(RovingHost);
      fixture.detectChanges();
      TestBed.flushEffects();

      const checkboxes = fixture.debugElement
        .queryAll(By.directive(CngxCheckbox))
        .map((de) => de.nativeElement as HTMLElement);

      // The roving controller's setAttribute writes the active leaf to "0"
      // and others to "-1". The host's [attr.tabindex]="hostTabindex()"
      // returns null under a roving parent, so it does not compete.
      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[2].getAttribute('tabindex')).toBe('-1');
    });

    it('hostTabindex() returning null does not clobber the controller setAttribute across CD cycles', () => {
      // Post-CD write-conflict regression: the pre-fix code shipped
      // [attr.tabindex]="disabled() ? -1 : 0" which raced the controller's
      // imperative writes on every CD. With hostTabindex()===null under a
      // roving parent, the binding must be a no-op even after detectChanges
      // and flushEffects rerun.
      @Component({
        template: `
          <div cngxRovingTabindex>
            <cngx-checkbox>A</cngx-checkbox>
            <cngx-checkbox>B</cngx-checkbox>
          </div>
        `,
        imports: [CngxCheckbox, CngxRovingTabindex],
      })
      class StabilityHost {}

      const fixture = TestBed.createComponent(StabilityHost);
      fixture.detectChanges();
      TestBed.flushEffects();

      const checkboxes = fixture.debugElement
        .queryAll(By.directive(CngxCheckbox))
        .map((de) => de.nativeElement as HTMLElement);

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');

      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');

      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
    });

    it('forwards per-leaf [disabled] to the injected CngxRovingItem via the alias', () => {
      @Component({
        template: `
          <div cngxRovingTabindex>
            <cngx-checkbox>A</cngx-checkbox>
            <cngx-checkbox>B</cngx-checkbox>
            <cngx-checkbox [disabled]="cOff()">C</cngx-checkbox>
          </div>
        `,
        imports: [CngxCheckbox, CngxRovingTabindex],
      })
      class DisabledLeafHost {
        cOff = signal(true);
      }

      const fixture = TestBed.createComponent(DisabledLeafHost);
      fixture.detectChanges();

      const rovingItems = fixture.debugElement
        .queryAll(By.directive(CngxRovingItem))
        .map((de) => de.injector.get(CngxRovingItem));
      expect(rovingItems[0].disabled()).toBe(false);
      expect(rovingItems[1].disabled()).toBe(false);
      expect(rovingItems[2].disabled()).toBe(true);
    });

    it('ArrowDown on the roving parent skips a disabled cngx-checkbox leaf', () => {
      @Component({
        template: `
          <div cngxRovingTabindex orientation="vertical">
            <cngx-checkbox>A</cngx-checkbox>
            <cngx-checkbox [disabled]="bOff()">B</cngx-checkbox>
            <cngx-checkbox>C</cngx-checkbox>
          </div>
        `,
        imports: [CngxCheckbox, CngxRovingTabindex],
      })
      class SkipHost {
        bOff = signal(true);
      }

      const fixture = TestBed.createComponent(SkipHost);
      fixture.detectChanges();
      TestBed.flushEffects();
      const wrapper = fixture.debugElement.query(By.directive(CngxRovingTabindex))
        .nativeElement as HTMLElement;
      const checkboxes = fixture.debugElement
        .queryAll(By.directive(CngxCheckbox))
        .map((de) => de.nativeElement as HTMLElement);

      expect(checkboxes[0].getAttribute('tabindex')).toBe('0');

      wrapper.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(checkboxes[0].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[1].getAttribute('tabindex')).toBe('-1');
      expect(checkboxes[2].getAttribute('tabindex')).toBe('0');
    });
  });

  it('takes the lock from any CNGX_CHECKBOX_GROUP provider, not only CngxCheckboxGroup', () => {
    contractDisabled.set(true);
    const fixture = TestBed.createComponent(CustomGroupHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxCheckbox)).nativeElement as HTMLElement;
    expect(el.getAttribute('aria-disabled')).toBe('true');
    el.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.v()).toBe(false);
    contractDisabled.set(false);
    fixture.detectChanges();
    el.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.v()).toBe(true);
  });
});
