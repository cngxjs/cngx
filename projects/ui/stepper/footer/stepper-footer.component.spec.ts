import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CngxStep,
  CngxStepperNext,
  CngxStepperPresenter,
  CngxStepperPrevious,
  type CngxStepperHost,
  type CngxStepRegistration,
} from '@cngx/common/stepper';

import { CngxStepper } from '../stepper.component';
import { CngxStepperFooter } from './stepper-footer.component';
import {
  CngxStepperFooterCenter,
  CngxStepperFooterEnd,
  CngxStepperFooterStart,
} from './stepper-footer-regions';

function reg(id: string): CngxStepRegistration {
  return {
    id,
    kind: 'step',
    label: signal(id),
    disabled: signal(false),
    state: signal('idle'),
  };
}

@Component({
  standalone: true,
  imports: [
    CngxStepperFooter,
    CngxStepperFooterStart,
    CngxStepperFooterCenter,
    CngxStepperFooterEnd,
    CngxStepperPrevious,
    CngxStepperNext,
  ],
  template: `
    <cngx-stepper-footer>
      <button cngxStepperFooterStart cngxStepperPrevious>Back</button>
      <span cngxStepperFooterCenter>Step 1 of 3</span>
      <button cngxStepperFooterEnd cngxStepperNext>Next</button>
    </cngx-stepper-footer>
  `,
})
class StandaloneFooterHost {}

@Component({
  standalone: true,
  imports: [
    CngxStepperFooter,
    CngxStepperFooterStart,
    CngxStepperFooterEnd,
    CngxStepperPrevious,
    CngxStepperNext,
  ],
  hostDirectives: [CngxStepperPresenter],
  template: `
    <cngx-stepper-footer>
      <button cngxStepperFooterStart cngxStepperPrevious>Back</button>
      <button cngxStepperFooterEnd cngxStepperNext>Next</button>
    </cngx-stepper-footer>
  `,
})
class AmbientHostFooterHost {}

@Component({
  standalone: true,
  imports: [CngxStepperFooter, CngxStepperFooterEnd, CngxStepperNext],
  template: `
    <cngx-stepper-footer [host]="mockHost">
      <button cngxStepperFooterEnd cngxStepperNext>Next</button>
    </cngx-stepper-footer>
  `,
})
class ExplicitHostFooterHost {
  readonly mockHost = {
    canGoNext: signal(true),
    canGoPrevious: signal(false),
    busy: signal(false),
    selectNext: () => undefined,
    selectPrevious: () => undefined,
  } as unknown as CngxStepperHost;
}

@Component({
  standalone: true,
  imports: [
    CngxStepper,
    CngxStep,
    CngxStepperFooter,
    CngxStepperFooterStart,
    CngxStepperFooterEnd,
    CngxStepperPrevious,
    CngxStepperNext,
  ],
  template: `
    <cngx-stepper>
      <div cngxStep label="a"></div>
      <div cngxStep label="b"></div>
      <cngx-stepper-footer>
        <button cngxStepperFooterStart cngxStepperPrevious>Back</button>
        <button cngxStepperFooterEnd cngxStepperNext>Next</button>
      </cngx-stepper-footer>
    </cngx-stepper>
  `,
})
class NestedInStepperHost {}

@Component({
  standalone: true,
  imports: [CngxStepperFooter, CngxStepperFooterStart, CngxStepperFooterEnd],
  template: `
    <cngx-stepper-footer>
      <button cngxStepperFooterStart>Back</button>
      @if (last()) {
        <button cngxStepperFooterEnd class="finish">Finish</button>
      } @else {
        <button cngxStepperFooterEnd class="continue">Continue</button>
      }
    </cngx-stepper-footer>
  `,
})
class SwapFooterHost {
  readonly last = signal(false);
}

describe('CngxStepperFooter', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  describe('region projection', () => {
    it('projects content into the start / center / end regions', () => {
      const fixture = TestBed.createComponent(StandaloneFooterHost);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.cngx-stepper-footer__start')?.textContent).toContain('Back');
      expect(el.querySelector('.cngx-stepper-footer__center')?.textContent).toContain(
        'Step 1 of 3',
      );
      expect(el.querySelector('.cngx-stepper-footer__end')?.textContent).toContain('Next');
    });
  });

  describe('focus after a region control is replaced', () => {
    it('moves focus to the replacement in the same region instead of leaving it on body', async () => {
      const fixture = TestBed.createComponent(SwapFooterHost);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      (el.querySelector('.continue') as HTMLButtonElement).focus();
      expect(document.activeElement).toBe(el.querySelector('.continue'));

      fixture.componentInstance.last.set(true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(el.querySelector('.finish'));
    });

    // The browser reports `<html>` when the document element holds focus, and
    // `null` in a document without one; both count as unclaimed.
    for (const [label, reported] of [
      ['<html>', () => document.documentElement],
      ['null', () => null],
    ] as const) {
      it(`moves focus to the replacement when the removal leaves ${label} active`, async () => {
        const fixture = TestBed.createComponent(SwapFooterHost);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        (el.querySelector('.continue') as HTMLButtonElement).focus();

        const activeSpy = vi.spyOn(document, 'activeElement', 'get').mockImplementation(reported);
        try {
          fixture.componentInstance.last.set(true);
          fixture.detectChanges();
          await fixture.whenStable();
        } finally {
          activeSpy.mockRestore();
        }

        expect(document.activeElement).toBe(el.querySelector('.finish'));
      });
    }

    it('leaves focus alone when the focused control stays rendered', async () => {
      const fixture = TestBed.createComponent(SwapFooterHost);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const back = el.querySelector('[cngxStepperFooterStart]') as HTMLButtonElement;
      back.focus();

      fixture.componentInstance.last.set(true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(back);
    });

    // A click on an empty part of the page moved focus to body before the
    // programmatic step change; the footer must not pull it back.
    it('leaves focus on body when the user moved it out before the replacement', async () => {
      const fixture = TestBed.createComponent(SwapFooterHost);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const cont = el.querySelector('.continue') as HTMLButtonElement;
      cont.focus();
      cont.blur();
      await Promise.resolve();
      expect(document.activeElement).toBe(document.body);

      fixture.componentInstance.last.set(true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(document.body);
    });
  });

  describe('null host neutral set (disabled by default)', () => {
    it('renders nested nav buttons disabled when there is no host', () => {
      const fixture = TestBed.createComponent(StandaloneFooterHost);
      fixture.detectChanges();
      const prev = fixture.nativeElement.querySelector(
        '[cngxStepperPrevious]',
      ) as HTMLButtonElement;
      const next = fixture.nativeElement.querySelector('[cngxStepperNext]') as HTMLButtonElement;
      expect(prev.getAttribute('aria-disabled')).toBe('true');
      expect(next.getAttribute('aria-disabled')).toBe('true');
    });

    it('clicking a disabled nav button is a no-op (method forward no-ops)', () => {
      const fixture = TestBed.createComponent(StandaloneFooterHost);
      fixture.detectChanges();
      const next = fixture.nativeElement.querySelector('[cngxStepperNext]') as HTMLButtonElement;
      expect(() => next.click()).not.toThrow();
    });
  });

  describe('host resolution', () => {
    it('child nav atoms resolve the ambient host re-provided through the proxy', () => {
      const fixture = TestBed.createComponent(AmbientHostFooterHost);
      fixture.detectChanges();
      const presenter = fixture.debugElement.injector.get(CngxStepperPresenter);
      presenter.register(reg('a'));
      presenter.register(reg('b'));
      fixture.detectChanges();

      const prev = fixture.nativeElement.querySelector(
        '[cngxStepperPrevious]',
      ) as HTMLButtonElement;
      const next = fixture.nativeElement.querySelector('[cngxStepperNext]') as HTMLButtonElement;

      // First step: Back disabled, Next live.
      expect(prev.getAttribute('aria-disabled')).toBe('true');
      expect(next.getAttribute('aria-disabled')).toBeNull();

      next.click();
      fixture.detectChanges();
      expect(presenter.activeStepIndex()).toBe(1);
      // Last step: Next disabled, Back live.
      expect(next.getAttribute('aria-disabled')).toBe('true');
      expect(prev.getAttribute('aria-disabled')).toBeNull();
    });

    it('resolves an explicit [host] for a footer placed outside any stepper', () => {
      const fixture = TestBed.createComponent(ExplicitHostFooterHost);
      fixture.detectChanges();
      const next = fixture.nativeElement.querySelector('[cngxStepperNext]') as HTMLButtonElement;
      expect(next.getAttribute('aria-disabled')).toBeNull();
    });

    it('renders projected into <cngx-stepper> and wires its nav atoms to the host', () => {
      const fixture = TestBed.createComponent(NestedInStepperHost);
      fixture.detectChanges();
      const footer = fixture.nativeElement.querySelector(
        'cngx-stepper cngx-stepper-footer',
      ) as HTMLElement | null;
      // The ng-content slot renders the footer below the panels.
      expect(footer).not.toBeNull();
      const back = footer!.querySelector('[cngxStepperPrevious]') as HTMLButtonElement;
      const next = footer!.querySelector('[cngxStepperNext]') as HTMLButtonElement;
      // Ambient host resolved through the slot: first step disables Back, live Next.
      expect(back.getAttribute('aria-disabled')).toBe('true');
      expect(next.getAttribute('aria-disabled')).toBeNull();
    });

  it('registers the border-color token inherits: true so ancestor overrides reach the host', () => {
    // jsdom does not evaluate @property; asserted at CSS source like the
    // density/touch-target guards. inherits: false would pin the divider to
    // the registered initial for any value set above the footer host.
    const css = readFileSync(resolve(__dirname, 'stepper-footer.css'), 'utf-8');
    const block = /@property --cngx-stepper-footer-border-color \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(block).toContain('inherits: true');
  });
  });
});
