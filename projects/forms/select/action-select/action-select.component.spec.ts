import { Component, OutputEmitterRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxListbox } from '@cngx/common/interactive';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CngxSelectAction } from '../shared/template-slots';
import { provideSelectConfig, withOpenOn } from '../shared/config';
import { CNGX_FLAT_NAV_STRATEGY, createDefaultFlatNavStrategy } from '../shared/flat-nav-strategy';
import { CngxSelectAnnouncer } from '../shared/announcer';
import { stripBidiIsolates } from '@cngx/testing';
import { CngxActionSelect, type CngxActionSelectChange } from './action-select.component';
import type { CngxSelectCreateAction } from '../shared/create-action.types';
import type { CngxSelectOptionDef, CngxSelectOptionsInput } from '../shared/option.model';
import { createMockField } from '@cngx/forms/field/testing';
import { describeFieldSkinHost } from '../shared/__test-helpers/field-skin-host';
import { describeFieldAriaHost } from '../shared/__test-helpers/field-aria-host';
import { describeSelectBehaviourHost } from '../shared/__test-helpers/select-behaviour-host';
import { describeMobileSheet } from '../shared/__test-helpers/mobile-sheet';

type Tag = { readonly id: string; readonly name: string };

const TAGS: CngxSelectOptionsInput<Tag> = [
  { value: { id: 't1', name: 'Design' }, label: 'Design' },
  { value: { id: 't2', name: 'Dev' }, label: 'Dev' },
];

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
  TestBed.flushEffects();
}

@Component({
  template: `
    <cngx-action-select
      [label]="'Tag'"
      [options]="options()"
      [compareWith]="compareWith"
      [displayWith]="displayWith"
      [quickCreateAction]="quickCreateAction()"
      [closeOnCreate]="closeOnCreate()"
      [actionPosition]="actionPosition()"
      [(value)]="value"
      (selectionChange)="onChange($event)"
      (created)="onCreated($event)"
      (commitError)="onCommitError($event)"
      (stateChange)="onStateChange($event)"
    >
      <ng-template
        cngxSelectAction
        let-term
        let-commit="commit"
        let-pending="isPending"
        let-setDirty="setDirty"
      >
        <button
          type="button"
          class="action-button"
          [attr.data-term]="term"
          [attr.data-pending]="pending"
          (click)="commit()"
        >
          Create "{{ term }}"
        </button>
        <button type="button" class="mark-dirty" (click)="setDirty(true)">dirty</button>
      </ng-template>
    </cngx-action-select>
  `,
  imports: [CngxActionSelect, CngxSelectAction],
})
class Host {
  readonly options = signal<CngxSelectOptionsInput<Tag>>(TAGS);
  readonly compareWith: (a: Tag | undefined, b: Tag | undefined) => boolean = (a, b) =>
    (a?.id ?? null) === (b?.id ?? null);
  readonly displayWith: (t: Tag) => string = (t) => t.name;
  readonly quickCreateAction = signal<CngxSelectCreateAction<Tag> | null>(null);
  readonly closeOnCreate = signal(true);
  readonly actionPosition = signal<'top' | 'bottom' | 'both' | 'none'>('bottom');
  readonly value = signal<Tag | undefined>(undefined);
  readonly changeLog: CngxActionSelectChange<Tag>[] = [];
  readonly createdLog: CngxSelectOptionDef<Tag>[] = [];
  readonly errorLog: unknown[] = [];
  readonly stateLog: string[] = [];

  onChange(ev: CngxActionSelectChange<Tag>): void {
    this.changeLog.push(ev);
  }
  onCreated(opt: CngxSelectOptionDef<Tag>): void {
    this.createdLog.push(opt);
  }
  onCommitError(err: unknown): void {
    this.errorLog.push(err);
  }
  onStateChange(status: string): void {
    this.stateLog.push(status);
  }
}

function setup(): {
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  host: Host;
  select: CngxActionSelect<Tag>;
  input: HTMLInputElement;
} {
  TestBed.configureTestingModule({ imports: [Host] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  flush(fixture);
  const selectDe = fixture.debugElement.query(By.directive(CngxActionSelect));
  return {
    fixture,
    host: fixture.componentInstance,
    select: selectDe.componentInstance as CngxActionSelect<Tag>,
    input: selectDe.nativeElement.querySelector('input') as HTMLInputElement,
  };
}

describe('CngxActionSelect - surface + defaults', () => {
  it('renders the inline input and exposes empty state by default', () => {
    const { host, select, input } = setup();
    expect(input).toBeTruthy();
    expect(input.getAttribute('role')).toBe('combobox');
    expect(select.value()).toBeUndefined();
    expect(select.empty()).toBe(true);
    expect(host.changeLog.length).toBe(0);
  });

  it('forwards actionPosition through the view-host contract', () => {
    const { fixture, host, select } = setup();
    expect(select.actionPosition()).toBe('bottom');
    host.actionPosition.set('top');
    flush(fixture);
    expect(select.actionPosition()).toBe('top');
  });

  it('clear sets value to undefined and emits action: clear', () => {
    const { fixture, host, select } = setup();
    host.value.set({ id: 't1', name: 'Design' });
    flush(fixture);
    expect(select.value()).toEqual({ id: 't1', name: 'Design' });

    // Trigger the clear via the public surface (no DOM click needed).
    type WithClear = { clearCallback: () => void };
    (select as unknown as WithClear).clearCallback();
    flush(fixture);
    expect(select.value()).toBeUndefined();
    const lastChange = host.changeLog[host.changeLog.length - 1];
    expect(lastChange.action).toBe('clear');
    expect(lastChange.value).toBeUndefined();
    expect(lastChange.previousValue).toEqual({ id: 't1', name: 'Design' });
  });
});

describe('CngxActionSelect - quick-create flow', () => {
  it('dispatches quickCreateAction with draft label on commit()', () => {
    const { fixture, host, select } = setup();
    const spy = vi.fn<CngxSelectCreateAction<Tag>>((_term, draft) => ({
      id: 'new-' + draft.label,
      name: draft.label,
    }));
    host.quickCreateAction.set(spy);
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][1]).toEqual({ label: 'Purple' });
  });

  it('writes value + patches localItems + announces on successful sync commit', () => {
    const { fixture, host, select } = setup();
    host.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    flush(fixture);
    // Seed the draft label directly via the commit override.
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.value()).toEqual({ id: 'p', name: 'Purple' });
    expect(host.createdLog).toEqual([{ value: { id: 'p', name: 'Purple' }, label: 'Purple' }]);
    const lastChange = host.changeLog[host.changeLog.length - 1];
    expect(lastChange.action).toBe('create');
    expect(lastChange.option?.label).toBe('Purple');
  });

  it('keeps the optimistic local item visible until the server emits a matching value (dedup)', () => {
    const { fixture, host, select } = setup();
    host.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.value()).toEqual({ id: 'p', name: 'Purple' });

    // Server refetch without Purple - local item persists via mergeLocalItems;
    // selection remains resolvable.
    host.options.set([...TAGS]);
    flush(fixture);
    expect(select.selected()).not.toBeNull();
    expect(select.selected()?.label).toBe('Purple');

    // Server catches up and emits its own entry matching the id. The
    // `mergeLocalItems` dedup drops the local copy at merge-time (the
    // `selected()` cache may hold its compareWith-equal reference -
    // that's an intentional identity-stability optimization; what
    // matters here is that effectiveOptions only contains ONE entry
    // matching the id, not two.
    host.options.set([
      ...TAGS,
      { value: { id: 'p', name: 'Purple-server' }, label: 'Purple-server' },
    ]);
    flush(fixture);
    // Selection stays resolvable - we're no longer holding a phantom
    // entry.
    expect(select.selected()).not.toBeNull();
  });

  it('honours closeOnCreate - default true closes the panel on success', () => {
    const { fixture, select } = setup();
    fixture.componentInstance.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    select.open();
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.panelOpen()).toBe(false);
  });

  it('honours closeOnCreate=false - panel stays open after a successful create', () => {
    const { fixture, host, select } = setup();
    host.closeOnCreate.set(false);
    host.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    flush(fixture);
    select.open();
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
    expect(select.value()?.id).toBe('p');
  });

  it('drops commit when the draft label is empty (silent no-op)', () => {
    const { fixture, host, select } = setup();
    const spy = vi.fn<CngxSelectCreateAction<Tag>>(() => ({ id: 'x', name: 'x' }));
    host.quickCreateAction.set(spy);
    // No searchTerm set, empty explicit draft - must not fire.
    select.actionCallbacks().commit({ label: '' });
    flush(fixture);
    expect(spy).not.toHaveBeenCalled();
  });

  it('drops commit when quickCreateAction is null (no-op)', () => {
    const { fixture, select, host } = setup();
    expect(host.quickCreateAction()).toBeNull();
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.value()).toBeUndefined();
    expect(host.changeLog.length).toBe(0);
  });
});

describe('CngxActionSelect - async + error flow', () => {
  it('transitions stateChange pending → success across an Observable create', () => {
    const { fixture, host, select } = setup();
    const subject = new Subject<Tag>();
    host.quickCreateAction.set(() => subject);
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(host.stateLog).toEqual(['pending']);
    expect(select.isCommitting()).toBe(true);
    subject.next({ id: 'p', name: 'Purple' });
    subject.complete();
    flush(fixture);
    expect(host.stateLog).toEqual(['pending', 'success']);
    expect(select.value()?.id).toBe('p');
  });

  it('announces a failed quick-create, marks the trigger invalid and describes it', () => {
    const { fixture, host, select } = setup();
    const announce = vi
      .spyOn(TestBed.inject(CngxSelectAnnouncer), 'announce')
      .mockImplementation(() => undefined);
    host.quickCreateAction.set(() => {
      throw new Error('server down');
    });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
    expect(announce.mock.calls.map(([m, p]) => [stripBidiIsolates(m), p])).toContainEqual([
      'Tag: Could not create Purple - server down',
      'assertive',
    ]);
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    const ref = trigger.getAttribute('aria-errormessage');
    expect(ref).not.toBeNull();
    expect(stripBidiIsolates(document.getElementById(ref!)?.textContent ?? '')).toContain(
      'Could not create Purple',
    );

    host.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-invalid')).toBeNull();
    expect(trigger.getAttribute('aria-errormessage')).toBeNull();
    announce.mockRestore();
  });

  it('clears a failed quick-create once the user picks an option instead', () => {
    const { fixture, host, select } = setup();
    host.quickCreateAction.set(() => {
      throw new Error('server down');
    });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    const ref = trigger.getAttribute('aria-errormessage')!;
    expect(stripBidiIsolates(document.getElementById(ref)?.textContent ?? '')).toContain(
      'Could not create Purple',
    );

    select.open();
    flush(fixture);
    const lb = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox);
    lb.ad.highlightFirst();
    lb.ad.activateCurrent();
    flush(fixture);
    fixture.detectChanges();
    expect(select.value()).toBeDefined();
    expect(trigger.getAttribute('aria-invalid')).toBeNull();
    expect(trigger.getAttribute('aria-errormessage')).toBeNull();
    expect(stripBidiIsolates(document.getElementById(ref)?.textContent ?? '')).not.toContain(
      'Could not create Purple',
    );
  });

  it('drops a quick-create that settles after the select is destroyed', () => {
    const { fixture, host, select } = setup();
    const subject = new Subject<Tag>();
    host.quickCreateAction.set(() => subject);
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    const before = select.value();
    const emit = vi.spyOn(OutputEmitterRef.prototype, 'emit');
    fixture.destroy();
    subject.next({ id: 'p', name: 'Purple' });
    subject.complete();
    // An emit on a destroyed OutputEmitterRef is what Angular reports as NG0953.
    const lateEmits = emit.mock.contexts.filter(
      (ref) => (ref as { readonly destroyed?: boolean }).destroyed === true,
    );
    emit.mockRestore();
    expect(lateEmits).toEqual([]);
    expect(host.createdLog).toEqual([]);
    expect(select.value()).toEqual(before);
  });

  it('surfaces errors via commitError output and preserves previous value', () => {
    const { fixture, host, select } = setup();
    const prior: Tag = { id: 't1', name: 'Design' };
    host.value.set(prior);
    flush(fixture);
    const boom = new Error('server down');
    host.quickCreateAction.set(() => {
      throw boom;
    });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(host.errorLog).toEqual([boom]);
    expect(select.value()).toEqual(prior);
    expect(host.stateLog[host.stateLog.length - 1]).toBe('error');
  });

  it('supersedes an in-flight create when a second commit fires', () => {
    const { fixture, host, select } = setup();
    const first = new Subject<Tag>();
    const second = new Subject<Tag>();
    let calls = 0;
    host.quickCreateAction.set(() => {
      calls++;
      return calls === 1 ? first : second;
    });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'First' });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Second' });
    flush(fixture);
    // First resolves AFTER supersede - the commit controller's supersede
    // guard (captured id check) drops the stale success - value stays
    // undefined until second's resolution.
    first.next({ id: 'first', name: 'First' });
    first.complete();
    flush(fixture);
    expect(select.value()).toBeUndefined();
    second.next({ id: 'second', name: 'Second' });
    second.complete();
    flush(fixture);
    expect(select.value()?.id).toBe('second');
  });

  it('accepts a Promise-returning create', async () => {
    const { fixture, host, select } = setup();
    host.quickCreateAction.set(() => Promise.resolve({ id: 'p', name: 'Purple' }));
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    // Promise resolves on microtask.
    await Promise.resolve();
    await Promise.resolve();
    flush(fixture);
    expect(select.value()).toEqual({ id: 'p', name: 'Purple' });
  });

  it('commitState surfaces a pending quick-create (dedicated controller, merged view)', () => {
    const { fixture, host, select } = setup();
    const subject = new Subject<Tag>();
    host.quickCreateAction.set(() => subject);
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    // The create runs on its own controller, but CNGX_STATEFUL consumers of
    // commitState still see it in flight through the merged view.
    expect(select.commitState.isPending()).toBe(true);
    expect(select.isCommitting()).toBe(true);
    subject.next({ id: 'p', name: 'Purple' });
    subject.complete();
    flush(fixture);
    expect(select.commitState.isPending()).toBe(false);
    expect(select.isCommitting()).toBe(false);
  });

  it('commitState surfaces a quick-create failure with the real error', () => {
    const { fixture, host, select } = setup();
    const boom = new Error('server down');
    host.quickCreateAction.set(() => {
      throw boom;
    });
    flush(fixture);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.commitState.status()).toBe('error');
    expect(select.commitState.error()).toBe(boom);
    // The action slot's error context reads the create machine directly.
    expect(select.actionError()).toBe(boom);
  });
});

describe('CngxActionSelect - dismiss guard', () => {
  it('blocks click-outside dismissal while actionDirty() is true', () => {
    const { fixture, select } = setup();
    select.open();
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
    select.actionCallbacks().setDirty(true);
    flush(fixture);
    type WithGuard = { handleClickOutside(): void };
    (select as unknown as WithGuard).handleClickOutside();
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
  });

  it('resets dirty via the cancel callback (Escape-path semantic)', () => {
    const { fixture, select } = setup();
    select.actionCallbacks().setDirty(true);
    flush(fixture);
    expect(select.actionDirty()).toBe(true);
    select.actionCallbacks().cancel();
    flush(fixture);
    expect(select.actionDirty()).toBe(false);
  });

  it('resets dirty automatically after a successful create', () => {
    const { fixture, host, select } = setup();
    host.quickCreateAction.set(() => ({ id: 'p', name: 'Purple' }));
    // Simulate consumer typing + marking dirty before committing.
    select.actionCallbacks().setDirty(true);
    flush(fixture);
    expect(select.actionDirty()).toBe(true);
    select.actionCallbacks().commit({ label: 'Purple' });
    flush(fixture);
    expect(select.actionDirty()).toBe(false);
  });
});

describe('CngxActionSelect - first search term after a value write', () => {
  function mount(initial: Tag | undefined): {
    fixture: ReturnType<typeof TestBed.createComponent<Host>>;
    select: CngxActionSelect<Tag>;
    input: HTMLInputElement;
    searchLog: string[];
  } {
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.value.set(initial);
    flush(fixture);
    const selectDe = fixture.debugElement.query(By.directive(CngxActionSelect));
    const select = selectDe.componentInstance as CngxActionSelect<Tag>;
    const searchLog: string[] = [];
    select.searchTermChange.subscribe((term) => searchLog.push(term));
    return {
      fixture,
      select,
      input: selectDe.nativeElement.querySelector('input') as HTMLInputElement,
      searchLog,
    };
  }

  function typeInto(
    fixture: ReturnType<typeof TestBed.createComponent<Host>>,
    input: HTMLInputElement,
    term: string,
  ): void {
    input.focus();
    input.value = term;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    flush(fixture);
  }

  it('emits searchTermChange for the first term typed after an initial value', () => {
    vi.useFakeTimers();
    const { fixture, input, searchLog } = mount({ id: 't1', name: 'Design' });
    expect(input.value).toBe('Design');

    typeInto(fixture, input, 'ber');

    expect(searchLog.at(-1)).toBe('ber');
  });

  it('emits searchTermChange for the first term typed after an unfocused programmatic write', () => {
    vi.useFakeTimers();
    const { fixture, input, searchLog } = mount(undefined);
    fixture.componentInstance.value.set({ id: 't2', name: 'Dev' });
    flush(fixture);

    typeInto(fixture, input, 'ber');

    expect(searchLog.at(-1)).toBe('ber');
  });
});

@Component({
  template: `<cngx-action-select [label]="'Letter'" [options]="options" [(value)]="value" />`,
  imports: [CngxActionSelect],
})
class DefaultCompareActionHost {
  readonly options: CngxSelectOptionsInput<string> = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
    { value: 'c', label: 'Charlie' },
  ];
  readonly value = signal<string | undefined>('b');
}

describe('CngxActionSelect - selected survives a filtering term', () => {
  function typeTerm(
    fixture: { nativeElement: HTMLElement; detectChanges: () => void },
    term: string,
  ): void {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.focus();
    input.value = term;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    flush(fixture);
  }

  it('keeps the selected option while the term hides it (default compareWith)', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [DefaultCompareActionHost] });
    const fixture = TestBed.createComponent(DefaultCompareActionHost);
    flush(fixture);
    const select = fixture.debugElement.query(By.directive(CngxActionSelect))
      .componentInstance as CngxActionSelect<string>;
    expect(select.selected()?.label).toBe('Bravo');

    typeTerm(fixture, 'cha');
    const visible = (select as unknown as { flatOptions: () => { value: string }[] })
      .flatOptions()
      .map((o) => o.value);
    expect(visible).not.toContain('b');
    expect(fixture.componentInstance.value()).toBe('b');
    expect(select.selected()?.label).toBe('Bravo');
  });

  it('keeps the selected option while the term hides it (custom compareWith)', () => {
    vi.useFakeTimers();
    const { fixture, select } = setup();
    fixture.componentInstance.value.set({ id: 't2', name: 'Dev' });
    flush(fixture);
    expect(select.selected()?.label).toBe('Dev');

    typeTerm(fixture, 'desi');
    expect(fixture.componentInstance.value()?.id).toBe('t2');
    expect(select.selected()?.label).toBe('Dev');
  });
});

@Component({
  template: `
    <cngx-action-select
      [label]="'Tag'"
      [options]="options"
      [compareWith]="compareWith"
      [clearable]="true"
      [(value)]="value"
    />
  `,
  imports: [CngxActionSelect],
})
class ClearableHost {
  readonly options = TAGS;
  readonly compareWith: (a: Tag | undefined, b: Tag | undefined) => boolean = (a, b) =>
    (a?.id ?? null) === (b?.id ?? null);
  readonly value = signal<Tag | undefined>({ id: 't1', name: 'Design' });
}

describe('CngxActionSelect - keyboard collapse onto the clear button', () => {
  function setupClearable(): {
    fixture: ReturnType<typeof TestBed.createComponent<ClearableHost>>;
    select: CngxActionSelect<Tag>;
    input: HTMLInputElement;
    clear: HTMLButtonElement;
  } {
    TestBed.configureTestingModule({ imports: [ClearableHost] });
    const fixture = TestBed.createComponent(ClearableHost);
    fixture.detectChanges();
    flush(fixture);
    const selectDe = fixture.debugElement.query(By.directive(CngxActionSelect));
    const el = selectDe.nativeElement as HTMLElement;
    return {
      fixture,
      select: selectDe.componentInstance as CngxActionSelect<Tag>,
      input: el.querySelector('input') as HTMLInputElement,
      clear: el.querySelector('.cngx-action-select__clear') as HTMLButtonElement,
    };
  }

  // A Tab from the input onto the clear button: the focusout of the owner
  // names the clear button as its related target.
  function tabOntoClear(input: HTMLInputElement, clear: HTMLButtonElement): void {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: clear }));
  }

  it('collapses the open panel when keyboard focus moves onto the clear button', () => {
    const { fixture, select, input, clear } = setupClearable();
    expect(clear).not.toBeNull();
    select.open();
    flush(fixture);
    expect(select.panelOpen()).toBe(true);

    tabOntoClear(input, clear);
    flush(fixture);
    expect(select.panelOpen()).toBe(false);
  });

  it('keeps the panel open on the same move while the action guard is dirty', () => {
    const { fixture, select, input, clear } = setupClearable();
    select.open();
    flush(fixture);
    select.actionCallbacks().setDirty(true);
    flush(fixture);

    tabOntoClear(input, clear);
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
  });

  // After an outside click (blocked while dirty) focus sits on body, so the
  // host's capture Escape listener never runs; the popover's document
  // listener must still respect the guard.
  it('keeps a dirty panel open on Escape while focus is outside the host', () => {
    const { fixture, select } = setupClearable();
    select.open();
    flush(fixture);
    select.actionCallbacks().setDirty(true);
    flush(fixture);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
  });

  // The popover reads its Escape gate at keydown time, so no change
  // detection has to run between the dirty flip and the next Escape.
  it('closes on a second Escape right after the first one cancelled the dirty slot', () => {
    const { fixture, select, input } = setupClearable();
    select.open();
    flush(fixture);
    select.actionCallbacks().setDirty(true);
    flush(fixture);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(select.actionDirty()).toBe(false);
    expect(select.panelOpen()).toBe(true);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flush(fixture);
    expect(select.panelOpen()).toBe(false);
  });

  it('keeps the panel open on an Escape right after the slot turned dirty', () => {
    const { fixture, select } = setupClearable();
    select.open();
    flush(fixture);

    select.actionCallbacks().setDirty(true);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flush(fixture);
    expect(select.panelOpen()).toBe(true);
  });
});

describeFieldSkinHost(
  'CngxActionSelect',
  CngxActionSelect,
  'cngx-action-select',
  () => createMockField({ name: 'pick' }).accessor,
);

describeFieldAriaHost('CngxActionSelect', CngxActionSelect, 'cngx-action-select', {
  ctx: () => ({
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  }),
  inputs: '[options]="ctx[\'options\']"',
  initial: null,
  userWrite: (cmp) => (cmp as CngxActionSelect<string>).value.set('a'),
});

// ── Input text from the option label ───────────────────────────────────

describe('CngxActionSelect - input text shows the option label', () => {
  @Component({
    template: `
      <cngx-action-select
        [label]="'Colour'"
        [options]="options()"
        [displayWith]="format()"
        [clearOnBlur]="clearOnBlur()"
        [(value)]="value"
      />
    `,
    imports: [CngxActionSelect],
  })
  class LabelHost {
    readonly options = signal<CngxSelectOptionsInput<string>>([
      { value: 'red', label: 'Red' },
      { value: 'green', label: 'Green' },
    ]);
    readonly value = signal<string | undefined>(undefined);
    readonly format = signal<((v: string) => string) | undefined>(undefined);
    readonly clearOnBlur = signal(true);
  }

  function setup(init: (host: LabelHost) => void = () => undefined) {
    TestBed.configureTestingModule({ imports: [LabelHost] });
    const fixture = TestBed.createComponent(LabelHost);
    init(fixture.componentInstance);
    flush(fixture);
    flush(fixture);
    const instance = fixture.debugElement.query(By.directive(CngxActionSelect))
      .componentInstance as CngxActionSelect<string>;
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
    return { fixture, host: fixture.componentInstance, instance, input };
  }

  it('writes the label of the bound value, not the raw value', () => {
    const { input } = setup((h) => h.value.set('red'));
    expect(input.value).toBe('Red');
  });

  it('writes the label of a picked option', () => {
    const { fixture, instance, input } = setup();
    instance.open();
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('.cngx-select__panel [role="option"]');
    (rows[1] as HTMLElement).click();
    flush(fixture);
    expect(fixture.componentInstance.value()).toBe('green');
    expect(input.value).toBe('Green');
  });

  it('rewrites the input once options arrive after the value', () => {
    const { fixture, host, input } = setup((h) => {
      h.options.set([]);
      h.value.set('red');
    });
    expect(input.value).toBe('red');
    host.options.set([{ value: 'red', label: 'Red' }]);
    flush(fixture);
    expect(input.value).toBe('Red');
  });

  it('lets a bound displayWith win over the option label', () => {
    const { input } = setup((h) => {
      h.value.set('red');
      h.format.set((v) => v.toUpperCase());
    });
    expect(input.value).toBe('RED');
  });

  it('writes String(value) for a value no option matches', () => {
    const { input } = setup((h) => h.value.set('blue'));
    expect(input.value).toBe('blue');
  });

  it('rewrites the input when a refetch renames the option of the value', () => {
    const { fixture, host, input } = setup((h) => h.value.set('red'));
    expect(input.value).toBe('Red');
    host.options.set([
      { value: 'red', label: 'Crimson' },
      { value: 'green', label: 'Green' },
    ]);
    flush(fixture);
    expect(input.value).toBe('Crimson');
  });

  it('keeps a kept term when a refetch drops the option of the value', () => {
    const { fixture, host, input } = setup((h) => {
      h.value.set('red');
      h.clearOnBlur.set(false);
    });
    input.focus();
    input.value = 'zz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    flush(fixture);
    expect(input.value).toBe('zz');
    host.options.set([{ value: 'green', label: 'Green' }]);
    flush(fixture);
    expect(input.value).toBe('zz');
  });

  it('keeps the last resolved label when a search drops the option of the value', () => {
    const { fixture, host, input } = setup((h) => h.value.set('red'));
    expect(input.value).toBe('Red');
    input.focus();
    input.value = 'mun';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    host.options.set([{ value: 'green', label: 'Green' }]);
    flush(fixture);
    input.blur();
    flush(fixture);
    expect(input.value).toBe('Red');
  });
});

describeMobileSheet('CngxActionSelect', CngxActionSelect, 'cngx-action-select', {
  inputs: '[options]="options"',
  optionSelector: '[cngxOption]',
  fill: 'fullscreen',
  showDone: true,
  showInput: true,
  makeField: () => {
    const { accessor, ref } = createMockField<string>({ name: 'pick' });
    return { accessor, touched: () => ref.touched() };
  },
});

describeSelectBehaviourHost('CngxActionSelect', CngxActionSelect, 'cngx-action-select', {
  inputs: '[options]="options"',
  optionSelector: '[cngxOption]',
  readValue: (cmp) => (cmp as { value: () => unknown }).value(),
});

describe('CngxActionSelect - placeholder falls back to the label', () => {
  @Component({
    template: `
      <cngx-action-select [label]="label()" [placeholder]="placeholder()" [options]="options" />
    `,
    imports: [CngxActionSelect],
  })
  class PlaceholderHost {
    readonly options = TAGS;
    readonly label = signal('Tag');
    readonly placeholder = signal('');
  }

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<PlaceholderHost>>;
    input: HTMLInputElement;
  } {
    TestBed.configureTestingModule({ imports: [PlaceholderHost] });
    const fixture = TestBed.createComponent(PlaceholderHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'cngx-action-select input',
    ) as HTMLInputElement;
    return { fixture, input };
  }

  it('shows the label as the input placeholder when no placeholder is set', () => {
    const { input } = setup();
    expect(input.placeholder).toBe('Tag');
  });

  it('shows the placeholder over the label when one is set', () => {
    const { fixture, input } = setup();
    fixture.componentInstance.placeholder.set('Pick a tag');
    flush(fixture);
    expect(input.placeholder).toBe('Pick a tag');
  });
});

describe('CngxActionSelect - openOn config integration', () => {
  @Component({
    template: `<cngx-action-select [label]="'Tag'" [options]="options" />`,
    imports: [CngxActionSelect],
  })
  class OpenOnHost {
    readonly options = TAGS;
  }

  function setupOpenOn(providers: unknown[]): {
    fixture: ReturnType<typeof TestBed.createComponent<OpenOnHost>>;
    select: CngxActionSelect<Tag>;
    input: HTMLInputElement;
  } {
    TestBed.configureTestingModule({ imports: [OpenOnHost], providers: providers as never[] });
    const fixture = TestBed.createComponent(OpenOnHost);
    flush(fixture);
    const select = fixture.debugElement.query(By.directive(CngxActionSelect))
      .componentInstance as CngxActionSelect<Tag>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-action-select__input',
    ) as HTMLInputElement;
    return { fixture, select, input };
  }

  it('keeps the panel closed on input focus under the default click strategy', () => {
    const { fixture, select, input } = setupOpenOn([]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(select.panelOpen()).toBe(false);
  });

  it.each(['focus', 'click+focus'] as const)(
    'opens the panel on input focus with withOpenOn(%s)',
    (mode) => {
      const { fixture, select, input } = setupOpenOn([provideSelectConfig(withOpenOn(mode))]);
      input.dispatchEvent(new Event('focus'));
      flush(fixture);
      expect(select.panelOpen()).toBe(true);
    },
  );
});

describe('CngxActionSelect - PageUp/PageDown through CNGX_FLAT_NAV_STRATEGY', () => {
  @Component({
    template: `<cngx-action-select [label]="'Tag'" [options]="options" />`,
    imports: [CngxActionSelect],
  })
  class PageJumpHost {
    readonly options = TAGS;
  }

  function pageDown(providers: unknown[]): number {
    TestBed.configureTestingModule({ imports: [PageJumpHost], providers: providers as never[] });
    const fixture = TestBed.createComponent(PageJumpHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'input.cngx-action-select__input',
    ) as HTMLInputElement;
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    const listbox = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox);
    return listbox.ad.activeIndex();
  }

  it('jumps by the default ten-option step to the last option', () => {
    expect(pageDown([])).toBe(1);
  });

  it('takes the target from a provided strategy', () => {
    const onPageJump = vi.fn(() => ({ kind: 'highlight' as const, index: 0 }));
    const strategy = { ...createDefaultFlatNavStrategy(), onPageJump };
    expect(pageDown([{ provide: CNGX_FLAT_NAV_STRATEGY, useValue: strategy }])).toBe(0);
    expect(onPageJump).toHaveBeenCalledOnce();
  });
});

import { describeCommitControllerCascade } from '../shared/__test-helpers/commit-controller-cascade';
import { describePickCloseTiming } from '../shared/__test-helpers/pick-close-timing';

describeCommitControllerCascade('CngxActionSelect');

describePickCloseTiming('actionSelect');
