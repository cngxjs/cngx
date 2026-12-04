import { Component, ErrorHandler, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxChip } from '@cngx/common/display';
import { describe, expect, it, vi } from 'vitest';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { spyOnOutput } from '@cngx/testing';
import { CngxRuntimeError } from '@cngx/utils';

import { CngxChipGroup } from '../chip-group/chip-group.component';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxChipInteraction } from './chip-interaction.directive';

@Component({
  template: `
    <cngx-chip
      cngxChipInteraction
      [value]="'tag-1'"
      [(selected)]="bound"
      [disabled]="off()"
      [removable]="true"
      (removeRequest)="removed.set(removed() + 1)"
      >Tag 1</cngx-chip
    >
  `,
  imports: [CngxChip, CngxChipInteraction],
})
class Host {
  bound = signal(false);
  off = signal(false);
  removed = signal(0);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
  return {
    fixture,
    host: fixture.componentInstance,
    dir: de.injector.get(CngxChipInteraction) as CngxChipInteraction<string>,
    el: de.nativeElement as HTMLElement,
    de,
  };
}

@Component({
  template: `
    <cngx-chip-group label="Tags">
      <cngx-chip cngxChipInteraction [value]="'tag-1'">Tag 1</cngx-chip>
    </cngx-chip-group>
  `,
  imports: [CngxChip, CngxChipGroup, CngxChipInteraction],
})
class InGroupHost {}

async function renderReportingErrors<T>(component: new () => T) {
  const handleError = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: ErrorHandler, useValue: { handleError } }],
  });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  await fixture.whenStable();
  return handleError;
}

describe('CngxChipInteraction', () => {
  describe('misuse inside a chip group (CNGX1044)', () => {
    it('reports a CngxRuntimeError with code CNGX1044 after the first render', async () => {
      const handleError = await renderReportingErrors(InGroupHost);
      expect(handleError).toHaveBeenCalledTimes(1);
      const [err] = handleError.mock.calls[0] as [unknown];
      expect(err).toBeInstanceOf(CngxRuntimeError);
      expect(err).toEqual(
        expect.objectContaining({
          name: 'CngxRuntimeError',
          code: 'CNGX1044',
          message: expect.stringMatching(
            /^CNGX1044: \[cngxChipInteraction\] must not be used inside <cngx-chip-group> \/ <cngx-multi-chip-group>; /,
          ),
        }),
      );
    });

    it('skips the check when ngDevMode is off, as in a production build', async () => {
      vi.stubGlobal('ngDevMode', false);
      try {
        const handleError = await renderReportingErrors(InGroupHost);
        expect(handleError).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('reports nothing for a chip outside a group', async () => {
      const handleError = await renderReportingErrors(Host);
      expect(handleError).not.toHaveBeenCalled();
    });
  });

  it('initialises with role=checkbox, aria-checked=false, tabindex=0', () => {
    const { el } = setup();
    expect(el.getAttribute('role')).toBe('checkbox');
    expect(el.getAttribute('aria-selected')).toBeNull();
    expect(el.getAttribute('aria-readonly')).toBeNull();
    expect(el.getAttribute('aria-checked')).toBe('false');
    expect(el.getAttribute('tabindex')).toBe('0');
  });

  it('toggles selected on click and reflects aria-checked reactively', () => {
    const { fixture, el, host } = setup();
    el.click();
    fixture.detectChanges();
    expect(host.bound()).toBe(true);
    expect(el.getAttribute('aria-checked')).toBe('true');
    el.click();
    fixture.detectChanges();
    expect(host.bound()).toBe(false);
  });

  it('toggles selected on Space and Enter, preventing default', () => {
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

  it('emits removeRequest on Backspace and Delete', () => {
    const { fixture, el, host } = setup();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    fixture.detectChanges();
    expect(host.removed()).toBe(2);
  });

  it('blocks all interactions when disabled (aria-disabled, tabindex=-1)', () => {
    const { fixture, el, host } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(el.getAttribute('aria-disabled')).toBe('true');
    expect(el.getAttribute('tabindex')).toBe('-1');
    el.click();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    fixture.detectChanges();
    expect(host.bound()).toBe(false);
    expect(host.removed()).toBe(0);
  });

  it('does NOT toggle when click originates inside the chip close button', () => {
    const { fixture, el, host } = setup();
    const closeBtn = el.querySelector('.cngx-chip__remove') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    closeBtn.click();
    fixture.detectChanges();
    // Close-button click bubbles to host (click), but the directive's
    // isCloseButtonClick guard short-circuits - the chip stays unselected.
    expect(host.bound()).toBe(false);
  });

  it('provides CNGX_CONTROL_VALUE via useExisting', () => {
    const { dir, de } = setup();
    expect(de.injector.get(CNGX_CONTROL_VALUE)).toBe(dir);
  });

  // NOTE: the dev-mode ancestor-guard is intentionally not unit-tested
  // here - the throw fires inside `afterNextRender`, after TestBed's
  // synchronous assertions have already returned. Production-mode
  // behaviour (no ancestor read, no throw) and the guard's correctness
  // when a misuse is wired (throws "must NOT be used inside …") are
  // verified by static review + the dev-app demo. Asserting on the
  // throw through TestBed without zone-aware infrastructure produces
  // noisy unhandled-error stderr without a meaningful assertion target.

  describe('aria-describedby gating (Toggle/Radio convergence)', () => {
    @Component({
      template: `
        <cngx-chip
          cngxChipInteraction
          [value]="'tag-1'"
          [disabled]="off()"
          [disabledReason]="reason()"
          [cngxDescribedBy]="customId()"
          >Tag 1</cngx-chip
        >
      `,
      imports: [CngxChip, CngxChipInteraction],
    })
    class GateHost {
      off = signal(false);
      reason = signal('');
      customId = signal<string | null>(null);
    }

    function setupGate() {
      const fixture = TestBed.createComponent(GateHost);
      fixture.detectChanges();
      const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
      return { fixture, host: fixture.componentInstance, el: de.nativeElement as HTMLElement };
    }

    it('gates the reason id and the span visibility on disabled AND a reason', () => {
      const { fixture, host, el } = setupGate();
      expect(el.getAttribute('aria-describedby')).toBeNull();

      // reason set while enabled describes a state the chip is not in
      host.reason.set('Tag is locked by your role');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      const span = el.querySelector('[id^="cngx-chip-desc"]');
      expect(span?.getAttribute('aria-hidden')).toBe('true');
      expect(span?.textContent).toBe('');

      // disabled with the reason: it applies and is announced
      host.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBe(span?.id);
      expect(span?.getAttribute('aria-hidden')).toBeNull();
      expect(span?.textContent).toContain('Tag is locked by your role');

      // re-enabling retracts the reference and re-hides the span
      host.off.set(false);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBeNull();
      expect(span?.getAttribute('aria-hidden')).toBe('true');
    });

    it('falls back to the consumer cngxDescribedBy id while the reason does not apply', () => {
      const { fixture, host, el } = setupGate();
      host.customId.set('chip-custom-desc');
      host.reason.set('Locked');
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toBe('chip-custom-desc');

      // the active disabled-reason wins over the custom id
      host.off.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-describedby')).toMatch(/^cngx-chip-desc/);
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
        template: `<cngx-chip cngxChipInteraction [value]="'a'" [(selected)]="b">A</cngx-chip>`,
        imports: [CngxChip, CngxChipInteraction],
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
        b = signal(false);
      }
      const fixture = TestBed.createComponent(FieldHost);
      control.set(
        fixture.debugElement
          .query(By.directive(CngxChipInteraction))
          .injector.get(CngxChipInteraction),
      );
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxChipInteraction))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-invalid')).toBe('true');
    });

    it('aria-invalid is null when both invalid() and errorState() are false', () => {
      const { el } = setup();
      expect(el.getAttribute('aria-invalid')).toBeNull();
    });

    it('aria-errormessage always reflects errorMessageId (independent of invalid)', () => {
      @Component({
        template: `<cngx-chip
          cngxChipInteraction
          [value]="'a'"
          [(selected)]="b"
          [errorMessageId]="msgId()"
          [(invalid)]="bad"
          >A</cngx-chip
        >`,
        imports: [CngxChip, CngxChipInteraction],
      })
      class MsgHost {
        b = signal(false);
        msgId = signal<string | null>('chip-err');
        bad = signal(false);
      }
      const fixture = TestBed.createComponent(MsgHost);
      fixture.detectChanges();
      const el = fixture.debugElement.query(By.directive(CngxChipInteraction))
        .nativeElement as HTMLElement;
      expect(el.getAttribute('aria-errormessage')).toBe('chip-err');
      fixture.componentInstance.bad.set(true);
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBe('chip-err');
    });
  });
});

@Component({
  template: `
    <button type="button" cngxChipInteraction [value]="'a'" [(selected)]="bound">A</button>
  `,
  imports: [CngxChipInteraction],
})
class NativeButtonHost {
  bound = signal(false);
}

function key(target: HTMLElement, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

@Component({
  template: `<cngx-chip cngxChipInteraction [value]="'a'" id="tag-a">A</cngx-chip>`,
  imports: [CngxChip, CngxChipInteraction],
})
class StaticIdHost {}

@Component({
  template: `<cngx-chip cngxChipInteraction [value]="'a'" [id]="chipId()">A</cngx-chip>`,
  imports: [CngxChip, CngxChipInteraction],
})
class BoundIdHost {
  readonly chipId = signal<string | null>('first');
}

describe('CngxChipInteraction consumer id', () => {
  function chip<C>(cmp: new () => C) {
    const fixture = TestBed.createComponent(cmp);
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
    return {
      fixture,
      el: de.nativeElement as HTMLElement,
      dir: de.injector.get(CngxChipInteraction),
    };
  }

  it('keeps a static id attribute on the host and reports it', () => {
    const { el, dir } = chip(StaticIdHost);
    expect(el.id).toBe('tag-a');
    expect(dir.id()).toBe('tag-a');
  });

  it('follows an [id] binding and falls back to the generated id on null or empty', () => {
    const { fixture, el, dir } = chip(BoundIdHost);
    expect(el.id).toBe('first');
    expect(dir.id()).toBe('first');
    fixture.componentInstance.chipId.set('second');
    fixture.detectChanges();
    expect(el.id).toBe('second');
    expect(dir.id()).toBe('second');
    fixture.componentInstance.chipId.set(null);
    fixture.detectChanges();
    expect(dir.id()).toMatch(/^cngx-chip-/);
    expect(el.id).toBe(dir.id());
    fixture.componentInstance.chipId.set('');
    fixture.detectChanges();
    expect(dir.id()).toMatch(/^cngx-chip-/);
    expect(el.id).toBe(dir.id());
    fixture.componentInstance.chipId.set(null);
    fixture.detectChanges();
    expect(el.id).toBe(dir.id());
  });

  it('uses the generated id without a consumer id', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
    const dir = de.injector.get(CngxChipInteraction);
    expect(dir.id()).toMatch(/^cngx-chip-/);
    expect((de.nativeElement as HTMLElement).id).toBe(dir.id());
  });
});

describe('CngxChipInteraction keys on the remove button', () => {
  it.each([' ', 'Enter', 'Delete', 'Backspace'])(
    '%j bubbling from the remove button neither toggles nor requests removal, nor is cancelled',
    (k) => {
      const { fixture, el, host } = setup();
      const closeBtn = el.querySelector('.cngx-chip__remove') as HTMLButtonElement;
      expect(closeBtn).not.toBeNull();
      const event = key(closeBtn, k);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(false);
      expect(host.bound()).toBe(false);
      expect(host.removed()).toBe(0);
    },
  );

  it('a held Space toggles once', () => {
    const { fixture, el, host } = setup();
    key(el, ' ');
    const repeat = key(el, ' ', { repeat: true });
    fixture.detectChanges();
    expect(repeat.defaultPrevented).toBe(true);
    expect(host.bound()).toBe(true);
  });

  it('a disabled chip cancels Space without toggling', () => {
    const { fixture, el, host } = setup();
    host.off.set(true);
    fixture.detectChanges();
    expect(key(el, ' ').defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(host.bound()).toBe(false);
  });

  it('a native button host activates once, through the browser click only', () => {
    const fixture = TestBed.createComponent(NativeButtonHost);
    fixture.detectChanges();
    const button = fixture.debugElement.query(By.directive(CngxChipInteraction))
      .nativeElement as HTMLButtonElement;
    const enter = key(button, 'Enter');
    const space = key(button, ' ');
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBe(false);
    expect(space.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.bound()).toBe(false);
    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.bound()).toBe(true);
  });
});

describe('CngxChipInteraction clicks on the remove button', () => {
  function clickRemove(el: HTMLElement): MouseEvent {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    (el.querySelector('.cngx-chip__remove') as HTMLButtonElement).dispatchEvent(event);
    return event;
  }

  it('emits (remove) once without toggling while enabled', () => {
    @Component({
      template: `<cngx-chip
        cngxChipInteraction
        [value]="'a'"
        [(selected)]="b"
        [removable]="true"
        (remove)="removed.set(removed() + 1)"
        >A</cngx-chip
      >`,
      imports: [CngxChip, CngxChipInteraction],
    })
    class RemoveHost {
      b = signal(false);
      removed = signal(0);
    }
    const fixture = TestBed.createComponent(RemoveHost);
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('cngx-chip') as HTMLElement;
    expect(clickRemove(el).defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.removed()).toBe(1);
    expect(fixture.componentInstance.b()).toBe(false);
  });

  it('emits no (remove) and does not toggle while disabled', () => {
    @Component({
      template: `<cngx-chip
        cngxChipInteraction
        [value]="'a'"
        [(selected)]="b"
        [disabled]="true"
        [removable]="true"
        (remove)="removed.set(removed() + 1)"
        >A</cngx-chip
      >`,
      imports: [CngxChip, CngxChipInteraction],
    })
    class DisabledRemoveHost {
      b = signal(false);
      removed = signal(0);
    }
    const fixture = TestBed.createComponent(DisabledRemoveHost);
    fixture.detectChanges();
    clickRemove(fixture.nativeElement.querySelector('cngx-chip') as HTMLElement);
    fixture.detectChanges();
    expect(fixture.componentInstance.removed()).toBe(0);
    expect(fixture.componentInstance.b()).toBe(false);
  });

  it('emits no (remove) and does not toggle as the control of a readonly field', () => {
    const control = signal<object | undefined>(undefined);
    @Component({
      template: `<cngx-chip
        cngxChipInteraction
        [value]="'a'"
        [(selected)]="b"
        [removable]="true"
        (remove)="removed.set(removed() + 1)"
        >A</cngx-chip
      >`,
      imports: [CngxChip, CngxChipInteraction],
      providers: [
        {
          provide: CNGX_FORM_FIELD_HOST,
          useValue: {
            showError: () => false,
            markAsTouched: () => undefined,
            readonly: () => true,
            control,
          },
        },
      ],
    })
    class ReadonlyRemoveHost {
      b = signal(false);
      removed = signal(0);
    }
    const fixture = TestBed.createComponent(ReadonlyRemoveHost);
    control.set(
      fixture.debugElement
        .query(By.directive(CngxChipInteraction))
        .injector.get(CngxChipInteraction),
    );
    fixture.detectChanges();
    clickRemove(fixture.nativeElement.querySelector('cngx-chip') as HTMLElement);
    fixture.detectChanges();
    expect(fixture.componentInstance.removed()).toBe(0);
    expect(fixture.componentInstance.b()).toBe(false);
  });
});

describe('CngxChipInteraction readonly field', () => {
  it('sets aria-readonly as the control of a readonly field', () => {
    const control = signal<object | undefined>(undefined);
    @Component({
      template: `<cngx-chip cngxChipInteraction [value]="'a'" [(selected)]="b">A</cngx-chip>`,
      imports: [CngxChip, CngxChipInteraction],
      providers: [
        {
          provide: CNGX_FORM_FIELD_HOST,
          useValue: {
            showError: () => false,
            markAsTouched: () => undefined,
            readonly: signal(true),
            control,
          },
        },
      ],
    })
    class ReadonlyAriaHost {
      b = signal(false);
    }
    const fixture = TestBed.createComponent(ReadonlyAriaHost);
    const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
    fixture.detectChanges();
    const el = de.nativeElement as HTMLElement;
    expect(el.getAttribute('aria-readonly')).toBeNull();
    control.set(de.injector.get(CngxChipInteraction));
    fixture.detectChanges();
    expect(el.getAttribute('aria-readonly')).toBe('true');
  });
});

describe('CngxChipInteraction field wiring', () => {
  it('a readonly field keeps a checked chip on click, Space and Enter, and emits no removeRequest', () => {
    const control = signal<object | undefined>(undefined);
    @Component({
      template: `<cngx-chip cngxChipInteraction [value]="'a'" [(selected)]="b">A</cngx-chip>`,
      imports: [CngxChip, CngxChipInteraction],
      providers: [
        {
          provide: CNGX_FORM_FIELD_HOST,
          useValue: {
            control,
            labelId: () => 'f-label',
            readonly: () => true,
            showError: () => false,
            markAsTouched: () => undefined,
          },
        },
      ],
    })
    class ReadonlyCheckedHost {
      b = signal(true);
    }
    const fixture = TestBed.createComponent(ReadonlyCheckedHost);
    const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
    const dir = de.injector.get(CngxChipInteraction);
    control.set(dir);
    const spy = spyOnOutput(dir.removeRequest);
    fixture.detectChanges();
    const el = de.nativeElement as HTMLElement;

    el.click();
    for (const key of [' ', 'Enter', 'Delete', 'Backspace']) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    }
    fixture.detectChanges();

    expect(fixture.componentInstance.b()).toBe(true);
    expect(el.getAttribute('aria-checked')).toBe('true');
    expect(spy.callCount()).toBe(0);
    expect(el.getAttribute('tabindex')).toBe('0');
    expect(el.getAttribute('aria-readonly')).toBe('true');
    spy.destroy();
  });

  it('aria-labelledby is null when the field control is another element', () => {
    const control = signal<object | undefined>(undefined);
    @Component({
      template: `<cngx-chip cngxChipInteraction [value]="'a'">A</cngx-chip>`,
      imports: [CngxChip, CngxChipInteraction],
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
    class OtherControlHost {}
    const fixture = TestBed.createComponent(OtherControlHost);
    const de = fixture.debugElement.query(By.directive(CngxChipInteraction));
    control.set(de.injector.get(CngxChipInteraction));
    fixture.detectChanges();
    const el = de.nativeElement as HTMLElement;
    expect(el.getAttribute('aria-labelledby')).toMatch(/^f-label /);

    control.set({});
    fixture.detectChanges();
    expect(el.getAttribute('aria-labelledby')).toBeNull();
  });
});

describe('CngxChipInteraction and CNGX1087', () => {
  it('a removable interaction chip does not warn CNGX1087', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { fixture } = setup();
    await fixture.whenStable();
    const warnings = warnSpy.mock.calls.filter((call) => /^CNGX1087:/.test(String(call[0])));
    warnSpy.mockRestore();
    expect(warnings.length).toBe(0);
  });
});
