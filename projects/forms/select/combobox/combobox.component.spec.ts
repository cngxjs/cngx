import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Subject, type Observable } from 'rxjs';

import { CngxListbox, CngxOption, createListboxLabelMatch } from '@cngx/common/interactive';
import { CngxPopover } from '@cngx/common/popover';
import { CNGX_STATEFUL } from '@cngx/core/utils';
import { stripBidiIsolates } from '@cngx/testing';
import { createManualState, type ManualAsyncState } from '@cngx/common/data';

import { describeCommitControllerCascade } from '../shared/__test-helpers/commit-controller-cascade';
import { CngxFormField } from '@cngx/forms/field';
import { createMockField } from '@cngx/forms/field/testing';
import { describeFieldSkinHost } from '../shared/__test-helpers/field-skin-host';
import { describeFieldAriaHost } from '../shared/__test-helpers/field-aria-host';
import { describeSelectBehaviourHost } from '../shared/__test-helpers/select-behaviour-host';
import { describeMobileSheet } from '../shared/__test-helpers/mobile-sheet';
import { stubTouchFloor } from '../shared/__test-helpers/touch-floor';
import { CngxSelectAnnouncer } from '../shared/announcer';
import { CngxCombobox, type CngxComboboxChange } from './combobox.component';
import { CngxComboboxChip, CngxComboboxTriggerLabel } from '../shared/template-slots';
import { provideSelectConfig, withOpenOn, type CngxSelectMatchFn } from '../shared/config';
import { CNGX_FLAT_NAV_STRATEGY, createDefaultFlatNavStrategy } from '../shared/flat-nav-strategy';
import {
  filterSelectOptions,
  type CngxSelectOptionDef,
  type CngxSelectOptionsInput,
} from '../shared/option.model';
import type {
  CngxSelectCommitAction,
  CngxSelectCommitMode,
} from '../shared/commit-action.types';
import { describeChipFit, type ChipFitProjectedHost } from '../shared/__test-helpers/chip-fit';
import { CngxSelectChipOverflow } from '../shared/template-slots';

const OPTIONS: CngxSelectOptionDef<string>[] = [
  { value: 'red', label: 'Rot' },
  { value: 'green', label: 'Grün' },
  { value: 'blue', label: 'Blau', disabled: true },
];

@Component({
  template: `
    <cngx-combobox
      [label]="'Farbe'"
      [options]="options"
      [placeholder]="placeholder"
      [clearable]="clearable"
      [(values)]="values"
      (selectionChange)="lastChange.set($event)"
      (openedChange)="openedLog.set($event)"
    />
  `,
  imports: [CngxCombobox],
})
class Host {
  readonly options = OPTIONS;
  readonly values = signal<string[]>([]);
  readonly placeholder = 'Themen suchen';
  clearable = false;
  readonly lastChange = signal<CngxComboboxChange<string> | null>(null);
  readonly openedLog = signal<boolean | null>(null);
}

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
}

describe('CngxCombobox - skeleton', () => {
  it('renders role="combobox" on the inner <input> and role="group" on the wrapper', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    expect(input).not.toBeNull();
    expect(input.getAttribute('role')).toBe('combobox');
    const wrapper: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__trigger',
    );
    expect(wrapper.getAttribute('role')).toBe('group');
  });

  it('forwards placeholder to the <input>', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    expect(input.placeholder).toBe('Themen suchen');
  });

  it('renders a chip per selected value with a remove button', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.values.set(['red', 'green']);
    flush(fixture);
    const chips: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('cngx-chip'),
    );
    expect(chips.length).toBe(2);
    expect(chips[0].textContent).toContain('Rot');
    expect(chips[1].textContent).toContain('Grün');
  });

  it('removes a value when its chip × is clicked', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.values.set(['red', 'green']);
    flush(fixture);
    const firstRemove: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-chip__remove',
    );
    firstRemove.click();
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['green']);
    const change = fixture.componentInstance.lastChange();
    expect(change).not.toBeNull();
    expect(change!.action).toBe('toggle');
    expect(change!.removed).toEqual(['red']);
  });

  it('clear-all empties values and emits a clear-action selectionChange', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.clearable = true;
    fixture.componentInstance.values.set(['red', 'green']);
    flush(fixture);
    const clear: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__clear-all',
    );
    expect(clear).not.toBeNull();
    clear.click();
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual([]);
    const change = fixture.componentInstance.lastChange();
    expect(change!.action).toBe('clear');
    expect(change!.removed).toEqual(['red', 'green']);
    expect(change!.previousValues).toEqual(['red', 'green']);
  });

  it('isSelected uses the map fast-path with the default comparator', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.values.set(['red']);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    expect(combo.panelHost.isSelected(OPTIONS[0])).toBe(true);
    expect(combo.panelHost.isSelected(OPTIONS[1])).toBe(false);
  });

  it('clicking the trigger wrapper opens the panel and focuses the input', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const wrapper: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__trigger',
    );
    wrapper.click();
    flush(fixture);
    const popover = fixture.debugElement
      .query(By.directive(CngxPopover))
      .injector.get(CngxPopover);
    expect(popover.isVisible()).toBe(true);
  });

  it('open() / close() drive the panel imperatively', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    const popover = fixture.debugElement
      .query(By.directive(CngxPopover))
      .injector.get(CngxPopover);
    combo.open();
    flush(fixture);
    expect(popover.isVisible()).toBe(true);
    combo.close();
    flush(fixture);
    expect(popover.isVisible()).toBe(false);
  });

  it('provides CNGX_STATEFUL that resolves to commitState', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const stateful = fixture.debugElement
      .query(By.directive(CngxCombobox))
      .injector.get(CNGX_STATEFUL);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    expect(stateful.state).toBe(combo.commitState);
  });

  it('renders options via the shared panel (explicitOptions wiring)', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    combo.open();
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows.length).toBe(3);
    const lb = fixture.debugElement
      .query(By.directive(CngxListbox))
      .injector.get(CngxListbox);
    expect(lb.options().length).toBe(3);
  });

  it('clicking an option while panel is open toggles it into values and keeps panel open', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    combo.open();
    flush(fixture);
    const firstOption: HTMLElement = fixture.nativeElement.querySelector(
      '[cngxOption]',
    );
    firstOption.click();
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['red']);
    expect(combo.panelOpen()).toBe(true);
  });
});

// ── Phase B - search + filter + backspace + searchTermChange ──────────

function setInputValue(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('filterSelectOptions (helper)', () => {
  it('returns the input unchanged for an empty term', () => {
    const all: CngxSelectOptionsInput<string> = OPTIONS;
    const match: CngxSelectMatchFn<string> = (o, t) =>
      o.label.toLowerCase().includes(t.toLowerCase());
    expect(filterSelectOptions(all, '', match)).toBe(all);
  });

  it('filters flat options with the match fn', () => {
    const match: CngxSelectMatchFn<string> = (o, t) =>
      o.label.toLowerCase().includes(t.toLowerCase());
    const out = filterSelectOptions(OPTIONS, 'ro', match);
    expect(out.map((o) => (o as CngxSelectOptionDef<string>).value)).toEqual(['red']);
  });

  it('drops groups whose children all fail the match', () => {
    const grouped: CngxSelectOptionsInput<string> = [
      {
        label: 'Warm',
        children: [
          { value: 'red', label: 'Rot' },
          { value: 'orange', label: 'Orange' },
        ],
      },
      {
        label: 'Kalt',
        children: [{ value: 'blue', label: 'Blau' }],
      },
    ];
    const match: CngxSelectMatchFn<string> = (o, t) =>
      o.label.toLowerCase().includes(t.toLowerCase());
    const out = filterSelectOptions(grouped, 'rot', match);
    expect(out.length).toBe(1);
    const survivingGroup = out[0] as { label: string; children: CngxSelectOptionDef<string>[] };
    expect(survivingGroup.label).toBe('Warm');
    expect(survivingGroup.children.map((c) => c.value)).toEqual(['red']);
  });

  it('hands the matcher the option definition object itself, with no id', () => {
    const grouped: CngxSelectOptionsInput<string> = [
      { label: 'Warm', children: [{ value: 'red', label: 'Rot' }] },
      { value: 'blue', label: 'Blau' },
    ];
    const seen: object[] = [];
    const match: CngxSelectMatchFn<string> = (o, t) => {
      seen.push(o);
      return o.label.toLowerCase().includes(t);
    };
    filterSelectOptions(grouped, 'r', match);
    const flat = [
      (grouped[0] as { children: readonly CngxSelectOptionDef<string>[] }).children[0],
      grouped[1],
    ];
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(flat[0]);
    expect(seen[1]).toBe(flat[1]);
    expect(seen.some((o) => 'id' in o)).toBe(false);
  });

  it('lets the default label match reuse its fold cache across filter runs', () => {
    const match = createListboxLabelMatch(signal('en'));
    const normalize = vi.spyOn(String.prototype, 'normalize');
    try {
      filterSelectOptions(OPTIONS, 'ro', match);
      const afterFirst = normalize.mock.calls.length;
      filterSelectOptions(OPTIONS, 'ro', match);
      expect(normalize.mock.calls.length).toBe(afterFirst);
    } finally {
      normalize.mockRestore();
    }
  });
});

describe('CngxCombobox - search + filter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('typing into the input filters the rendered option rows', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows.length).toBe(1);
    expect((rows[0] as HTMLElement).textContent).toContain('Rot');
  });

  it('a row reused by the filter reports the new option label to the active descendant', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    // Deferred render (OD5): open the panel so the unfiltered rows exist before
    // the filter run below reuses the first row's node.
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    flush(fixture);
    const rowBefore = fixture.nativeElement.querySelector('[cngxOption]') as HTMLElement;
    expect(rowBefore.textContent).toContain('Rot');

    setInputValue(input, 'gr');
    vi.advanceTimersByTime(350);
    flush(fixture);

    // Precondition: the filtered row at index 0 is the same node, now
    // rendering a different option.
    const rowAfter = fixture.nativeElement.querySelector('[cngxOption]') as HTMLElement;
    expect(rowAfter).toBe(rowBefore);
    const option = fixture.debugElement
      .queryAll(By.directive(CngxOption))
      .find((o) => o.nativeElement === rowAfter)
      ?.injector.get(CngxOption);
    expect(option?.value()).toBe('green');
    expect(option?.label()).toBe('Grün');

    const ad = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox).ad;
    ad.highlightByValue('green');
    flush(fixture);
    expect(ad.activeItem()?.label).toBe('Grün');
  });

  it('[skipInitial] suppresses the hydrate-time empty emission but lets user terms through', () => {
    @Component({
      template: `
        <cngx-combobox
          [label]="'Farbe'"
          [options]="options"
          [skipInitial]="true"
          (searchTermChange)="terms.push($event)"
        />
      `,
      imports: [CngxCombobox],
    })
    class SkipInitHost {
      readonly options = OPTIONS;
      readonly terms: string[] = [];
    }
    const fixture = TestBed.createComponent(SkipInitHost);
    flush(fixture);
    // No emission on mount.
    expect(fixture.componentInstance.terms).toEqual([]);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(350);
    flush(fixture);
    expect(fixture.componentInstance.terms).toEqual(['ro']);
  });

  it('typing emits debounced (searchTermChange)', () => {
    @Component({
      template: `
        <cngx-combobox
          [label]="'Farbe'"
          [options]="options"
          (searchTermChange)="terms.push($event)"
        />
      `,
      imports: [CngxCombobox],
    })
    class SearchHost {
      readonly options = OPTIONS;
      readonly terms: string[] = [];
    }
    const fixture = TestBed.createComponent(SearchHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(350);
    flush(fixture);
    expect(fixture.componentInstance.terms).toContain('ro');
  });

  it('custom [searchMatchFn] wins over the default substring match', () => {
    const startsWithG: CngxSelectMatchFn = (o, t) =>
      o.label.toLowerCase().startsWith(t.toLowerCase());
    @Component({
      template: `
        <cngx-combobox
          [label]="'Farbe'"
          [options]="options"
          [searchMatchFn]="matcher"
        />
      `,
      imports: [CngxCombobox],
    })
    class CustomMatchHost {
      readonly options = OPTIONS;
      readonly matcher = startsWithG;
    }
    const fixture = TestBed.createComponent(CustomMatchHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    // "ru" would match "Grün" via substring, but not via startsWith.
    setInputValue(input, 'ru');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows.length).toBe(0);
    // "gr" starts with matches "Grün".
    setInputValue(input, 'gr');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const rows2 = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows2.length).toBe(1);
    expect((rows2[0] as HTMLElement).textContent).toContain('Grün');
  });

  it('filters the listbox through a value-typed [searchMatchFn]', () => {
    // `option.value` is a string here: the matcher is typed with the host's T.
    const byValuePrefix: CngxSelectMatchFn<string> = (o, t) => o.value.startsWith(t);
    @Component({
      template: `
        <cngx-combobox [label]="'Farbe'" [options]="options" [searchMatchFn]="matcher" />
      `,
      imports: [CngxCombobox],
    })
    class ValueMatchHost {
      readonly options = OPTIONS;
      readonly matcher = byValuePrefix;
    }
    const fixture = TestBed.createComponent(ValueMatchHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    // No label contains "re"; only the value "red" starts with it.
    setInputValue(input, 're');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows.length).toBe(1);
    expect((rows[0] as HTMLElement).textContent).toContain('Rot');
  });

  it('debounce interval honored via [searchDebounceMs]', () => {
    @Component({
      template: `
        <cngx-combobox
          [label]="'Farbe'"
          [options]="options"
          [searchDebounceMs]="800"
          (searchTermChange)="terms.push($event)"
        />
      `,
      imports: [CngxCombobox],
    })
    class DebounceHost {
      readonly options = OPTIONS;
      readonly terms: string[] = [];
    }
    const fixture = TestBed.createComponent(DebounceHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(400);
    flush(fixture);
    expect(fixture.componentInstance.terms).not.toContain('ro');
    vi.advanceTimersByTime(500);
    flush(fixture);
    expect(fixture.componentInstance.terms).toContain('ro');
  });

  it('Backspace on empty input removes the last chip', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.values.set(['red', 'green']);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['red']);
    const change = fixture.componentInstance.lastChange();
    expect(change!.removed).toEqual(['green']);
  });

  it('Backspace while input has text does NOT remove a chip', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.values.set(['red', 'green']);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    input.value = 'g';
    flush(fixture);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['red', 'green']);
  });

  it('typing re-opens the panel after Escape-dismiss', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    const popover = fixture.debugElement
      .query(By.directive(CngxPopover))
      .injector.get(CngxPopover);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    combo.open();
    flush(fixture);
    expect(popover.isVisible()).toBe(true);
    // Escape closes.
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    flush(fixture);
    expect(popover.isVisible()).toBe(false);
    // Typing (into the focused input) re-opens.
    input.focus();
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(350);
    flush(fixture);
    expect(popover.isVisible()).toBe(true);
  });

  it('grouped options: empty groups are dropped by the live filter', () => {
    @Component({
      template: `
        <cngx-combobox [label]="'Farbe'" [options]="options" />
      `,
      imports: [CngxCombobox],
    })
    class GroupHost {
      readonly options: CngxSelectOptionsInput<string> = [
        {
          label: 'Warm',
          children: [
            { value: 'red', label: 'Rot' },
            { value: 'orange', label: 'Orange' },
          ],
        },
        {
          label: 'Kalt',
          children: [{ value: 'blue', label: 'Blau' }],
        },
      ];
    }
    const fixture = TestBed.createComponent(GroupHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'rot');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const groups = fixture.nativeElement.querySelectorAll('.cngx-select__group');
    // Only the Warm group survives (has a matching "Rot").
    expect(groups.length).toBe(1);
    const header = groups[0].querySelector('.cngx-select__group-header');
    expect(header!.textContent!.trim()).toBe('Warm');
  });
});

// ── Phase C - commit-flow producer (per-toggle [commitAction]) ────────

@Component({
  selector: 'commit-host',
  template: `
    <cngx-combobox
      [label]="'Tags'"
      [options]="options"
      [clearable]="true"
      [commitAction]="commitAction"
      [commitMode]="mode()"
      [(values)]="values"
      (commitError)="errors.push($event)"
      (stateChange)="statuses.push($event)"
      (selectionChange)="changes.push($event)"
      (optionToggled)="toggles.push($event)"
    />
  `,
  imports: [CngxCombobox],
})
class CommitHost {
  readonly options = OPTIONS;
  readonly values = signal<string[]>([]);
  readonly mode = signal<CngxSelectCommitMode>('optimistic');
  readonly errors: unknown[] = [];
  readonly statuses: string[] = [];
  readonly changes: CngxComboboxChange<string>[] = [];
  readonly toggles: { option: CngxSelectOptionDef<string>; added: boolean }[] = [];
  pending: Subject<string[] | undefined> | null = null;
  commitCallCount = 0;
  readonly commitAction: CngxSelectCommitAction<string[]> = (intended) => {
    this.commitCallCount += 1;
    const subject = new Subject<string[] | undefined>();
    this.pending = subject;
    void intended;
    return subject.asObservable() as Observable<string[] | undefined>;
  };
}

describe('CngxCombobox - commit action producer', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CommitHost] });
  });

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<CommitHost>>;
    combo: CngxCombobox<string>;
    host: CommitHost;
    input: HTMLInputElement;
    optionAt: (idx: number) => HTMLElement;
  } {
    const fixture = TestBed.createComponent(CommitHost);
    fixture.detectChanges();
    flush(fixture);
    const comboDe = fixture.debugElement.query(By.directive(CngxCombobox));
    return {
      fixture,
      combo: comboDe.componentInstance as CngxCombobox<string>,
      host: fixture.componentInstance,
      input: comboDe.nativeElement.querySelector(
        '.cngx-combobox__input',
      ) as HTMLInputElement,
      optionAt: (idx) => {
        const options = comboDe.nativeElement.querySelectorAll('[cngxOption]');
        return options[idx] as HTMLElement;
      },
    };
  }

  it('does not open when the input lost focus before the debounce settled', () => {
    vi.useFakeTimers();
    const { fixture, combo, input } = setup();
    input.focus();
    input.value = 're';
    input.dispatchEvent(new Event('input'));
    input.blur();
    vi.advanceTimersByTime(1000);
    flush(fixture);
    expect(combo.panelOpen()).toBe(false);

    // Control: with focus kept, the same term does open.
    input.focus();
    input.value = 'gr';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(1000);
    flush(fixture);
    expect(combo.panelOpen()).toBe(true);
  });

  it('optimistic success: values updated immediately, selectionChange on success', () => {
    const { fixture, host, combo, optionAt } = setup();
    combo.open();
    flush(fixture);
    optionAt(0).click();
    flush(fixture);

    expect(host.values()).toEqual(['red']);
    expect(host.changes).toEqual([]);
    expect(host.statuses[host.statuses.length - 1]).toBe('pending');

    host.pending!.next(['red']);
    host.pending!.complete();
    flush(fixture);

    expect(host.values()).toEqual(['red']);
    expect(host.changes.length).toBe(1);
    expect(host.changes[0].added).toEqual(['red']);
    expect(host.statuses[host.statuses.length - 1]).toBe('success');
  });

  it('optimistic error: values roll back to previous, commitError fires', () => {
    const { fixture, host, combo, optionAt } = setup();
    combo.open();
    flush(fixture);
    optionAt(0).click();
    flush(fixture);
    expect(host.values()).toEqual(['red']);

    const err = new Error('server down');
    host.pending!.error(err);
    flush(fixture);

    expect(host.values()).toEqual([]);
    expect(host.errors).toEqual([err]);
    expect(host.statuses[host.statuses.length - 1]).toBe('error');
  });

  it('pessimistic: panel stays open, togglingOption drives spinner, values deferred', () => {
    const { fixture, host, combo, optionAt } = setup();
    host.mode.set('pessimistic');
    flush(fixture);
    combo.open();
    flush(fixture);
    optionAt(0).click();
    flush(fixture);

    expect(host.values()).toEqual([]);
    expect(combo.isCommitting()).toBe(true);
    expect(combo.panelOpen()).toBe(true);

    host.pending!.next(['red']);
    host.pending!.complete();
    flush(fixture);

    expect(host.values()).toEqual(['red']);
    expect(combo.isCommitting()).toBe(false);
    expect(combo.panelOpen()).toBe(true);
  });

  it('pessimistic error: values stay at previous, panel remains open', () => {
    const { fixture, host, combo, optionAt } = setup();
    host.mode.set('pessimistic');
    flush(fixture);
    combo.open();
    flush(fixture);
    optionAt(0).click();
    flush(fixture);
    expect(host.values()).toEqual([]);

    host.pending!.error(new Error('nope'));
    flush(fixture);

    expect(host.values()).toEqual([]);
    expect(combo.panelOpen()).toBe(true);
    expect(host.statuses[host.statuses.length - 1]).toBe('error');
  });

  it('supersede: second toggle while first pending aborts the first callback', () => {
    const { fixture, host, combo, optionAt } = setup();
    combo.open();
    flush(fixture);
    optionAt(0).click();
    flush(fixture);
    const firstPending = host.pending!;
    const firstCount = host.commitCallCount;

    optionAt(1).click();
    flush(fixture);
    expect(host.commitCallCount).toBeGreaterThan(firstCount);

    const changesBefore = host.changes.length;
    firstPending.next(['red']);
    firstPending.complete();
    flush(fixture);
    expect(host.changes.length).toBe(changesBefore);
  });

  it('chip × with commitAction: optimistic rollback on reject restores value', () => {
    const { fixture, host } = setup();
    host.values.set(['red', 'green']);
    flush(fixture);
    const firstRemove: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-chip__remove',
    );
    firstRemove.click();
    flush(fixture);
    expect(host.values()).toEqual(['green']);

    host.pending!.error(new Error('retry'));
    flush(fixture);
    expect(host.values()).toEqual(['red', 'green']);
  });

  it('clear-all with commitAction: optimistic success empties, error rolls back', () => {
    const { fixture, host } = setup();
    host.values.set(['red', 'green']);
    flush(fixture);
    const clear: HTMLElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__clear-all',
    );
    clear.click();
    flush(fixture);
    expect(host.values()).toEqual([]);

    host.pending!.error(new Error('nope'));
    flush(fixture);
    expect(host.values()).toEqual(['red', 'green']);
  });

  it('Backspace-remove with commitAction triggers the commit flow', () => {
    const { fixture, host } = setup();
    host.values.set(['red', 'green']);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    // Optimistic-default: green removed immediately.
    expect(host.values()).toEqual(['red']);
    // And a commit is in flight.
    expect(host.pending).not.toBeNull();
    expect(host.statuses[host.statuses.length - 1]).toBe('pending');
  });

  it('pessimistic commit + typing filter: commit survives filter change', () => {
    const { fixture, host, combo, input, optionAt } = setup();
    host.mode.set('pessimistic');
    flush(fixture);
    combo.open();
    flush(fixture);
    optionAt(0).click(); // commit pending on 'red'
    flush(fixture);

    // User types to filter - 'red' (Rot) stays, but 'green' / 'blue'
    // disappear from the rendered panel. The commit in flight is
    // orthogonal to the filter - it still completes on 'red'.
    input.focus();
    flush(fixture);
    setInputValue(input, 'gr');
    vi.useFakeTimers();
    vi.advanceTimersByTime(350);
    flush(fixture);
    vi.useRealTimers();

    expect(combo.isCommitting()).toBe(true);

    host.pending!.next(['red']);
    host.pending!.complete();
    flush(fixture);
    expect(host.values()).toEqual(['red']);
    expect(combo.isCommitting()).toBe(false);
  });

  it('effectiveOptions filter applies to [state]-async options', () => {
    @Component({
      template: `
        <cngx-combobox [label]="'Tags'" [state]="state" [(values)]="values" />
      `,
      imports: [CngxCombobox],
    })
    class AsyncFilterHost {
      readonly state: ManualAsyncState<CngxSelectOptionsInput<string>> =
        createManualState<CngxSelectOptionsInput<string>>();
      readonly values = signal<string[]>([]);
      constructor() {
        this.state.setSuccess(OPTIONS);
      }
    }
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(AsyncFilterHost);
    flush(fixture);
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    );
    input.focus();
    flush(fixture);
    setInputValue(input, 'ro');
    vi.advanceTimersByTime(350);
    flush(fixture);
    const rows = fixture.nativeElement.querySelectorAll('[cngxOption]');
    expect(rows.length).toBe(1);
    expect((rows[0] as HTMLElement).textContent).toContain('Rot');
    vi.useRealTimers();
  });

  it('CNGX_STATEFUL resolves to commitState', () => {
    const { fixture, combo } = setup();
    const stateful = fixture.debugElement
      .query(By.directive(CngxCombobox))
      .injector.get(CNGX_STATEFUL);
    expect(stateful.state).toBe(combo.commitState);
  });
});

// ── Phase C - a11y audit (nested buttons) ─────────────────────────────

describe('CngxCombobox - a11y', () => {

  it('never nests a <button> inside another <button>, even with chips + clear + commit spinner', () => {
    @Component({
      template: `
        <cngx-combobox
          [label]="'Tags'"
          [options]="options"
          [clearable]="true"
          [commitAction]="commitAction"
          commitMode="pessimistic"
          [(values)]="values"
        />
      `,
      imports: [CngxCombobox],
    })
    class HeavyHost {
      readonly options = OPTIONS;
      readonly values = signal<string[]>(['red', 'green']);
      readonly commitAction: CngxSelectCommitAction<string[]> = () =>
        new Subject<string[] | undefined>().asObservable() as Observable<
          string[] | undefined
        >;
    }
    const fixture = TestBed.createComponent(HeavyHost);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    combo.open();
    flush(fixture);
    // Trigger a pessimistic commit so the option-row spinner renders.
    const option: HTMLElement = fixture.nativeElement.querySelector('[cngxOption]');
    option.click();
    flush(fixture);

    const nested = fixture.nativeElement.querySelectorAll('button button');
    expect(nested.length).toBe(0);
  });
});

// ── *cngxComboboxChip slot ────────────────────────────────────────────

@Component({
  template: `
    <cngx-combobox [label]="'Tags'" [options]="options" [(values)]="values">
      <ng-template cngxComboboxChip let-opt let-remove="remove" let-i="index">
        <span class="my-combo-tag" [attr.data-index]="i">
          <span class="my-combo-tag__label">{{ opt.label }}</span>
          <button type="button" class="my-combo-tag__close" (click)="remove()">×</button>
        </span>
      </ng-template>
    </cngx-combobox>
  `,
  imports: [CngxCombobox, CngxComboboxChip],
})
class ComboboxChipTemplateHost {
  readonly options = OPTIONS;
  readonly values = signal<string[]>(['red', 'green']);
}

describe('CngxCombobox - *cngxComboboxChip slot', () => {

  it('renders the chip template override instead of the default <cngx-chip>', () => {
    const fixture = TestBed.createComponent(ComboboxChipTemplateHost);
    flush(fixture);
    const defaults = fixture.nativeElement.querySelectorAll('cngx-chip');
    const customs = fixture.nativeElement.querySelectorAll('.my-combo-tag');
    expect(defaults.length).toBe(0);
    expect(customs.length).toBe(2);
    expect(customs[0].textContent).toContain('Rot');
    // index context field is forwarded for positional labels.
    expect(customs[0].getAttribute('data-index')).toBe('0');
    expect(customs[1].getAttribute('data-index')).toBe('1');
  });

  it('chip template remove() callback removes the value via the commit-aware path', () => {
    const fixture = TestBed.createComponent(ComboboxChipTemplateHost);
    flush(fixture);
    const firstClose: HTMLElement =
      fixture.nativeElement.querySelector('.my-combo-tag__close');
    firstClose.click();
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['green']);
  });

  it('repeated chipRemoveFor(opt) calls return the same closure (WeakMap identity)', () => {
    const fixture = TestBed.createComponent(ComboboxChipTemplateHost);
    flush(fixture);
    const combo = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string> & {
      chipRemoveFor: (opt: CngxSelectOptionDef<string>) => () => void;
    };
    const opt: CngxSelectOptionDef<string> = OPTIONS[0];
    expect(combo.chipRemoveFor(opt)).toBe(combo.chipRemoveFor(opt));
  });
});

// ── Summary trigger under the touch floor ────────────────────────────

const SUMMARY_OPTIONS: CngxSelectOptionDef<string>[] = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
  { value: 'c', label: 'C' },
];

@Component({
  template: `
    <cngx-combobox [label]="'Letters'" [options]="options" [(values)]="values">
      @if (withTriggerLabel()) {
        <ng-template cngxComboboxTriggerLabel let-count="count">
          <span class="trigger-summary">{{ count }} letters</span>
        </ng-template>
      }
    </cngx-combobox>
  `,
  imports: [CngxCombobox, CngxComboboxTriggerLabel],
})
class ComboboxSummaryHost {
  readonly options = SUMMARY_OPTIONS;
  readonly values = signal<string[]>(['a', 'b', 'c']);
  readonly withTriggerLabel = signal(false);
}

describe('CngxCombobox - summary trigger under the touch floor', () => {
  let restore: (() => void) | null = null;

  afterEach(() => {
    restore?.();
    restore = null;
  });

  function render(touch: boolean) {
    if (touch) {
      restore = stubTouchFloor();
    }
    const fixture = TestBed.createComponent(ComboboxSummaryHost);
    flush(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('.cngx-combobox__input') as HTMLInputElement;
    return { fixture, el, input };
  }

  function describedText(el: HTMLElement, input: HTMLInputElement): string[] {
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    return ids.map((id) =>
      stripBidiIsolates(el.querySelector(`[id="${id}"]`)?.textContent?.trim() ?? ''),
    );
  }

  it('shows the first label plus the +N badge in front of the input instead of chips', () => {
    const { el } = render(true);
    expect(el.querySelectorAll('cngx-chip').length).toBe(0);
    const strip = el.querySelector('.cngx-select__chip-list');
    expect(strip?.getAttribute('data-overflow')).toBe('truncate');
    expect(strip?.querySelector('.cngx-select-summary__label')?.textContent?.trim()).toBe('A');
    expect(el.querySelector('.cngx-select__chip-overflow-badge')?.textContent?.trim()).toBe('+2');
    expect(strip?.nextElementSibling?.classList.contains('cngx-combobox__input')).toBe(true);
  });

  it('keeps the summary text out of the group and describes the input with the selection', () => {
    const { el, input } = render(true);
    expect(el.querySelector('cngx-select-summary .cngx-sr-only')).toBeNull();
    expect(describedText(el, input)).toEqual(['3 selected: A, B, and C']);
  });

  it('references the description only while the summary shows a selection', () => {
    const { fixture, el, input } = render(true);
    fixture.componentInstance.values.set(['b']);
    flush(fixture);
    expect(describedText(el, input)).toEqual(['B']);
    fixture.componentInstance.values.set([]);
    flush(fixture);
    expect(input.getAttribute('aria-describedby')).toBeNull();
    expect(el.querySelector('cngx-select-summary')).toBeNull();
  });

  it('removes and announces the last value on Backspace in an empty input', () => {
    const { fixture, input } = render(true);
    const announce = vi.spyOn(TestBed.inject(CngxSelectAnnouncer), 'announce');
    input.focus();
    flush(fixture);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    expect(fixture.componentInstance.values()).toEqual(['a', 'b']);
    expect(announce).toHaveBeenCalled();
  });

  it('lets a projected trigger-label template win over the summary', () => {
    const { fixture, el, input } = render(true);
    fixture.componentInstance.withTriggerLabel.set(true);
    flush(fixture);
    expect(el.querySelector('cngx-select-summary')).toBeNull();
    expect(el.querySelector('.trigger-summary')?.textContent?.trim()).toBe('3 letters');
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });

  it('keeps the chips and no summary description on a fine pointer', () => {
    const { el, input } = render(false);
    expect(el.querySelector('cngx-select-summary')).toBeNull();
    expect(el.querySelectorAll('cngx-chip').length).toBe(3);
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });
});

describe('CngxCombobox - openOn config integration', () => {
  function setupOpenOn(providers: unknown[]): {
    fixture: ReturnType<typeof TestBed.createComponent<Host>>;
    combobox: CngxCombobox<string>;
    input: HTMLInputElement;
  } {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const combobox = fixture.debugElement.query(By.directive(CngxCombobox))
      .componentInstance as CngxCombobox<string>;
    const input = fixture.nativeElement.querySelector(
      '.cngx-combobox__input',
    ) as HTMLInputElement;
    return { fixture, combobox, input };
  }

  it('keeps the panel closed on input focus under the default click strategy', () => {
    const { fixture, combobox, input } = setupOpenOn([]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(combobox.panelOpen()).toBe(false);
  });

  it('opens the panel on input focus with withOpenOn("focus")', () => {
    const { fixture, combobox, input } = setupOpenOn([
      provideSelectConfig(withOpenOn('focus')),
    ]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(combobox.panelOpen()).toBe(true);
  });

  it('opens the panel on input focus with withOpenOn("click+focus")', () => {
    const { fixture, combobox, input } = setupOpenOn([
      provideSelectConfig(withOpenOn('click+focus')),
    ]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(combobox.panelOpen()).toBe(true);
  });

  it('post-close focus restore does not reopen the panel under withOpenOn("focus")', async () => {
    const { fixture, combobox, input } = setupOpenOn([
      provideSelectConfig(withOpenOn('focus')),
    ]);
    input.focus();
    flush(fixture);
    expect(combobox.panelOpen()).toBe(true);

    // Focus leaves the input (mouse pick / outside click), panel closes.
    input.blur();
    combobox.close();
    flush(fixture);
    // Run the lifecycle emitter's queueMicrotask focus restore.
    await Promise.resolve();
    flush(fixture);

    // Restore happened, but the programmatic focus must not reopen.
    expect(document.activeElement).toBe(input);
    expect(combobox.panelOpen()).toBe(false);

    // A real user focus afterwards still opens.
    input.blur();
    flush(fixture);
    input.focus();
    flush(fixture);
    expect(combobox.panelOpen()).toBe(true);
  });

  it('Ctrl+PageDown on the input passes through untouched (shared page-jump guard)', () => {
    const { fixture, combobox, input } = setupOpenOn([]);
    // Unmodified PageDown opens the panel via handlePageJumpKey; the
    // modified combo must stay a browser tab switch.
    const ev = new KeyboardEvent('keydown', {
      key: 'PageDown',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(ev);
    flush(fixture);
    expect(combobox.panelOpen()).toBe(false);
    expect(ev.defaultPrevented).toBe(false);
  });
});

describe('CngxCombobox - PageUp/PageDown through CNGX_FLAT_NAV_STRATEGY', () => {
  @Component({
    template: `<cngx-combobox [label]="'Letter'" [options]="options" />`,
    imports: [CngxCombobox],
  })
  class PageJumpHost {
    readonly options = [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Bravo' },
      { value: 'c', label: 'Charlie' },
    ];
  }

  function pageDown(providers: unknown[]): number {
    TestBed.configureTestingModule({ imports: [PageJumpHost], providers: providers as never[] });
    const fixture = TestBed.createComponent(PageJumpHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector('.cngx-combobox__input') as HTMLInputElement;
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    const listbox = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox);
    return listbox.ad.activeIndex();
  }

  it('jumps by the default ten-option step to the last option', () => {
    expect(pageDown([])).toBe(2);
  });

  it('takes the target from a provided strategy', () => {
    const onPageJump = vi.fn(() => ({ kind: 'highlight' as const, index: 1 }));
    const strategy = { ...createDefaultFlatNavStrategy(), onPageJump };
    expect(pageDown([{ provide: CNGX_FLAT_NAV_STRATEGY, useValue: strategy }])).toBe(1);
    expect(onPageJump).toHaveBeenCalledOnce();
  });

  it('honours a custom page step', () => {
    const strategy = createDefaultFlatNavStrategy({ pageStep: 1 });
    expect(pageDown([{ provide: CNGX_FLAT_NAV_STRATEGY, useValue: strategy }])).toBe(1);
  });
});

// ── closeOnSelect: the dispatcher closes, pointer and key picks alike ──

@Component({
  template: `
    <cngx-combobox
      [label]="'Farbe'"
      [options]="options"
      [closeOnSelect]="closeOnSelect()"
      [commitAction]="commitAction()"
      [commitMode]="'pessimistic'"
      [(values)]="values"
    />
  `,
  imports: [CngxCombobox],
})
class CloseOnSelectHost {
  readonly options = OPTIONS;
  readonly values = signal<string[]>([]);
  readonly closeOnSelect = signal(true);
  pending: Subject<string[] | undefined> | null = null;
  private readonly pessimisticAction: CngxSelectCommitAction<string[]> = () => {
    this.pending = new Subject<string[] | undefined>();
    return this.pending.asObservable() as Observable<string[] | undefined>;
  };
  readonly commitAction = signal<CngxSelectCommitAction<string[]> | null>(null);
  useCommitAction(): void {
    this.commitAction.set(this.pessimisticAction);
  }
}

@Component({
  template: `
    <cngx-form-field [field]="field">
      <cngx-combobox [label]="'Farbe'" [options]="options" [closeOnSelect]="true" />
    </cngx-form-field>
  `,
  imports: [CngxFormField, CngxCombobox],
})
class ReadonlyCloseOnSelectHost {
  readonly options = OPTIONS;
  readonly field = createMockField<string[]>({ name: 'farbe', readonly: true, value: [] })
    .accessor;
}

describe('CngxCombobox - closeOnSelect', () => {
  const roots: HTMLElement[] = [];
  afterEach(() => roots.splice(0).forEach((el) => el.remove()));

  function setup<H>(type: new () => H): {
    fixture: ReturnType<typeof TestBed.createComponent<H>>;
    combo: CngxCombobox<string>;
    input: HTMLInputElement;
    optionAt: (idx: number) => HTMLElement;
  } {
    const fixture = TestBed.createComponent(type);
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    roots.push(root);
    fixture.detectChanges();
    flush(fixture);
    const comboDe = fixture.debugElement.query(By.directive(CngxCombobox));
    const input = comboDe.nativeElement.querySelector('.cngx-combobox__input') as HTMLInputElement;
    return {
      fixture,
      combo: comboDe.componentInstance as CngxCombobox<string>,
      input,
      optionAt: (idx) => comboDe.nativeElement.querySelectorAll('[cngxOption]')[idx] as HTMLElement,
    };
  }

  function openFromInput(fixture: { detectChanges: () => void }, input: HTMLInputElement): void {
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    flush(fixture);
  }

  it('a pointer pick closes the panel and leaves focus on the input', () => {
    const { fixture, combo, input, optionAt } = setup(CloseOnSelectHost);
    openFromInput(fixture, input);
    expect(combo.panelOpen()).toBe(true);

    optionAt(0).click();
    flush(fixture);

    expect(fixture.componentInstance.values()).toEqual(['red']);
    expect(combo.panelOpen()).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it('an Enter pick closes the panel and leaves focus on the input', () => {
    const { fixture, combo, input } = setup(CloseOnSelectHost);
    openFromInput(fixture, input);
    expect(combo.panelOpen()).toBe(true);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flush(fixture);

    expect(fixture.componentInstance.values()).toEqual(['red']);
    expect(combo.panelOpen()).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it('keeps the panel open on a pick by default', () => {
    const { fixture, combo, input, optionAt } = setup(CloseOnSelectHost);
    fixture.componentInstance.closeOnSelect.set(false);
    flush(fixture);
    openFromInput(fixture, input);

    optionAt(0).click();
    flush(fixture);

    expect(fixture.componentInstance.values()).toEqual(['red']);
    expect(combo.panelOpen()).toBe(true);
  });

  it('keeps the panel open while a pessimistic commit is pending, on both paths', () => {
    const { fixture, combo, input, optionAt } = setup(CloseOnSelectHost);
    fixture.componentInstance.useCommitAction();
    flush(fixture);
    openFromInput(fixture, input);

    optionAt(0).click();
    flush(fixture);
    expect(combo.isCommitting()).toBe(true);
    expect(combo.panelOpen()).toBe(true);

    fixture.componentInstance.pending!.next(['red']);
    fixture.componentInstance.pending!.complete();
    flush(fixture);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flush(fixture);
    expect(combo.isCommitting()).toBe(true);
    expect(combo.panelOpen()).toBe(true);
  });

  it('keeps the panel open when a readonly field drops the pick', () => {
    const { fixture, combo, optionAt } = setup(ReadonlyCloseOnSelectHost);
    combo.open();
    flush(fixture);
    expect(combo.panelOpen()).toBe(true);

    optionAt(0).click();
    flush(fixture);

    expect(combo.values()).toEqual([]);
    expect(combo.panelOpen()).toBe(true);
  });
});

describeCommitControllerCascade('CngxCombobox');

describeFieldSkinHost('CngxCombobox', CngxCombobox, 'cngx-combobox', () =>
  createMockField({ name: 'pick' }).accessor,
);

describeFieldAriaHost('CngxCombobox', CngxCombobox, 'cngx-combobox', {
  ctx: () => ({
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  }),
  inputs: '[options]="ctx[\'options\']"',
  initial: [],
  userWrite: (cmp) => (cmp as CngxCombobox<string>).values.set(['a']),
});

describeMobileSheet('CngxCombobox', CngxCombobox, 'cngx-combobox', {
  inputs: '[options]="options"',
  optionSelector: '[cngxOption]',
  fill: 'fullscreen',
  showDone: true,
  showInput: true,
  makeField: () => {
    const { accessor, ref } = createMockField<string[]>({ name: 'pick', value: [] });
    return { accessor, touched: () => ref.touched() };
  },
});

describeSelectBehaviourHost('CngxCombobox', CngxCombobox, 'cngx-combobox', {
  inputs: '[options]="options"',
  optionSelector: '[cngxOption]',
  readValue: (cmp) => (cmp as { values: () => unknown }).values(),
});

// ── chipOverflow 'truncate' on a fine pointer: hidden values stay reachable ──

const TRUNCATE_OPTIONS = ['A', 'B', 'C', 'D', 'E'].map((label) => ({
  value: label.toLowerCase(),
  label,
}));

@Component({
  template: `
    <cngx-combobox
      [label]="'Letters'"
      [options]="options"
      [(values)]="values"
      chipOverflow="truncate"
      [maxVisibleChips]="3"
    />
  `,
  imports: [CngxCombobox],
})
class TruncateHost {
  readonly options = TRUNCATE_OPTIONS;
  readonly values = signal<string[]>(['a', 'b', 'c', 'd', 'e']);
}

describe('CngxCombobox - truncated chips stay reachable for AT', () => {
  function describedTexts(el: HTMLElement): string[] {
    const input = el.querySelector('input[role="combobox"]')!;
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    return ids.map((id) =>
      stripBidiIsolates(el.querySelector(`[id="${id}"]`)?.textContent?.trim() ?? ''),
    );
  }

  it('describes the input with the whole selection while the +N badge hides values', () => {
    const fixture = TestBed.createComponent(TruncateHost);
    flush(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('cngx-chip').length).toBe(3);
    expect(el.querySelector('.cngx-select__chip-overflow-badge')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(describedTexts(el)).toContain('5 selected: A, B, C, D, and E');
  });

  it('drops the description once nothing is hidden', () => {
    const fixture = TestBed.createComponent(TruncateHost);
    fixture.componentInstance.values.set(['a', 'b']);
    flush(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(describedTexts(el).some((t) => t.includes('selected:'))).toBe(false);
  });
});

@Component({
  template: `
    <cngx-combobox
      [label]="'Recipients'"
      [options]="options"
      [values]="values"
      chipOverflow="fit"
    >
      <span *cngxComboboxChip="let opt" class="fit-projected-chip">{{ opt.label }}</span>
      <span *cngxSelectChipOverflow="let count" class="fit-projected-badge">+{{ count }}</span>
    </cngx-combobox>
  `,
  imports: [CngxCombobox, CngxComboboxChip, CngxSelectChipOverflow],
})
class ChipFitProjectedHostCmp implements ChipFitProjectedHost {
  readonly options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
    { value: 'c', label: 'Charlie' },
    { value: 'd', label: 'Delta' },
    { value: 'e', label: 'Echo' },
  ];
  readonly values = ['a', 'b', 'c', 'd', 'e'];
}

describeChipFit('CngxCombobox', CngxCombobox, {
  projectedHost: ChipFitProjectedHostCmp,
  summaryText: (root) => {
    const id = root.querySelector('input')?.getAttribute('aria-describedby') ?? '';
    return id
      .split(' ')
      .map((ref) => (ref ? (document.getElementById(ref)?.textContent ?? '') : ''))
      .join(' ');
  },
});
