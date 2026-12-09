import { Component, Directive, effect, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CNGX_FOCUS_RESTORE_DRIVER, CngxFocusRestore } from './focus-restore.directive';

@Component({
  template: `
    <button class="trigger">Trigger</button>
    @if (showPanel()) {
      <div cngxFocusRestore>Panel content</div>
    }
  `,
  imports: [CngxFocusRestore],
})
class TestHost {
  readonly showPanel = signal(false);
}

@Component({
  template: `
    <button class="trigger">Trigger</button>
    <button class="fallback" #fb>Fallback</button>
    @if (showPanel()) {
      <div cngxFocusRestore [fallback]="fb">Panel content</div>
    }
  `,
  imports: [CngxFocusRestore],
})
class FallbackHost {
  readonly showPanel = signal(false);
}

@Component({
  template: `
    <button class="trigger">Trigger</button>
    <button class="elsewhere">Elsewhere</button>
    @if (mounted()) {
      <div cngxFocusRestore [cngxFocusRestoreWhile]="open()">
        <button class="inside">Inside</button>
      </div>
    }
  `,
  imports: [CngxFocusRestore],
})
class WhileHost {
  readonly open = signal(false);
  readonly mounted = signal(true);
}

// Holds `inert` on its target from an effect, like CngxBackdrop. Declared
// after the restore host, so its release runs after the falling edge.
@Directive({ selector: '[testInertOwner]' })
class TestInertOwner {
  readonly active = input(false, { alias: 'testInertOwner' });
  readonly target = input.required<HTMLElement>({ alias: 'inertTarget' });

  constructor() {
    effect((onCleanup) => {
      if (!this.active()) {
        return;
      }
      const target = this.target();
      target.setAttribute('inert', '');
      onCleanup(() => target.removeAttribute('inert'));
    });
  }
}

@Component({
  template: `
    <div #wrap><button class="trigger">Trigger</button></div>
    <div cngxFocusRestore [cngxFocusRestoreWhile]="open()">
      <button class="inside">Inside</button>
    </div>
    <span [testInertOwner]="open()" [inertTarget]="wrap"></span>
  `,
  imports: [CngxFocusRestore, TestInertOwner],
})
class InertOwnerHost {
  readonly open = signal(false);
}

@Component({
  template: `
    <button class="trigger">Trigger</button>
    <button class="elsewhere">Elsewhere</button>
    <div class="ancestor" tabindex="0">
      <div class="plain">
        @if (showPanel()) {
          <div cngxFocusRestore [restoreOnDestroy]="restoreOnDestroy()">
            <button class="inside">Inside</button>
          </div>
        }
      </div>
    </div>
  `,
  imports: [CngxFocusRestore],
})
class DestroyHost {
  readonly showPanel = signal(false);
  readonly restoreOnDestroy = signal(true);
}

const driverActive = signal(false);

@Directive({
  selector: '[testRestoreDriver]',
  hostDirectives: [{ directive: CngxFocusRestore, inputs: ['cngxFocusRestoreWhile'] }],
  providers: [{ provide: CNGX_FOCUS_RESTORE_DRIVER, useExisting: TestRestoreDriver }],
})
class TestRestoreDriver {
  readonly focusRestoreActive = driverActive.asReadonly();
}

@Component({
  template: `
    <button class="trigger">Trigger</button>
    <button class="elsewhere">Elsewhere</button>
    <div testRestoreDriver [cngxFocusRestoreWhile]="inputOpen()">
      <button class="inside">Inside</button>
    </div>
  `,
  imports: [TestRestoreDriver],
})
class DriverHost {
  readonly inputOpen = signal(false);
}

function focusDocumentRoot(): HTMLElement {
  const root = document.documentElement;
  root.setAttribute('tabindex', '-1');
  root.focus();
  return root;
}

describe('CngxFocusRestore', () => {
  afterEach(() => {
    document.documentElement.blur();
    document.documentElement.removeAttribute('tabindex');
  });

  describe('basic restore', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [TestHost] }));

    it('restores focus to the previously focused element on destroy', () => {
      const fixture = TestBed.createComponent(TestHost);
      fixture.detectChanges();

      const trigger = fixture.debugElement.query(By.css('.trigger')).nativeElement as HTMLElement;
      trigger.focus();
      expect(document.activeElement).toBe(trigger);

      fixture.componentInstance.showPanel.set(true);
      fixture.detectChanges();

      const dir = fixture.debugElement.query(By.directive(CngxFocusRestore));
      expect(dir).toBeTruthy();

      fixture.componentInstance.showPanel.set(false);
      fixture.detectChanges();

      expect(document.activeElement).toBe(trigger);
    });
  });

  describe('manual capture and restore', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [WhileHost] }));

    it('restores to the element of the latest capture()', () => {
      const fixture = TestBed.createComponent(WhileHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const q = (sel: string) =>
        fixture.debugElement.query(By.css(sel)).nativeElement as HTMLElement;
      const dir = fixture.debugElement
        .query(By.directive(CngxFocusRestore))
        .injector.get(CngxFocusRestore);

      q('.elsewhere').focus();
      dir.capture();
      q('.inside').focus();
      dir.restore();

      expect(document.activeElement).toBe(q('.elsewhere'));
      (fixture.nativeElement as HTMLElement).remove();
    });
  });

  describe('destroy-driven restore', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [DestroyHost] }));

    function setup() {
      const fixture = TestBed.createComponent(DestroyHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const q = (sel: string) =>
        fixture.debugElement.query(By.css(sel)).nativeElement as HTMLElement;
      const panel = (show: boolean) => {
        fixture.componentInstance.showPanel.set(show);
        fixture.detectChanges();
      };
      const cleanup = () => (fixture.nativeElement as HTMLElement).remove();
      return { fixture, q, panel, cleanup };
    }

    it('keeps focus the user moved outside the host before the destroy', () => {
      const { q, panel, cleanup } = setup();
      q('.trigger').focus();
      panel(true);
      q('.elsewhere').focus();

      panel(false);

      expect(document.activeElement).toBe(q('.elsewhere'));
      cleanup();
    });

    it('restores when focus was inside the host at destroy', () => {
      const { q, panel, cleanup } = setup();
      q('.trigger').focus();
      panel(true);
      q('.inside').focus();

      panel(false);

      expect(document.activeElement).toBe(q('.trigger'));
      cleanup();
    });

    it('does not restore when restoreOnDestroy is false', () => {
      const { fixture, q, panel, cleanup } = setup();
      fixture.componentInstance.restoreOnDestroy.set(false);
      q('.trigger').focus();
      panel(true);
      q('.inside').focus();

      panel(false);

      expect(document.activeElement).not.toBe(q('.trigger'));
      cleanup();
    });

    it('falls back to the nearest focusable ancestor when the stored element is gone', () => {
      const { q, panel, cleanup } = setup();
      const opener = document.createElement('button');
      document.body.appendChild(opener);
      opener.focus();
      panel(true);
      opener.remove();
      q('.inside').focus();

      panel(false);

      expect(document.activeElement).toBe(q('.ancestor'));
      cleanup();
    });

    it('never targets body when nothing resolves', () => {
      const { q, panel, cleanup } = setup();
      q('.ancestor').removeAttribute('tabindex');
      (document.activeElement as HTMLElement | null)?.blur();
      panel(true);
      const focusSpy = vi.spyOn(document.body, 'focus');
      q('.inside').focus();

      panel(false);

      expect(focusSpy).not.toHaveBeenCalled();
      focusSpy.mockRestore();
      cleanup();
    });
  });

  describe('fallback', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [FallbackHost] }));

    it('focuses fallback when stored element is removed', () => {
      const fixture = TestBed.createComponent(FallbackHost);
      fixture.detectChanges();

      // No specific element focused - activeElement is body or fixture root
      fixture.componentInstance.showPanel.set(true);
      fixture.detectChanges();

      fixture.componentInstance.showPanel.set(false);
      fixture.detectChanges();

      const fallback = fixture.debugElement.query(By.css('.fallback')).nativeElement as HTMLElement;
      expect(document.activeElement).toBe(fallback);
    });

    it('skips a stored <html> and restores to the fallback when focus is still on <html>', () => {
      const fixture = TestBed.createComponent(FallbackHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const root = focusDocumentRoot();
      expect(document.activeElement).toBe(root);

      fixture.componentInstance.showPanel.set(true);
      fixture.detectChanges();
      fixture.componentInstance.showPanel.set(false);
      fixture.detectChanges();

      const fallback = fixture.debugElement.query(By.css('.fallback')).nativeElement as HTMLElement;
      expect(document.activeElement).toBe(fallback);
    });
  });

  describe('cngxFocusRestoreWhile', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [WhileHost] }));

    function setup() {
      const fixture = TestBed.createComponent(WhileHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const q = (sel: string) =>
        fixture.debugElement.query(By.css(sel)).nativeElement as HTMLElement;
      return {
        fixture,
        q,
        set: (open: boolean) => {
          fixture.componentInstance.open.set(open);
          fixture.detectChanges();
        },
      };
    }

    it('restores to the element focused at the rising edge when focus is inside', () => {
      const { q, set } = setup();
      q('.trigger').focus();
      set(true);
      q('.inside').focus();

      set(false);

      expect(document.activeElement).toBe(q('.trigger'));
    });

    it('restores when focus dropped to body', () => {
      const { q, set } = setup();
      q('.trigger').focus();
      set(true);
      q('.inside').focus();
      q('.inside').blur();
      expect(document.activeElement).toBe(document.body);

      set(false);

      expect(document.activeElement).toBe(q('.trigger'));
    });

    it('restores when focus moved to <html>', () => {
      const { q, set } = setup();
      q('.trigger').focus();
      set(true);
      q('.inside').focus();
      const root = focusDocumentRoot();
      expect(document.activeElement).toBe(root);

      set(false);

      expect(document.activeElement).toBe(q('.trigger'));
    });

    it('keeps focus the user moved elsewhere', () => {
      const { q, set } = setup();
      q('.trigger').focus();
      set(true);
      q('.elsewhere').focus();

      set(false);

      expect(document.activeElement).toBe(q('.elsewhere'));
    });

    it('does not capture an element inside the host on the rising edge', () => {
      const { q, set } = setup();
      q('.trigger').focus();
      set(true);
      set(false);
      q('.inside').focus();
      set(true);
      set(false);

      expect(document.activeElement).toBe(q('.trigger'));
    });

    it('does not restore when destroyed while closed', () => {
      const { fixture, q, set } = setup();
      q('.trigger').focus();
      set(true);
      set(false);
      q('.elsewhere').focus();

      fixture.componentInstance.mounted.set(false);
      fixture.detectChanges();

      expect(document.activeElement).toBe(q('.elsewhere'));
    });

    it('restores when destroyed while open', () => {
      const { fixture, q, set } = setup();
      q('.trigger').focus();
      set(true);
      q('.inside').focus();

      fixture.componentInstance.mounted.set(false);
      fixture.detectChanges();

      expect(document.activeElement).toBe(q('.trigger'));
    });
  });

  describe('target inert at the falling edge', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [InertOwnerHost] }));

    it('restores once the owner released inert on the target', () => {
      const fixture = TestBed.createComponent(InertOwnerHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const q = (sel: string) =>
        fixture.debugElement.query(By.css(sel)).nativeElement as HTMLElement;
      const trigger = q('.trigger');
      trigger.focus();
      fixture.componentInstance.open.set(true);
      fixture.detectChanges();
      expect(trigger.closest('[inert]')).not.toBeNull();
      q('.inside').focus();
      const inertAtFocus: boolean[] = [];
      const nativeFocus = HTMLElement.prototype.focus;
      vi.spyOn(trigger, 'focus').mockImplementation((options?: FocusOptions) => {
        inertAtFocus.push(trigger.closest('[inert]') !== null);
        nativeFocus.call(trigger, options);
      });

      fixture.componentInstance.open.set(false);
      fixture.detectChanges();
      TestBed.tick();

      expect(inertAtFocus).toEqual([false]);
      expect(document.activeElement).toBe(trigger);
      (fixture.nativeElement as HTMLElement).remove();
    });
  });

  describe('driver', () => {
    beforeEach(() => {
      driverActive.set(false);
      TestBed.configureTestingModule({ imports: [DriverHost] });
    });

    it('follows the driver edges', () => {
      const fixture = TestBed.createComponent(DriverHost);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      const trigger = fixture.debugElement.query(By.css('.trigger')).nativeElement as HTMLElement;
      const inside = fixture.debugElement.query(By.css('.inside')).nativeElement as HTMLElement;

      trigger.focus();
      driverActive.set(true);
      fixture.detectChanges();
      inside.focus();
      driverActive.set(false);
      fixture.detectChanges();

      expect(document.activeElement).toBe(trigger);
    });

    it('wins over the cngxFocusRestoreWhile input', () => {
      const fixture = TestBed.createComponent(DriverHost);
      fixture.detectChanges();
      const q = (sel: string) =>
        fixture.debugElement.query(By.css(sel)).nativeElement as HTMLElement;

      q('.trigger').focus();
      fixture.componentInstance.inputOpen.set(true);
      fixture.detectChanges();
      q('.inside').focus();
      fixture.componentInstance.inputOpen.set(false);
      fixture.detectChanges();

      expect(document.activeElement).toBe(q('.inside'));
    });
  });
});
