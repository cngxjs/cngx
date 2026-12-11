import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CNGX_HOVER_INTENT_DEFAULTS,
  CNGX_HOVER_INTENT_DRIVER,
  CNGX_HOVER_INTENT_ENTER_OWNER,
  CngxHoverIntent,
  type CngxHoverIntentDriver,
} from './hover-intent.directive';

@Component({
  template: `
    <div
      cngxHoverIntent
      [enterDelay]="enterDelay()"
      [leaveDelay]="leaveDelay()"
      (intentChange)="handleChange($event)"
      #hi="cngxHoverIntent"
    >
      Hover me
    </div>
  `,
  imports: [CngxHoverIntent],
})
class TestHost {
  readonly enterDelay = signal(120);
  readonly leaveDelay = signal(0);
  readonly edges: boolean[] = [];

  handleChange(active: boolean): void {
    this.edges.push(active);
  }
}

describe('CngxHoverIntent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [TestHost] });
  });

  function setup() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxHoverIntent));
    const dir = el.injector.get(CngxHoverIntent);
    const host = el.nativeElement as HTMLElement;
    return { fixture, dir, host };
  }

  it('starts with active=false', () => {
    const { dir } = setup();
    expect(dir.active()).toBe(false);
  });

  it('stays false until enterDelay elapses after pointerenter', () => {
    const { host, dir } = setup();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(119);
    expect(dir.active()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(true);
  });

  it('cancels when pointerleave arrives before enterDelay (never fires true)', () => {
    const { host, dir, fixture } = setup();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(80);
    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(500);
    expect(dir.active()).toBe(false);
    expect(fixture.componentInstance.edges).toEqual([]);
  });

  it('gates the false transition behind leaveDelay', () => {
    const { host, dir, fixture } = setup();
    fixture.componentInstance.leaveDelay.set(200);
    fixture.detectChanges();

    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    expect(dir.active()).toBe(true);

    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(199);
    expect(dir.active()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(false);
  });

  it('emits intentChange on each debounced edge', () => {
    const { host, fixture } = setup();
    fixture.componentInstance.leaveDelay.set(50);
    fixture.detectChanges();

    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(50);

    expect(fixture.componentInstance.edges).toEqual([true, false]);
  });

  it('does not re-emit when re-entering an already-active host', () => {
    const { host, fixture } = setup();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    expect(fixture.componentInstance.edges).toEqual([true]);

    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    expect(fixture.componentInstance.edges).toEqual([true]);
  });

  it('notifyEnter cancels a pending host leave: a satellite element keeps the intent active', () => {
    const { host, dir, fixture } = setup();
    fixture.componentInstance.leaveDelay.set(150);
    fixture.detectChanges();

    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    expect(dir.active()).toBe(true);

    // Pointer crosses from the host to a satellite element (e.g. a popover
    // panel) whose listeners forward into notifyEnter/notifyLeave.
    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(100);
    dir.notifyEnter();
    vi.advanceTimersByTime(500);
    expect(dir.active()).toBe(true);
    expect(fixture.componentInstance.edges).toEqual([true]);

    dir.notifyLeave();
    vi.advanceTimersByTime(150);
    expect(dir.active()).toBe(false);
    expect(fixture.componentInstance.edges).toEqual([true, false]);
  });

  it('clears a pending timer on destroy (no late set after teardown)', () => {
    const { host, fixture } = setup();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(80);
    fixture.destroy();

    vi.advanceTimersByTime(500);
    expect(fixture.componentInstance.edges).toEqual([]);
  });
});

@Component({
  template: `<div cngxHoverIntent #hi="cngxHoverIntent">Hover</div>`,
  imports: [CngxHoverIntent],
})
class UnboundHost {}

@Component({
  template: `<div cngxHoverIntent [enterDelay]="300" #hi="cngxHoverIntent">Hover</div>`,
  imports: [CngxHoverIntent],
})
class BoundEnterHost {}

describe('CngxHoverIntent DI defaults', () => {
  beforeEach(() => vi.useFakeTimers());

  function setup(host: typeof UnboundHost | typeof BoundEnterHost, defaults?: CngxHoverIntentDefaultsInput) {
    TestBed.configureTestingModule({
      imports: [host],
      providers: defaults
        ? [{ provide: CNGX_HOVER_INTENT_DEFAULTS, useValue: defaults }]
        : [],
    });
    const fixture = TestBed.createComponent(host);
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxHoverIntent));
    return { fixture, dir: el.injector.get(CngxHoverIntent), host: el.nativeElement as HTMLElement };
  }

  type CngxHoverIntentDefaultsInput = { enterDelay?: number; leaveDelay?: number };

  it('sources un-bound enterDelay/leaveDelay from CNGX_HOVER_INTENT_DEFAULTS', () => {
    const { dir } = setup(UnboundHost, { enterDelay: 250, leaveDelay: 150 });
    expect(dir.enterDelay()).toBe(250);
    expect(dir.leaveDelay()).toBe(150);
  });

  it('settles active on the injected enterDelay when un-bound', () => {
    const { dir, host } = setup(UnboundHost, { enterDelay: 250 });
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(249);
    expect(dir.active()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(true);
  });

  it('a bound [enterDelay] still wins over the injected default', () => {
    const { dir } = setup(BoundEnterHost, { enterDelay: 250 });
    expect(dir.enterDelay()).toBe(300);
  });

  it('a partial default keeps the literal for the unset key', () => {
    const { dir } = setup(UnboundHost, { enterDelay: 200 });
    expect(dir.enterDelay()).toBe(200);
    expect(dir.leaveDelay()).toBe(0);
  });

  it('falls back to the 120/0 literals when the token is absent', () => {
    const { dir } = setup(UnboundHost);
    expect(dir.enterDelay()).toBe(120);
    expect(dir.leaveDelay()).toBe(0);
  });
});

@Directive({
  selector: '[drivenHover]',
  hostDirectives: [CngxHoverIntent],
  providers: [{ provide: CNGX_HOVER_INTENT_DRIVER, useExisting: DrivenHover }],
})
class DrivenHover implements CngxHoverIntentDriver {
  readonly enter = signal<number | undefined>(400);
  readonly leave = signal<number | undefined>(undefined);
  readonly hoverEnterDelay = this.enter.asReadonly();
  readonly hoverLeaveDelay = this.leave.asReadonly();
}

@Component({
  template: `<div drivenHover>Hover me</div>`,
  imports: [DrivenHover],
})
class DrivenHost {}

describe('CngxHoverIntent driver', () => {
  beforeEach(() => vi.useFakeTimers());

  function setupDriven() {
    TestBed.configureTestingModule({
      providers: [{ provide: CNGX_HOVER_INTENT_DEFAULTS, useValue: { leaveDelay: 50 } }],
    });
    const fixture = TestBed.createComponent(DrivenHost);
    fixture.detectChanges();
    const el = fixture.debugElement.children[0];
    return {
      dir: el.injector.get(CngxHoverIntent),
      driver: el.injector.get(DrivenHover),
      host: el.nativeElement as HTMLElement,
    };
  }

  it('settles on the driven enter delay over the atom input', () => {
    const { dir, host } = setupDriven();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(399);
    expect(dir.active()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(true);
  });

  it('falls back to the atom input and its defaults for an undefined driven delay', () => {
    const { dir, host } = setupDriven();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(400);
    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(49);
    expect(dir.active()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(false);
  });

  it('reads a changed driven delay on the next pointer edge', () => {
    const { dir, driver, host } = setupDriven();
    driver.enter.set(undefined);
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(120);
    expect(dir.active()).toBe(true);
  });
});

@Directive({
  selector: '[ownedEnterHover]',
  hostDirectives: [CngxHoverIntent],
  providers: [{ provide: CNGX_HOVER_INTENT_ENTER_OWNER, useValue: true }],
})
class OwnedEnterHover {}

@Component({
  template: `<div ownedEnterHover>Hover me</div>`,
  imports: [OwnedEnterHover],
})
class OwnedEnterHost {}

describe('CngxHoverIntent enter owner', () => {
  beforeEach(() => vi.useFakeTimers());

  function setupOwned() {
    const fixture = TestBed.createComponent(OwnedEnterHost);
    fixture.detectChanges();
    const el = fixture.debugElement.children[0];
    return { dir: el.injector.get(CngxHoverIntent), host: el.nativeElement as HTMLElement };
  }

  it('a host pointerenter schedules nothing when the composer owns the enter', () => {
    const { dir, host } = setupOwned();
    host.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(500);
    expect(dir.active()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('notifyEnter still starts the dwell and the host pointerleave still settles out', () => {
    const { dir, host } = setupOwned();
    dir.notifyEnter();
    vi.advanceTimersByTime(119);
    expect(dir.active()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(dir.active()).toBe(true);

    host.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(0);
    expect(dir.active()).toBe(false);
  });
});
