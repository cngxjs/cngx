import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';

import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxToggle } from './toggle.component';

@Component({
  template: `<cngx-toggle [(value)]="bound" [disabled]="off()" [disabledReason]="reason()">Lbl</cngx-toggle>`,
  imports: [CngxToggle],
})
class Host {
  bound = signal(false);
  off = signal(false);
  reason = signal('');
}

@Component({
  template: `<button type="button" cngxToggle [(value)]="bound">Lbl</button>`,
  imports: [CngxToggle],
})
class ButtonHost {
  bound = signal(false);
}

@Component({
  template: `<cngx-toggle [(value)]="bound">Mail me, see <a href="#policy">policy</a></cngx-toggle>`,
  imports: [CngxToggle],
})
class LinkLabelHost {
  bound = signal(false);
}

@Component({
  template: `<cngx-toggle
    [(value)]="bound"
    [disabled]="off()"
    [disabledReason]="reason()"
    (click)="clicks.set(clicks() + 1)"
  >Lbl</cngx-toggle>`,
  imports: [CngxToggle],
})
class ReasonHost {
  bound = signal(false);
  off = signal(true);
  reason = signal('');
  clicks = signal(0);
}

function key(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const de = fixture.debugElement.query(By.directive(CngxToggle));
  return {
    fixture,
    host: fixture.componentInstance,
    dir: de.injector.get(CngxToggle),
    el: de.nativeElement as HTMLElement,
  };
}

describe('CngxToggle', () => {
  it('initialises with role=switch, tabindex=0, aria-checked=false', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('switch');
    expect(el.getAttribute('aria-checked')).toBe('false');
    expect(el.getAttribute('tabindex')).toBe('0');
  });

  it('flips value and aria-checked on click via two-way binding', () => {
    const { fixture, el, host } = setup();
    el.click();
    fixture.detectChanges();
    expect(host.bound()).toBe(true);
    expect(el.getAttribute('aria-checked')).toBe('true');
  });

  it('flips value on Space and Enter, preventing default', () => {
    const { fixture, el } = setup();
    const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    el.dispatchEvent(space);
    fixture.detectChanges();
    expect(el.getAttribute('aria-checked')).toBe('true');
    expect(space.defaultPrevented).toBe(true);

    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    el.dispatchEvent(enter);
    fixture.detectChanges();
    expect(el.getAttribute('aria-checked')).toBe('false');
    expect(enter.defaultPrevented).toBe(true);
  });

  describe('activation keys', () => {
    it('on a <button> host leaves Space and Enter to the native click: one click, one flip', () => {
      const fixture = TestBed.createComponent(ButtonHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxToggle)).nativeElement as HTMLElement;
      const space = key(' ');
      const enter = key('Enter');
      el.dispatchEvent(space);
      el.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.bound()).toBe(false);
      expect(space.defaultPrevented).toBe(false);
      expect(enter.defaultPrevented).toBe(false);
      el.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.bound()).toBe(true);
    });

    it('an auto-repeat keydown cancels the default but does not flip again', () => {
      const { fixture, el, host } = setup();
      const repeat = key(' ', { repeat: true });
      el.dispatchEvent(repeat);
      fixture.detectChanges();
      expect(host.bound()).toBe(false);
      expect(repeat.defaultPrevented).toBe(true);
    });

    it('leaves a key from a focused descendant in the label to that descendant', () => {
      const fixture = TestBed.createComponent(LinkLabelHost);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
      const enter = key('Enter');
      link.dispatchEvent(enter);
      fixture.detectChanges();
      expect(fixture.componentInstance.bound()).toBe(false);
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
      expect(host.bound()).toBe(false);
    });
  });

  it('blocks click + keydown when disabled and reflects aria-disabled, tabindex=-1', () => {
    const { fixture, el, host } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(el.getAttribute('aria-disabled')).toBe('true');
    expect(el.getAttribute('tabindex')).toBe('-1');
    el.click();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    fixture.detectChanges();
    expect(host.bound()).toBe(false);
  });

  it('disabled without a reason leaves the tab order and refuses a consumer (click)', () => {
    const fixture = TestBed.createComponent(ReasonHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxToggle)).nativeElement as HTMLElement;
    expect(el.getAttribute('tabindex')).toBe('-1');
    el.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.clicks()).toBe(0);
    expect(fixture.componentInstance.bound()).toBe(false);
  });

  it('disabled with a reason stays a tab stop, announces the reason and refuses activation', () => {
    const fixture = TestBed.createComponent(ReasonHost);
    fixture.componentInstance.reason.set('Locked by your OS preference');
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    try {
      const el = fixture.debugElement.query(By.directive(CngxToggle)).nativeElement as HTMLElement;
      expect(el.getAttribute('tabindex')).toBe('0');
      expect(el.getAttribute('aria-disabled')).toBe('true');
      el.focus();
      expect(document.activeElement).toBe(el);
      const id = el.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      expect(el.querySelector(`#${id}`)?.textContent).toContain('Locked by your OS preference');

      el.click();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      fixture.detectChanges();
      expect(fixture.componentInstance.clicks()).toBe(0);
      expect(fixture.componentInstance.bound()).toBe(false);

      fixture.componentInstance.reason.set('');
      fixture.detectChanges();
      expect(el.getAttribute('tabindex')).toBe('-1');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('gates aria-describedby on disabled AND a reason, not the reason alone', () => {
    const { fixture, el, host } = setup();
    expect(el.getAttribute('aria-describedby')).toBeNull();

    // reason set while enabled describes a state the control is not in, so
    // nothing is referenced and the span stays out of reading order
    host.reason.set('Locked by your OS preference');
    fixture.detectChanges();
    expect(el.getAttribute('aria-describedby')).toBeNull();
    expect(
      el.querySelector('.cngx-toggle__sr-only')?.getAttribute('aria-hidden'),
    ).toBe('true');

    // disabled with the reason: it now applies and is announced
    host.off.set(true);
    fixture.detectChanges();
    const id = el.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    const span = el.querySelector(`#${id}`);
    expect(span?.getAttribute('aria-hidden')).toBeNull();
    expect(span?.textContent).toContain('Locked by your OS preference');
  });

  it('provides CNGX_CONTROL_VALUE useExisting (token resolves to the same instance)', () => {
    const { dir, fixture } = setup();
    const de = fixture.debugElement.query(By.directive(CngxToggle));
    expect(de.injector.get(CNGX_CONTROL_VALUE)).toBe(dir);
  });

  it('projects thumbGlyph inside the thumb span when provided', () => {
    @Component({
      template: `
        <ng-template #icon><span data-test="thumb-icon">★</span></ng-template>
        <cngx-toggle [thumbGlyph]="icon">L</cngx-toggle>
      `,
      imports: [CngxToggle],
    })
    class GlyphHost {}

    const fixture = TestBed.createComponent(GlyphHost);
    fixture.detectChanges();
    const projected = (fixture.nativeElement as HTMLElement).querySelector(
      '.cngx-toggle__thumb [data-test="thumb-icon"]',
    );
    expect(projected?.textContent).toBe('★');
  });

  describe('projected label as accessible name', () => {
    it('wires aria-labelledby to the projected label span', () => {
      @Component({
        template: `<cngx-toggle>Dark</cngx-toggle>`,
        imports: [CngxToggle],
      })
      class LabelHost {}

      const fixture = TestBed.createComponent(LabelHost);
      fixture.detectChanges();
      TestBed.tick(); // flush the afterNextRender projected-content probe
      fixture.detectChanges(); // reflect hasProjectedLabel onto the host binding

      const el = fixture.debugElement.query(By.directive(CngxToggle)).nativeElement as HTMLElement;
      const labelledby = el.getAttribute('aria-labelledby');
      expect(labelledby).toBeTruthy();
      // jsdom does not compute AccName; assert the wiring points at the
      // visible label span. Real accessible-name is covered by the e2e.
      const labelSpan = el.querySelector('.cngx-toggle__label');
      expect(labelSpan?.id).toBe(labelledby);
    });

    it('omits aria-labelledby for a label-less toggle so a consumer aria-label wins', () => {
      @Component({
        template: `<cngx-toggle aria-label="Mute"></cngx-toggle>`,
        imports: [CngxToggle],
      })
      class IconOnlyHost {}

      const fixture = TestBed.createComponent(IconOnlyHost);
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();

      const el = fixture.debugElement.query(By.directive(CngxToggle)).nativeElement as HTMLElement;
      expect(el.getAttribute('aria-labelledby')).toBeNull();
      expect(el.getAttribute('aria-label')).toBe('Mute');
    });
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
        template: `<cngx-toggle>L</cngx-toggle>`,
        imports: [CngxToggle],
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
      control.set(fixture.debugElement.query(By.directive(CngxToggle)).injector.get(CngxToggle));
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxToggle))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid is null when both invalid() and errorState() are false', () => {
      const { el } = setup();
      expect(el.getAttribute('aria-invalid')).toBeNull();
    });

    it('aria-errormessage always reflects errorMessageId (independent of invalid)', () => {
      @Component({
        template: `<cngx-toggle [errorMessageId]="msgId()" [(invalid)]="bad">L</cngx-toggle>`,
        imports: [CngxToggle],
      })
      class MsgHost {
        msgId = signal<string | null>('err-1');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxToggle))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-errormessage')).toBe('err-1');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBe('err-1');
    });
  });
});
