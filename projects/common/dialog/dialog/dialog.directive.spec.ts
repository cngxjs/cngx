import { Component, inject, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of, type Observable } from 'rxjs';

import { CNGX_HOTKEY_REGISTRY, injectHotkey } from '@cngx/common/interactive';
import { createScrollLock } from '@cngx/common/layout';

import { CngxDialog } from './dialog.directive';
import { CngxDialogTitle } from './dialog-title.directive';
import { CngxDialogDescription } from './dialog-description.directive';
import { CngxDialogClose } from './dialog-close.directive';
import { CngxDialogStack, provideDialogStack } from './dialog-stack';

// ── Test helpers ────────────────────────────────────────────────────────

// JSDOM does not implement HTMLDialogElement.showModal/show/close, so we stub them.
function stubDialogElement(el: HTMLDialogElement): void {
  // Unconditional instance assignment: the builder runs with isolate:false,
  // and dialog.service.spec.ts polyfills these on the shared prototype - a
  // ??= here would then skip the spy and toHaveBeenCalled() blows up.
  el.showModal = vi.fn(() => {
    el.setAttribute('open', '');
  });
  el.show = vi.fn(() => {
    el.setAttribute('open', '');
  });
  const originalClose = el.close?.bind(el);
  el.close = vi.fn((returnValue?: string) => {
    el.removeAttribute('open');
    if (originalClose) {
      try {
        originalClose(returnValue);
      } catch {
        // JSDOM may throw
      }
    }
  });
  // Stub getComputedStyle to report no transitions (skip closing state)
  vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
    transitionDuration: '0s',
  } as unknown as CSSStyleDeclaration);
}

// stubDialogElement spies on the global getComputedStyle. The shared setup file
// restores timers and unstubs globals but does not touch spies, so without this
// the stub would answer every later spec file in the project.
afterEach(() => {
  vi.restoreAllMocks();
});

// ── Test hosts ──────────────────────────────────────────────────────────

@Component({
  template: `
    <dialog cngxDialog #dlg="cngxDialog">
      <h2 cngxDialogTitle>Test Title</h2>
      <p cngxDialogDescription>Test Description</p>
      <button [cngxDialogClose]="true" id="confirm">Confirm</button>
      <button cngxDialogClose id="dismiss">Dismiss</button>
    </dialog>
  `,
  imports: [CngxDialog, CngxDialogTitle, CngxDialogDescription, CngxDialogClose],
})
class FullDialogHost {
  readonly dialog = viewChild.required(CngxDialog);
}

@Component({
  template: `<dialog cngxDialog [modal]="modal()" #dlg="cngxDialog"></dialog>`,
  imports: [CngxDialog],
})
class ModalToggleHost {
  readonly modal = signal(true);
  readonly dialog = viewChild.required(CngxDialog);
}

@Component({
  template: `
    <dialog cngxDialog [modal]="false" #dlg="cngxDialog">
      <h2 cngxDialogTitle>Filters</h2>
    </dialog>
  `,
  imports: [CngxDialog, CngxDialogTitle],
})
class TitledNonModalHost {
  readonly dialog = viewChild.required(CngxDialog);
}

@Component({
  template: `
    <dialog cngxDialog [modal]="false" #dlg="cngxDialog">
      <h2 cngxDialogTitle>{{ title() }}</h2>
    </dialog>
  `,
  imports: [CngxDialog, CngxDialogTitle],
})
class LateTitleNonModalHost {
  readonly title = signal('');
  readonly dialog = viewChild.required(CngxDialog);
}

@Component({
  template: `
    <dialog cngxDialog [closeOnBackdropClick]="false" [closeOnEscape]="false" #dlg="cngxDialog">
      <h2 cngxDialogTitle>Blocking</h2>
    </dialog>
  `,
  imports: [CngxDialog, CngxDialogTitle],
})
class BlockingDialogHost {
  readonly dialog = viewChild.required(CngxDialog);
}

@Component({
  template: `
    <dialog cngxDialog #dlg="cngxDialog">
      <fieldset disabled><button id="fieldset-disabled">Locked</button></fieldset>
      <button id="enabled">Enabled</button>
    </dialog>
  `,
  imports: [CngxDialog],
})
class DisabledFieldsetHost {
  readonly dialog = viewChild.required(CngxDialog);
}

function setup<T>(hostType: new () => T) {
  const fixture = TestBed.createComponent(hostType);
  fixture.detectChanges();
  TestBed.flushEffects();
  const dialogEl = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
  stubDialogElement(dialogEl);
  return { fixture, dialogEl };
}

/** Open dialog fully - flushes the rAF so state becomes 'open'. */
function openFully<T extends { dialog: ReturnType<typeof viewChild.required<CngxDialog>> }>(
  fixture: { componentInstance: T; detectChanges: () => void },
  dialogEl: HTMLDialogElement,
): CngxDialog {
  const dialog = fixture.componentInstance.dialog();
  dialog.open();
  vi.advanceTimersByTime(16); // flush requestAnimationFrame
  fixture.detectChanges();
  TestBed.flushEffects();
  return dialog;
}

// ── Tests ───────────────────────────────────────────────────────────────

describe('CngxDialog', () => {
  beforeEach(() => vi.useFakeTimers());

  describe('initial state', () => {
    it('starts in closed state', () => {
      const { fixture } = setup(FullDialogHost);
      expect(fixture.componentInstance.dialog().lifecycle()).toBe('closed');
    });

    it('result is undefined initially', () => {
      const { fixture } = setup(FullDialogHost);
      expect(fixture.componentInstance.dialog().result()).toBeUndefined();
    });

    it('has a unique id', () => {
      const { fixture } = setup(FullDialogHost);
      expect(fixture.componentInstance.dialog().id()).toMatch(/^cngx-dialog-\d+$/);
    });
  });

  describe('open()', () => {
    it('transitions to opening then open', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      dialog.open();
      expect(dialog.lifecycle()).toBe('opening');
      expect(dialogEl.showModal).toHaveBeenCalled();

      // Simulate afterNextRender - flush effects
      fixture.detectChanges();
      TestBed.flushEffects();
    });

    it('calls showModal() when modal is true', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      fixture.componentInstance.dialog().open();
      expect(dialogEl.showModal).toHaveBeenCalled();
    });

    it('calls show() when modal is false', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      fixture.componentInstance.modal.set(false);
      fixture.detectChanges();
      TestBed.flushEffects();

      fixture.componentInstance.dialog().open();
      expect(dialogEl.show).toHaveBeenCalled();
    });

    it('resets result from previous cycle', () => {
      const { fixture } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      dialog.open();
      dialog.close('first' as unknown as never);
      expect(dialog.result()).toBe('first');

      // Re-open resets result
      dialog.open();
      expect(dialog.result()).toBeUndefined();
    });

    it('does nothing if already open', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();
      dialog.open(); // second call
      expect(dialogEl.showModal).toHaveBeenCalledTimes(1);
    });
  });

  describe('first-focusable', () => {
    it('skips a control disabled by its fieldset', () => {
      const { fixture, dialogEl } = setup(DisabledFieldsetHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      openFully(fixture, dialogEl);

      expect(document.activeElement?.id).toBe('enabled');
      (fixture.nativeElement as HTMLElement).remove();
    });
  });

  describe('close()', () => {
    it('sets result and transitions to closed (no transition)', () => {
      const { fixture } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      dialog.open();
      dialog.close(42 as unknown as never);

      // No transition → skips closing, goes straight to closed
      expect(dialog.lifecycle()).toBe('closed');
      expect(dialog.result()).toBe(42);
    });
  });

  describe('dismiss()', () => {
    it('sets result to dismissed', () => {
      const { fixture } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      dialog.open();
      dialog.dismiss();

      expect(dialog.lifecycle()).toBe('closed');
      expect(dialog.result()).toBe('dismissed');
    });
  });

  describe('Escape handling', () => {
    it('dismisses on cancel event when closeOnEscape is true', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();

      const cancelEvent = new Event('cancel', { cancelable: true });
      dialogEl.dispatchEvent(cancelEvent);
      fixture.detectChanges();

      expect(cancelEvent.defaultPrevented).toBe(true);
      expect(dialog.result()).toBe('dismissed');
    });

    it('does not dismiss when closeOnEscape is false', () => {
      const { fixture, dialogEl } = setup(BlockingDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();

      const cancelEvent = new Event('cancel', { cancelable: true });
      dialogEl.dispatchEvent(cancelEvent);
      fixture.detectChanges();

      expect(cancelEvent.defaultPrevented).toBe(true);
      expect(dialog.lifecycle()).not.toBe('closed');
    });
  });

  describe('backdrop click', () => {
    /** Simulate a dialog content rect at (100, 100) to (400, 300). */
    function mockRect(dialogEl: HTMLDialogElement): void {
      vi.spyOn(dialogEl, 'getBoundingClientRect').mockReturnValue({
        left: 100,
        right: 400,
        top: 100,
        bottom: 300,
        width: 300,
        height: 200,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      });
    }

    function pointerDownAt(dialogEl: HTMLDialogElement, x: number, y: number): void {
      dialogEl.dispatchEvent(new MouseEvent('pointerdown', { clientX: x, clientY: y }));
    }

    it('dismisses when the interaction starts and ends on the backdrop', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = openFully(fixture, dialogEl);
      expect(dialog.lifecycle()).toBe('open');
      mockRect(dialogEl);

      pointerDownAt(dialogEl, 50, 50);
      dialogEl.dispatchEvent(new MouseEvent('click', { clientX: 50, clientY: 50, bubbles: true }));
      fixture.detectChanges();

      expect(dialog.result()).toBe('dismissed');
    });

    it('does not dismiss a text-selection drag that started inside the content', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = openFully(fixture, dialogEl);
      mockRect(dialogEl);

      // Selection starts inside the content rect, mouseup lands on the
      // backdrop - the browser synthesises a click on the dialog with
      // outside coordinates.
      pointerDownAt(dialogEl, 200, 200);
      dialogEl.dispatchEvent(new MouseEvent('click', { clientX: 50, clientY: 50, bubbles: true }));
      fixture.detectChanges();

      expect(dialog.lifecycle()).toBe('open');
    });

    it('does not dismiss keyboard clicks from child controls reporting (0, 0)', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = openFully(fixture, dialogEl);
      mockRect(dialogEl);

      // Enter/Space on a child control fires a click with (0, 0) coordinates
      // whose target is the control, never the dialog element.
      const titleEl = fixture.nativeElement.querySelector('[cngxDialogTitle]') as HTMLElement;
      titleEl.dispatchEvent(new MouseEvent('click', { clientX: 0, clientY: 0, bubbles: true }));
      fixture.detectChanges();

      expect(dialog.lifecycle()).toBe('open');
    });

    it('does not dismiss when closeOnBackdropClick is false', () => {
      const { fixture, dialogEl } = setup(BlockingDialogHost);
      const dialog = openFully(fixture, dialogEl);
      mockRect(dialogEl);

      pointerDownAt(dialogEl, 50, 50);
      dialogEl.dispatchEvent(new MouseEvent('click', { clientX: 50, clientY: 50, bubbles: true }));
      fixture.detectChanges();

      expect(dialog.lifecycle()).not.toBe('closed');
    });
  });

  describe('ARIA', () => {
    it('sets aria-labelledby from CngxDialogTitle', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();
      fixture.detectChanges();
      TestBed.flushEffects();

      const labelledBy = dialogEl.getAttribute('aria-labelledby');
      expect(labelledBy).toMatch(/-title$/);
    });

    it('sets aria-describedby from CngxDialogDescription', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();
      fixture.detectChanges();
      TestBed.flushEffects();

      const describedBy = dialogEl.getAttribute('aria-describedby');
      expect(describedBy).toMatch(/-desc$/);
    });

    it('emits neither labelling attribute without title and description sources', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      fixture.componentInstance.dialog().open();
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(dialogEl.getAttribute('aria-labelledby')).toBeNull();
      expect(dialogEl.getAttribute('aria-describedby')).toBeNull();
    });

    it('merges registered supplemental ids after the description id and releases them', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      const descId = dialogEl.getAttribute('aria-describedby');

      // Both channel shapes: reactive id and fixed plain-string id.
      const releaseSignal = dialog.registerDescribedBy(signal('extra-instruction'));
      const releasePlain = dialog.registerDescribedBy('plain-instruction');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.getAttribute('aria-describedby')).toBe(
        `${descId} extra-instruction plain-instruction`,
      );

      releaseSignal();
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.getAttribute('aria-describedby')).toBe(`${descId} plain-instruction`);

      releasePlain();
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.getAttribute('aria-describedby')).toBe(descId);
    });

    it('warns in dev mode when a second title registers while one is live', () => {
      const { fixture } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      // FullDialogHost's declarative title is already registered.
      const release = dialog.registerTitle({ id: signal('rogue-title') });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0][0]).toMatch(
        new RegExp(
          `^CNGX1014: \\[cngxDialog\\] dialog "${dialog.id()}" has a second title registered while another is live\\. .*a template-declared title wins over a registered one`,
        ),
      );

      release();
    });

    it('warns in dev mode when a non-modal dialog opens without a title', () => {
      const { fixture } = setup(ModalToggleHost);
      fixture.componentInstance.modal.set(false);
      fixture.detectChanges();
      TestBed.flushEffects();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warnSpy.mockClear();
      const dialog = openFully(fixture, fixture.nativeElement.querySelector('dialog'));
      const calls = warnSpy.mock.calls.filter(([m]) => /^CNGX1015: /.test(String(m)));
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toMatch(
        new RegExp(`^CNGX1015: \\[cngxDialog\\] non-modal dialog "${dialog.id()}" opened without a title\\. `),
      );
    });

    it('does not warn for a titled non-modal dialog, which announces its title', () => {
      const { fixture, dialogEl } = setup(TitledNonModalHost);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warnSpy.mockClear();
      openFully(fixture, dialogEl);
      expect(warnSpy.mock.calls.some(([m]) => /^CNGX1015: /.test(String(m)))).toBe(false);
    });

    it('checks the title when the dialog reaches open, the moment the announcement reads it', () => {
      const { fixture } = setup(LateTitleNonModalHost);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warnSpy.mockClear();
      const dialog = fixture.componentInstance.dialog();
      dialog.open();
      fixture.componentInstance.title.set('Filters');
      fixture.detectChanges();
      vi.advanceTimersByTime(16);
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(warnSpy.mock.calls.some(([m]) => /^CNGX1015: /.test(String(m)))).toBe(false);
    });

    it('does not warn for an untitled modal dialog', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warnSpy.mockClear();
      openFully(fixture, dialogEl);
      expect(warnSpy.mock.calls.some(([m]) => /^CNGX1015: /.test(String(m)))).toBe(false);
    });

    it('does not warn when the first description registers', () => {
      const { fixture } = setup(ModalToggleHost);
      const dialog = fixture.componentInstance.dialog();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const release = dialog.registerDescription({ id: signal('only-desc') });
      expect(warnSpy).not.toHaveBeenCalled();

      release();
    });

    it('sets aria-modal only when modal and not closed', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      // Closed → no aria-modal
      fixture.detectChanges();
      expect(dialogEl.getAttribute('aria-modal')).toBeNull();

      // Open modal → aria-modal="true"
      dialog.open();
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    });

    it('contains an aria-live region', () => {
      const { dialogEl } = setup(FullDialogHost);
      const liveRegion = dialogEl.querySelector('[aria-live="polite"]');
      expect(liveRegion).not.toBeNull();
    });

    it('keeps the live region visually hidden but perceivable to AT', () => {
      const { dialogEl } = setup(FullDialogHost);
      const liveRegion = dialogEl.querySelector('[aria-live="polite"]') as HTMLElement;
      // sr-only recipe: off-screen clip, never display:none - a hidden live
      // region would silence every announce.
      expect(liveRegion.className).toBe('cngx-sr-only');
      expect(liveRegion.style.position).toBe('absolute');
      expect(liveRegion.style.display).not.toBe('none');
    });

    it('announces the current title text on each open, not a cached first read', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = openFully(fixture, dialogEl);
      const liveRegion = dialogEl.querySelector('[aria-live="polite"]') as HTMLElement;
      expect(liveRegion.textContent).toBe('Test Title');

      dialog.dismiss();
      fixture.detectChanges();

      // Title changed between opens (translation swap, interpolated data).
      const titleEl = fixture.nativeElement.querySelector('[cngxDialogTitle]') as HTMLElement;
      titleEl.textContent = 'Changed Title';

      openFully(fixture, dialogEl);
      expect(liveRegion.textContent).toBe('Changed Title');
    });
  });

  describe('CSS classes', () => {
    it('applies opening class immediately, open class after rAF', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();

      expect(dialogEl.classList.contains('cngx-dialog--open')).toBe(false);

      dialog.open();
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.classList.contains('cngx-dialog--opening')).toBe(true);

      // After rAF, transitions to open
      vi.advanceTimersByTime(16);
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(dialogEl.classList.contains('cngx-dialog--open')).toBe(true);
      expect(dialogEl.classList.contains('cngx-dialog--opening')).toBe(false);
    });
  });

  describe('modal mode latched at open', () => {
    it('keeps Escape dismissal alive after [modal] flips off while open', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      const host = fixture.componentInstance;
      const dialog = host.dialog();
      dialog.open();

      host.modal.set(false);
      fixture.detectChanges();
      TestBed.flushEffects();

      // The backdrop is still rendered from the modal open - Escape must
      // keep working against the latched mode, not the live input.
      dialogEl.dispatchEvent(new Event('cancel', { cancelable: true }));
      fixture.detectChanges();
      expect(dialog.result()).toBe('dismissed');
    });

    it('keeps aria-modal reflecting the latched mode while open', () => {
      const { fixture, dialogEl } = setup(ModalToggleHost);
      const host = fixture.componentInstance;
      host.dialog().open();
      fixture.detectChanges();
      expect(dialogEl.getAttribute('aria-modal')).toBe('true');

      host.modal.set(false);
      fixture.detectChanges();
      expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    });

    it('releases the scroll lock on close even when [modal] was toggled off while open', () => {
      const { fixture } = setup(ModalToggleHost);
      const host = fixture.componentInstance;
      const dialog = host.dialog();

      dialog.open();
      expect(document.documentElement.style.overflow).toBe('hidden');

      host.modal.set(false);
      fixture.detectChanges();
      TestBed.flushEffects();

      dialog.close(true as unknown as never);
      expect(document.documentElement.style.overflow).not.toBe('hidden');
    });

    it('does not release a lock it never acquired when [modal] flips on while open', () => {
      const { fixture } = setup(ModalToggleHost);
      const host = fixture.componentInstance;
      host.modal.set(false);
      fixture.detectChanges();
      TestBed.flushEffects();

      // Another holder owns the only lock; the dialog opened non-modal and
      // must not decrement that holder's count at close.
      const releaseExternal = createScrollLock(document.documentElement);
      try {
        const dialog = host.dialog();
        dialog.open();

        host.modal.set(true);
        fixture.detectChanges();
        TestBed.flushEffects();

        dialog.close(true as unknown as never);
        expect(document.documentElement.style.overflow).toBe('hidden');
      } finally {
        releaseExternal();
      }
      expect(document.documentElement.style.overflow).not.toBe('hidden');
    });
  });

  describe('cleanup on destroy', () => {
    it('finalizes on destroy if open', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      dialog.open();

      fixture.destroy();
      expect(dialogEl.close).toHaveBeenCalled();
    });

    it('cancels a pending close transition on destroy (listener and timer gone)', () => {
      const { fixture, dialogEl } = setup(FullDialogHost);
      const dialog = fixture.componentInstance.dialog();
      // Report a real transition so close() enters the closing state.
      vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
        transitionDuration: '0.2s',
        transitionProperty: 'opacity',
        transitionDelay: '0s',
      } as unknown as CSSStyleDeclaration);

      dialog.open();
      vi.advanceTimersByTime(16);
      dialog.close(1 as unknown as never);
      expect(dialog.lifecycle()).toBe('closing');

      const removeSpy = vi.spyOn(dialogEl, 'removeEventListener');
      const timersBefore = vi.getTimerCount();
      fixture.destroy();

      // Destroy finalized immediately and disarmed the pending wait: the
      // transitionend listener is off and the fallback timer is cleared.
      expect(dialog.lifecycle()).toBe('closed');
      expect(removeSpy).toHaveBeenCalledWith('transitionend', expect.any(Function));
      expect(vi.getTimerCount()).toBe(timersBefore - 1);

      // A late fallback fire must not re-run finalize after destroy.
      const closeCalls = vi.mocked(dialogEl.close).mock.calls.length;
      vi.advanceTimersByTime(1000);
      expect(vi.mocked(dialogEl.close).mock.calls.length).toBe(closeCalls);
    });
  });
});

describe('CngxDialog submitAction', () => {
  beforeEach(() => vi.useFakeTimers());

  @Component({
    template: `
      <dialog cngxDialog [submitAction]="action()" #dlg="cngxDialog">
        <h2 cngxDialogTitle>Submit</h2>
        <button id="save" (click)="dlg.close(42)">Save</button>
        <button id="cancel" cngxDialogClose>Cancel</button>
      </dialog>
    `,
    imports: [CngxDialog, CngxDialogTitle, CngxDialogClose],
  })
  class SubmitDialogHost {
    readonly dialog = viewChild.required(CngxDialog);
    readonly action = signal<((v: unknown) => Promise<unknown>) | undefined>(undefined);
  }

  it('submitState is idle initially', () => {
    const { fixture } = setup(SubmitDialogHost);
    const dialog = fixture.componentInstance.dialog();
    expect(dialog.submitState.status()).toBe('idle');
  });

  it('executes submitAction on close and auto-closes on success', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    const submitFn = vi.fn().mockResolvedValue('ok');
    fixture.componentInstance.action.set(submitFn);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);
    expect(dialogEl.getAttribute('aria-busy')).toBeNull();

    dialog.close(42 as never);
    fixture.detectChanges();
    TestBed.flushEffects();

    // Should be pending
    expect(dialog.submitState.status()).toBe('pending');
    expect(dialog.isPending()).toBe(true);
    fixture.detectChanges();
    expect(dialogEl.getAttribute('aria-busy')).toBe('true');

    // Resolve the promise
    await vi.runAllTimersAsync();
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(submitFn).toHaveBeenCalledWith(42);
    expect(dialog.submitState.status()).toBe('success');
    expect(dialog.lifecycle()).toBe('closed');
    expect(dialog.result()).toBe(42);
  });

  it('stays open on submit error', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    const submitFn = vi.fn().mockRejectedValue(new Error('fail'));
    fixture.componentInstance.action.set(submitFn);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);

    dialog.close(42 as never);
    await vi.runAllTimersAsync();
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(dialog.submitState.status()).toBe('error');
    expect(dialog.submitState.error()).toBeInstanceOf(Error);
    expect(dialog.lifecycle()).toBe('open');
    expect(dialogEl.classList.contains('cngx-dialog--error')).toBe(true);
  });

  it('blocks close/dismiss while submit is pending', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    let resolveFn!: () => void;
    const submitFn = vi.fn().mockReturnValue(new Promise<void>((r) => (resolveFn = r)));
    fixture.componentInstance.action.set(submitFn);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);

    dialog.close(42 as never);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dialog.isPending()).toBe(true);

    // Try to dismiss while pending - should be blocked
    dialog.dismiss();
    expect(dialog.lifecycle()).not.toBe('closed');

    // Try to close again while pending - should be blocked
    dialog.close(99 as never);
    expect(submitFn).toHaveBeenCalledTimes(1);

    // Resolve
    resolveFn();
    await vi.runAllTimersAsync();
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(dialog.lifecycle()).toBe('closed');
    expect(dialog.result()).toBe(42);
  });

  it('resets submit state on re-open', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    const submitFn = vi.fn().mockRejectedValue(new Error('fail'));
    fixture.componentInstance.action.set(submitFn);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);

    dialog.close(42 as never);
    await vi.runAllTimersAsync();
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dialog.submitState.status()).toBe('error');

    // Dismiss to close after error
    dialog.dismiss();
    fixture.detectChanges();

    // Re-open - submit state should reset
    dialog.open();
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(dialog.submitState.status()).toBe('idle');
    expect(dialog.submitState.error()).toBeUndefined();
  });

  it('works with Observable-returning action', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    const submitFn = vi.fn().mockReturnValue(of('done') as Observable<unknown>);
    fixture.componentInstance.action.set(submitFn as unknown as (v: unknown) => Promise<unknown>);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);

    dialog.close(42 as never);
    await vi.runAllTimersAsync();
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(dialog.submitState.status()).toBe('success');
    expect(dialog.lifecycle()).toBe('closed');
  });

  it('re-announces a repeated identical submit error', async () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    const submitFn = vi.fn().mockRejectedValue('Save failed');
    fixture.componentInstance.action.set(submitFn);
    fixture.detectChanges();

    const dialog = openFully(fixture, dialogEl);
    const liveRegion = dialogEl.querySelector('[aria-live="polite"]') as HTMLElement;

    dialog.close(42 as never);
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(liveRegion.textContent).toBe('Save failed');

    // The clear-after-a-frame makes the next identical message a fresh
    // mutation instead of a silent same-string re-assignment.
    vi.advanceTimersByTime(16);
    expect(liveRegion.textContent).toBe('');

    dialog.close(42 as never);
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(liveRegion.textContent).toBe('Save failed');
  });

  it('closes immediately when no submitAction is set', () => {
    const { fixture, dialogEl } = setup(SubmitDialogHost);
    // action is undefined by default
    const dialog = openFully(fixture, dialogEl);

    dialog.close(42 as never);
    expect(dialog.lifecycle()).toBe('closed');
    expect(dialog.result()).toBe(42);
  });
});

describe('CngxDialogClose', () => {
  it('closes with value when value is provided', () => {
    const { fixture } = setup(FullDialogHost);
    const dialog = fixture.componentInstance.dialog();
    dialog.open();

    const confirmBtn = fixture.nativeElement.querySelector('#confirm') as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();

    expect(dialog.result()).toBe(true);
    expect(dialog.lifecycle()).toBe('closed');
  });

  it('dismisses when no value is provided', () => {
    const { fixture } = setup(FullDialogHost);
    const dialog = fixture.componentInstance.dialog();
    dialog.open();

    const dismissBtn = fixture.nativeElement.querySelector('#dismiss') as HTMLButtonElement;
    dismissBtn.click();
    fixture.detectChanges();

    expect(dialog.result()).toBe('dismissed');
  });

  it('sets type="button" on button hosts', () => {
    const { fixture } = setup(FullDialogHost);
    const btn = fixture.nativeElement.querySelector('#confirm') as HTMLButtonElement;
    expect(btn.getAttribute('type')).toBe('button');
  });
});

describe('CngxDialogTitle', () => {
  it('sets id on the title element', () => {
    const { fixture } = setup(FullDialogHost);
    const titleEl = fixture.nativeElement.querySelector('[cngxDialogTitle]') as HTMLElement;
    expect(titleEl.id).toMatch(/-title$/);
  });

  it('derives its id from the parent dialog id', () => {
    const { fixture } = setup(FullDialogHost);
    const dialog = fixture.componentInstance.dialog();
    const titleEl = fixture.nativeElement.querySelector('[cngxDialogTitle]') as HTMLElement;
    expect(titleEl.id).toBe(`${dialog.id()}-title`);
  });
});

describe('CngxDialogDescription', () => {
  it('sets id on the description element', () => {
    const { fixture } = setup(FullDialogHost);
    const descEl = fixture.nativeElement.querySelector('[cngxDialogDescription]') as HTMLElement;
    expect(descEl.id).toMatch(/-desc$/);
  });
});

describe('CngxDialogStack', () => {
  it('tracks pushed dialog IDs', () => {
    const stack = new CngxDialogStack();
    stack.push('a');
    stack.push('b');
    expect(stack.topmost()).toBe('b');
    expect(stack.stack()).toEqual(['a', 'b']);
  });

  it('pops dialog IDs', () => {
    const stack = new CngxDialogStack();
    stack.push('a');
    stack.push('b');
    stack.pop('b');
    expect(stack.topmost()).toBe('a');
  });

  it('returns null when empty', () => {
    const stack = new CngxDialogStack();
    expect(stack.topmost()).toBeNull();
  });

  it('removes specific ID from anywhere in stack', () => {
    const stack = new CngxDialogStack();
    stack.push('a');
    stack.push('b');
    stack.push('c');
    stack.pop('b');
    expect(stack.stack()).toEqual(['a', 'c']);
    expect(stack.topmost()).toBe('c');
  });

  it('integrates with CngxDialog when provided', () => {
    TestBed.configureTestingModule({
      providers: [provideDialogStack()],
    });

    const stack = TestBed.inject(CngxDialogStack);
    const fixture = TestBed.createComponent(FullDialogHost);
    fixture.detectChanges();
    TestBed.flushEffects();

    const dialogEl = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogElement(dialogEl);

    const dialog = fixture.componentInstance.dialog();
    dialog.open();

    expect(stack.stack().length).toBe(1);
    expect(stack.topmost()).toBe(dialog.id());

    dialog.close(true as unknown as never);
    expect(stack.stack().length).toBe(0);
  });
});

// ── Hotkey scope ────────────────────────────────────────────────────────

function pressOn(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

@Component({
  selector: 'cngx-test-dialog-hotkey-body',
  template: `<button type="button" id="inside">inside</button>`,
})
class DialogHotkeyBody {
  readonly fired = signal(0);
  readonly ref = injectHotkey({
    id: 'test.dialog.submit',
    combo: 'ctrl+enter',
    description: 'Submit',
    run: () => this.fired.update((n) => n + 1),
  });
}

@Component({
  template: `
    <button type="button" id="outside">outside</button>
    <dialog cngxDialog [modal]="modal()" #dlg="cngxDialog">
      <cngx-test-dialog-hotkey-body />
    </dialog>
  `,
  imports: [CngxDialog, DialogHotkeyBody],
})
class HotkeyDialogHost {
  readonly modal = signal(true);
  readonly dialog = viewChild.required(CngxDialog);
  readonly body = viewChild.required(DialogHotkeyBody);
  readonly appFired = signal(0);
  readonly appRef = injectHotkey({
    id: 'test.app.save',
    combo: 'ctrl+s',
    run: () => this.appFired.update((n) => n + 1),
  });
  readonly registry = inject(CNGX_HOTKEY_REGISTRY);
}

describe('CngxDialog hotkey scope', () => {
  beforeEach(() => vi.useFakeTimers());

  function setupHotkeys(modal = true) {
    const fixture = TestBed.createComponent(HotkeyDialogHost);
    fixture.componentInstance.modal.set(modal);
    fixture.detectChanges();
    TestBed.flushEffects();
    const dialogEl = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogElement(dialogEl);
    const host = fixture.componentInstance;
    const inside = fixture.nativeElement.querySelector('#inside') as HTMLElement;
    const outside = fixture.nativeElement.querySelector('#outside') as HTMLElement;
    return { fixture, dialogEl, host, inside, outside };
  }

  it('blocks app bindings while focus is inside an open modal dialog', () => {
    const { fixture, dialogEl, host, inside, outside } = setupHotkeys();
    openFully(fixture, dialogEl);

    pressOn(inside, 's', { ctrlKey: true });
    expect(host.appFired()).toBe(0);

    pressOn(outside, 's', { ctrlKey: true });
    expect(host.appFired()).toBe(1);
  });

  it('fires a global binding inside the dialog while open and mutes it after close', () => {
    const { fixture, dialogEl, host, inside, outside } = setupHotkeys();
    const body = host.body();
    expect(body.ref.muted()).toBe(true);

    pressOn(outside, 'Enter', { ctrlKey: true });
    expect(body.fired()).toBe(0);

    const dialog = openFully(fixture, dialogEl);
    expect(body.ref.muted()).toBe(false);
    pressOn(inside, 'Enter', { ctrlKey: true });
    expect(body.fired()).toBe(1);
    expect(
      host.registry.liveGroupsFor(inside).flatMap((g) => g.bindings.map((b) => b.id)),
    ).toEqual(['test.dialog.submit']);

    dialog.close(undefined as never);
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(body.ref.muted()).toBe(true);
    pressOn(inside, 'Enter', { ctrlKey: true });
    pressOn(outside, 'Enter', { ctrlKey: true });
    expect(body.fired()).toBe(1);
    expect(host.registry.liveGroupsFor(inside)).toEqual([]);
  });

  it('a non-modal open dialog blocks nothing', () => {
    const { fixture, dialogEl, host, inside } = setupHotkeys(false);
    openFully(fixture, dialogEl);

    pressOn(inside, 's', { ctrlKey: true });
    expect(host.appFired()).toBe(1);
  });
});
