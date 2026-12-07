import { Component, signal, viewChild, type TemplateRef, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CngxFormField } from '@cngx/forms/field';
import { CNGX_ICON_X } from '@cngx/utils';
import { createMockField, type MockFieldRef } from '@cngx/forms/field/testing';

import { describeCommitControllerCascade } from '../shared/__test-helpers/commit-controller-cascade';
import { describeFieldSkinHost } from '../shared/__test-helpers/field-skin-host';
import { describeFieldAriaHost } from '../shared/__test-helpers/field-aria-host';
import { describeSelectBehaviourHost } from '../shared/__test-helpers/select-behaviour-host';
import { describeMobileSheet } from '../shared/__test-helpers/mobile-sheet';
import { CngxTypeahead } from './typeahead.component';
import type { CngxSelectOptionsInput } from '../shared/option.model';
import type { CngxSelectCommitAction } from '../shared/commit-action.types';
import {
  provideSelectConfig,
  withOpenOn,
  withSearchDebounce,
  withTypeaheadDebounce,
} from '../shared/config';
import { CngxSelectInputPrefix, CngxSelectInputSuffix } from '../shared/template-slots';
import { describePickCloseTiming } from '../shared/__test-helpers/pick-close-timing';

type User = { readonly id: number; readonly name: string };

const USERS: CngxSelectOptionsInput<User> = [
  { value: { id: 1, name: 'Alice' }, label: 'Alice' },
  { value: { id: 2, name: 'Bob' }, label: 'Bob' },
  { value: { id: 3, name: 'Charlie' }, label: 'Charlie' },
];

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
  TestBed.flushEffects();
}

// ── Standalone host ────────────────────────────────────────────────────

@Component({
  template: `
    <cngx-typeahead
      [label]="label"
      [options]="options"
      [compareWith]="compareWith"
      [displayWith]="displayWith"
      [clearOnBlur]="clearOnBlur"
      [clearable]="clearable"
      [commitAction]="commitAction"
      [commitMode]="commitMode"
      [(value)]="value"
      (selectionChange)="onChange($event)"
      (searchTermChange)="onSearch($event)"
    />
  `,
  imports: [CngxTypeahead],
})
class StandaloneHost {
  readonly label = 'User';
  readonly options = USERS;
  readonly compareWith: (a: User | undefined, b: User | undefined) => boolean = (a, b) =>
    (a?.id ?? NaN) === (b?.id ?? NaN);
  readonly displayWith: (u: User) => string = (u) => u.name;
  readonly clearOnBlur = true;
  readonly clearable = false;
  readonly commitAction: CngxSelectCommitAction<User> | null = null;
  readonly commitMode: 'optimistic' | 'pessimistic' = 'optimistic';
  readonly value = signal<User | undefined>(undefined);
  readonly changeLog: User[] = [];
  readonly searchLog: string[] = [];
  onChange(ev: { value: User | undefined }): void {
    if (ev.value !== undefined) {
      this.changeLog.push(ev.value);
    }
  }
  onSearch(term: string): void {
    this.searchLog.push(term);
  }
}

// ── Form-field host ────────────────────────────────────────────────────

@Component({
  template: `
    <cngx-form-field [field]="field">
      <cngx-typeahead [label]="'Farbe'" [options]="options" [displayWith]="displayWith" />
    </cngx-form-field>
  `,
  imports: [CngxFormField, CngxTypeahead],
})
class FieldHost {
  readonly options: CngxSelectOptionsInput<string> = [
    { value: 'red', label: 'Red' },
    { value: 'green', label: 'Green' },
    { value: 'blue', label: 'Blue' },
  ];
  readonly displayWith = (s: string): string => s.toUpperCase();
  readonly _mock = createMockField<string>({ name: 'color', value: 'red' });
  readonly field = this._mock.accessor;
  readonly ref: MockFieldRef<string> = this._mock.ref;
}

// ── Tests ──────────────────────────────────────────────────────────────

describe('CngxTypeahead - standalone', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StandaloneHost] });
  });

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<StandaloneHost>>;
    host: StandaloneHost;
    typeahead: CngxTypeahead<User>;
    input: HTMLInputElement;
  } {
    const fixture = TestBed.createComponent(StandaloneHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<User>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    return { fixture, host: fixture.componentInstance, typeahead, input };
  }

  it('renders an <input role="combobox" aria-autocomplete="list">', () => {
    const { input } = setup();
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
  });

  it('renders aria-expanded=false initially', () => {
    const { input } = setup();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('is empty() and value() is undefined initially', () => {
    const { typeahead } = setup();
    expect(typeahead.value()).toBeUndefined();
    expect(typeahead.empty()).toBe(true);
  });

  it('setting value writes displayWith(value) into the input on next render', async () => {
    const { fixture, host, input } = setup();
    host.value.set({ id: 2, name: 'Bob' });
    flush(fixture);
    expect(input.value).toBe('Bob');
  });

  it('setting value to undefined clears the input', () => {
    const { fixture, host, input } = setup();
    host.value.set({ id: 2, name: 'Bob' });
    flush(fixture);
    expect(input.value).toBe('Bob');
    host.value.set(undefined);
    flush(fixture);
    expect(input.value).toBe('');
  });

  it('panelOpen flips true when open() is called', () => {
    const { fixture, typeahead } = setup();
    expect(typeahead.panelOpen()).toBe(false);
    typeahead.open();
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
  });

  it('toggle() cycles panel state', () => {
    const { fixture, typeahead } = setup();
    typeahead.toggle();
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
    typeahead.toggle();
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(false);
  });

  it('close() hides the panel', () => {
    const { fixture, typeahead } = setup();
    typeahead.open();
    flush(fixture);
    typeahead.close();
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(false);
  });

  it('exposes aria-activedescendant on the input only while the panel is open', () => {
    const { fixture, typeahead, input } = setup();
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
    const activeId = input.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(document.getElementById(activeId!)).not.toBeNull();

    typeahead.close();
    flush(fixture);
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('focus() moves DOM focus onto the input', () => {
    const { typeahead, input } = setup();
    typeahead.focus();
    expect(document.activeElement).toBe(input);
  });

  it('selected computed resolves the current value against the option list', () => {
    const { fixture, host, typeahead } = setup();
    expect(typeahead.selected()).toBeNull();
    host.value.set({ id: 3, name: 'Charlie' });
    flush(fixture);
    expect(typeahead.selected()?.label).toBe('Charlie');
  });

  it('errorState is false without a form-field presenter', () => {
    const { typeahead } = setup();
    expect(typeahead.errorState()).toBe(false);
  });

  it('selectionChange clearCallback emits previousValue = prior value', () => {
    const { fixture, host, typeahead } = setup();
    host.value.set({ id: 2, name: 'Bob' });
    flush(fixture);
    const events: Array<{
      value: { name: string } | undefined;
      previousValue?: { name: string } | undefined;
    }> = [];
    typeahead.selectionChange.subscribe((e) =>
      events.push({ value: e.value, previousValue: e.previousValue }),
    );
    (typeahead as unknown as { clearCallback: () => void }).clearCallback();
    flush(fixture);
    expect(events.at(-1)?.value).toBeUndefined();
    expect(events.at(-1)?.previousValue?.name).toBe('Bob');
  });
});

// ── Clear through the commit action ─────────────────────────────────────

describe('CngxTypeahead - clear with a commit action', () => {
  @Component({
    template: `
      <cngx-typeahead
        [label]="'Colour'"
        [options]="options"
        [clearable]="true"
        [commitAction]="commitAction"
        [(value)]="value"
        (cleared)="clearedCount = clearedCount + 1"
      />
    `,
    imports: [CngxTypeahead],
  })
  class ClearCommitHost {
    readonly options: CngxSelectOptionsInput<string> = [
      { value: 'red', label: 'Red' },
      { value: 'green', label: 'Green' },
    ];
    readonly value = signal<string | undefined>('red');
    readonly intents: (string | undefined)[] = [];
    readonly pendings: Subject<string | undefined>[] = [];
    clearedCount = 0;
    readonly commitAction: CngxSelectCommitAction<string> = (intended) => {
      this.intents.push(intended);
      const subject = new Subject<string | undefined>();
      this.pendings.push(subject);
      return subject.asObservable();
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ClearCommitHost] });
  });

  function setup() {
    const fixture = TestBed.createComponent(ClearCommitHost);
    fixture.detectChanges();
    flush(fixture);
    const clear = () => {
      (fixture.nativeElement.querySelector('.cngx-select__clear-target') as HTMLElement).click();
      flush(fixture);
    };
    return { fixture, host: fixture.componentInstance, clear };
  }

  it('sends undefined to the action and emits cleared only on success', () => {
    const { fixture, host, clear } = setup();
    clear();
    expect(host.intents).toEqual([undefined]);
    expect(host.value()).toBeUndefined();
    expect(host.clearedCount).toBe(0);

    host.pendings[0].next(undefined);
    host.pendings[0].complete();
    flush(fixture);

    expect(host.clearedCount).toBe(1);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');
  });

  it('a failed clear restores the value and the input text', () => {
    const { fixture, host, clear } = setup();
    clear();
    host.pendings[0].error(new Error('server down'));
    flush(fixture);

    expect(host.value()).toBe('red');
    expect(host.clearedCount).toBe(0);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('Red');
  });
});

// ── Form-field integration ─────────────────────────────────────────────

describe('CngxTypeahead - form-field integration', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [FieldHost] });
  });

  it('syncs initial field value into the typeahead', () => {
    const fixture = TestBed.createComponent(FieldHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    expect(typeahead.value()).toBe('red');
  });

  it('displays displayWith(value) in the input (upper-cased via custom formatter)', () => {
    const fixture = TestBed.createComponent(FieldHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    expect(input.value).toBe('RED');
  });

  it('external field mutation reflects in the typeahead value + input text', () => {
    const fixture = TestBed.createComponent(FieldHost);
    flush(fixture);
    fixture.componentInstance.ref.value.set('green');
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    expect(typeahead.value()).toBe('green');
    expect(input.value).toBe('GREEN');
  });
});

// ── clearOnBlur ────────────────────────────────────────────────────────

describe('CngxTypeahead - clearOnBlur', () => {
  @Component({
    template: `
      <cngx-typeahead
        [options]="options"
        [displayWith]="displayWith"
        [clearOnBlur]="clearOnBlur()"
        [(value)]="value"
      />
    `,
    imports: [CngxTypeahead],
  })
  class ClearOnBlurHost {
    readonly options = USERS;
    readonly displayWith = (u: User): string => u.name;
    readonly clearOnBlur: WritableSignal<boolean> = signal(true);
    readonly value = signal<User | undefined>({ id: 1, name: 'Alice' });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ClearOnBlurHost] });
  });

  it('on blur with stray text, clearOnBlur=true restores displayWith(value)', () => {
    const fixture = TestBed.createComponent(ClearOnBlurHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    expect(input.value).toBe('Alice');
    // User types stray text without picking an option.
    input.value = 'zzz-stray';
    input.focus();
    input.blur();
    flush(fixture);
    expect(input.value).toBe('Alice');
  });
});

// ── Config cascade - searchDebounceMs honors searchDebounceMs ─

describe('CngxTypeahead - searchDebounceMs config integration', () => {
  @Component({
    template: `<cngx-typeahead [options]="options" />`,
    imports: [CngxTypeahead],
  })
  class ConfigHost {
    readonly options: CngxSelectOptionsInput<string> = [{ value: 'a', label: 'A' }];
  }

  it('default searchDebounceMs is pulled from CNGX_SELECT_CONFIG (300ms when unset)', () => {
    TestBed.configureTestingModule({ imports: [ConfigHost] });
    const fixture = TestBed.createComponent(ConfigHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    expect(typeahead.searchDebounceMs()).toBe(300);
  });

  it('app-scope provideSelectConfig(withSearchDebounce(ms)) overrides the default', () => {
    TestBed.configureTestingModule({
      imports: [ConfigHost],
      providers: [provideSelectConfig(withSearchDebounce(500))],
    });
    const fixture = TestBed.createComponent(ConfigHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    expect(typeahead.searchDebounceMs()).toBe(500);
  });

  it('withTypeaheadDebounce no longer moves the search debounce', () => {
    TestBed.configureTestingModule({
      imports: [ConfigHost],
      providers: [provideSelectConfig(withTypeaheadDebounce(500))],
    });
    const fixture = TestBed.createComponent(ConfigHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    expect(typeahead.searchDebounceMs()).toBe(300);
  });
});

describe('CngxTypeahead - openOn config integration', () => {
  @Component({
    template: `<cngx-typeahead [options]="options" />`,
    imports: [CngxTypeahead],
  })
  class OpenOnHost {
    readonly options: CngxSelectOptionsInput<string> = [{ value: 'a', label: 'A' }];
  }

  function setupOpenOn(providers: unknown[]): {
    fixture: ReturnType<typeof TestBed.createComponent<OpenOnHost>>;
    typeahead: CngxTypeahead<string>;
    input: HTMLInputElement;
  } {
    TestBed.configureTestingModule({ imports: [OpenOnHost], providers: providers as never[] });
    const fixture = TestBed.createComponent(OpenOnHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    return { fixture, typeahead, input };
  }

  it('keeps the panel closed on input focus under the default click strategy', () => {
    const { fixture, typeahead, input } = setupOpenOn([]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(false);
  });

  it('opens the panel on input focus with withOpenOn("focus")', () => {
    const { fixture, typeahead, input } = setupOpenOn([provideSelectConfig(withOpenOn('focus'))]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
  });

  it('opens the panel on input focus with withOpenOn("click+focus")', () => {
    const { fixture, typeahead, input } = setupOpenOn([
      provideSelectConfig(withOpenOn('click+focus')),
    ]);
    input.dispatchEvent(new Event('focus'));
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
  });
});

describe('CngxTypeahead - focus moves into the sheet inside the opening call', () => {
  @Component({
    template: `<cngx-typeahead [options]="options" presentation="fullscreen" />`,
    imports: [CngxTypeahead],
  })
  class SheetFocusHost {
    readonly options: CngxSelectOptionsInput<string> = [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta' },
    ];
  }

  function setupSheet(providers: unknown[]) {
    TestBed.configureTestingModule({ imports: [SheetFocusHost], providers: providers as never[] });
    const fixture = TestBed.createComponent(SheetFocusHost);
    flush(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    const input = el.querySelector('input.cngx-typeahead__input') as HTMLInputElement;
    const headerInput = el.querySelector('.cngx-select-sheet-header__input') as HTMLInputElement;
    return { fixture, typeahead, input, headerInput };
  }

  it('openOn focus: the header input holds focus when the focus handler returns', () => {
    const { typeahead, input, headerInput } = setupSheet([
      provideSelectConfig(withOpenOn('focus')),
    ]);
    input.focus();
    input.dispatchEvent(new Event('focus'));
    expect(typeahead.panelOpen()).toBe(true);
    expect(document.activeElement).toBe(headerInput);
  });

  it('typing auto-open: the header input holds focus after the opening effect', () => {
    vi.useFakeTimers();
    const { fixture, typeahead, input, headerInput } = setupSheet([]);
    input.focus();
    input.value = 'a';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(500);
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
    expect(document.activeElement).toBe(headerInput);
  });
});

describe('CngxTypeahead - first search term after a value write', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StandaloneHost] });
  });

  function typeInto(
    fixture: ReturnType<typeof TestBed.createComponent<StandaloneHost>>,
    term: string,
  ): void {
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    input.focus();
    input.value = term;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    flush(fixture);
  }

  it('does not open when the input lost focus before the debounce settled', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(StandaloneHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<unknown>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    input.focus();
    input.value = 'al';
    input.dispatchEvent(new Event('input'));
    input.blur();
    vi.advanceTimersByTime(300);
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(false);

    // Control: with focus kept, the same term does open.
    input.focus();
    input.value = 'bo';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    flush(fixture);
    expect(typeahead.panelOpen()).toBe(true);
  });

  it('emits searchTermChange for the first term typed after an initial value', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(StandaloneHost);
    fixture.componentInstance.value.set({ id: 2, name: 'Bob' });
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    expect(input.value).toBe('Bob');

    typeInto(fixture, 'ber');

    expect(fixture.componentInstance.searchLog.at(-1)).toBe('ber');
  });

  it('emits searchTermChange for the first term typed after an unfocused programmatic write', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(StandaloneHost);
    flush(fixture);
    fixture.componentInstance.value.set({ id: 3, name: 'Charlie' });
    flush(fixture);

    typeInto(fixture, 'ber');

    expect(fixture.componentInstance.searchLog.at(-1)).toBe('ber');
  });
});

// ── Glyph-slot & input-prefix/suffix pattern ────────────────────────────

@Component({
  template: ` <cngx-typeahead [label]="'Letter'" [options]="options" [(value)]="value" /> `,
  imports: [CngxTypeahead],
})
class DefaultCompareHost {
  readonly options: CngxSelectOptionsInput<string> = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
    { value: 'c', label: 'Charlie' },
  ];
  readonly value = signal<string | undefined>('b');
}

describe('CngxTypeahead - selected survives a filtering term', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StandaloneHost, DefaultCompareHost] });
  });

  function typeTerm(
    fixture: { nativeElement: HTMLElement; detectChanges: () => void },
    term: string,
  ): void {
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    input.focus();
    input.value = term;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    flush(fixture);
  }

  it('keeps the selected option while the term hides it (default compareWith)', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(DefaultCompareHost);
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    expect(typeahead.selected()?.label).toBe('Bravo');

    typeTerm(fixture, 'cha');
    const visible = (typeahead as unknown as { flatOptions: () => { value: string }[] })
      .flatOptions()
      .map((o) => o.value);
    expect(visible).not.toContain('b');
    expect(fixture.componentInstance.value()).toBe('b');
    expect(typeahead.selected()?.label).toBe('Bravo');
  });

  it('keeps the selected option while the term hides it (custom compareWith)', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(StandaloneHost);
    fixture.componentInstance.value.set({ id: 2, name: 'Bob' });
    flush(fixture);
    const typeahead = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<User>;
    expect(typeahead.selected()?.label).toBe('Bob');

    typeTerm(fixture, 'cha');
    expect(fixture.componentInstance.value()?.id).toBe(2);
    expect(typeahead.selected()?.label).toBe('Bob');
  });
});

describe('CngxTypeahead - glyph inputs + input prefix/suffix', () => {
  @Component({
    template: `
      <ng-template #myClear><span data-custom="clear">🗑</span></ng-template>
      <ng-template #myCaret><span data-custom="caret">⮟</span></ng-template>
      <cngx-typeahead
        [options]="options"
        [clearable]="true"
        [clearGlyph]="activeClear()"
        [caretGlyph]="activeCaret()"
        [(value)]="value"
      />
    `,
    imports: [CngxTypeahead],
  })
  class GlyphHost {
    readonly options = USERS;
    readonly clearTpl = viewChild.required<TemplateRef<void>>('myClear');
    readonly caretTpl = viewChild.required<TemplateRef<void>>('myCaret');
    readonly activeClear: WritableSignal<TemplateRef<void> | null> = signal(null);
    readonly activeCaret: WritableSignal<TemplateRef<void> | null> = signal(null);
    readonly value: WritableSignal<User | undefined> = signal({ id: 1, name: 'Alice' });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [GlyphHost] });
  });

  it('default clear button renders the built-in clear icon', () => {
    const fixture = TestBed.createComponent(GlyphHost);
    flush(fixture);
    const clearBtn = fixture.nativeElement.querySelector(
      'button.cngx-typeahead__clear',
    ) as HTMLElement;
    const icon = clearBtn.querySelector('svg.cngx-icon-svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.querySelector('path')?.getAttribute('d')).toBe(CNGX_ICON_X.d);
    expect(clearBtn.textContent?.trim()).toBe('');
    expect(clearBtn.querySelector('[data-custom="clear"]')).toBeNull();
  });

  it('[clearGlyph] replaces the built-in clear icon while keeping the button frame + aria-label', () => {
    const fixture = TestBed.createComponent(GlyphHost);
    flush(fixture);
    fixture.componentInstance.activeClear.set(fixture.componentInstance.clearTpl());
    flush(fixture);
    const clearBtn = fixture.nativeElement.querySelector(
      'button.cngx-typeahead__clear',
    ) as HTMLElement;
    expect(clearBtn.querySelector('[data-custom="clear"]')).not.toBeNull();
    expect(clearBtn.textContent?.trim()).toBe('🗑');
    expect(clearBtn.getAttribute('aria-label')).toBe('Reset selection');
  });

  it('[caretGlyph] replaces the built-in ▾ inside the caret span', () => {
    const fixture = TestBed.createComponent(GlyphHost);
    flush(fixture);
    fixture.componentInstance.activeCaret.set(fixture.componentInstance.caretTpl());
    flush(fixture);
    const caret = fixture.nativeElement.querySelector('.cngx-typeahead__caret') as HTMLElement;
    expect(caret.querySelector('[data-custom="caret"]')).not.toBeNull();
  });

  it('resetting glyph input to null restores the built-in glyph', () => {
    const fixture = TestBed.createComponent(GlyphHost);
    flush(fixture);
    fixture.componentInstance.activeClear.set(fixture.componentInstance.clearTpl());
    flush(fixture);
    fixture.componentInstance.activeClear.set(null);
    flush(fixture);
    const clearBtn = fixture.nativeElement.querySelector(
      'button.cngx-typeahead__clear',
    ) as HTMLElement;
    expect(clearBtn.querySelector('[data-custom="clear"]')).toBeNull();
    expect(clearBtn.querySelector('svg.cngx-icon-svg path')?.getAttribute('d')).toBe(CNGX_ICON_X.d);
  });

  @Component({
    template: `
      <cngx-typeahead [options]="options">
        <ng-template cngxSelectInputPrefix let-focused="focused">
          <span data-slot="prefix" [attr.data-focused]="focused">P</span>
        </ng-template>
        <ng-template cngxSelectInputSuffix let-disabled="disabled">
          <span data-slot="suffix" [attr.data-disabled]="disabled">S</span>
        </ng-template>
      </cngx-typeahead>
    `,
    imports: [CngxTypeahead, CngxSelectInputPrefix, CngxSelectInputSuffix],
  })
  class SlotHost {
    readonly options: CngxSelectOptionsInput<User> = USERS;
  }

  it('*cngxSelectInputPrefix / *cngxSelectInputSuffix project around the input with the reactive slot context', () => {
    TestBed.configureTestingModule({ imports: [SlotHost] });
    const fixture = TestBed.createComponent(SlotHost);
    flush(fixture);
    const prefixContent = fixture.nativeElement.querySelector(
      '[data-slot="prefix"]',
    ) as HTMLElement;
    const suffixContent = fixture.nativeElement.querySelector(
      '[data-slot="suffix"]',
    ) as HTMLElement;
    expect(prefixContent).not.toBeNull();
    expect(suffixContent).not.toBeNull();
    expect(prefixContent.textContent).toBe('P');
    expect(suffixContent.textContent).toBe('S');
    // Wrapper spans are direct children of the trigger; the projected
    // templates live inside those spans.
    const prefixWrapper = fixture.nativeElement.querySelector(
      '.cngx-typeahead__prefix',
    ) as HTMLElement;
    const suffixWrapper = fixture.nativeElement.querySelector(
      '.cngx-typeahead__suffix',
    ) as HTMLElement;
    const input = fixture.nativeElement.querySelector('input.cngx-typeahead__input') as HTMLElement;
    const children = Array.from(input.parentElement!.children);
    expect(children.indexOf(prefixWrapper)).toBeLessThan(children.indexOf(input));
    expect(children.indexOf(suffixWrapper)).toBeGreaterThan(children.indexOf(input));
  });
});

describeCommitControllerCascade('CngxTypeahead');

describeFieldSkinHost(
  'CngxTypeahead',
  CngxTypeahead,
  'cngx-typeahead',
  () => createMockField({ name: 'pick' }).accessor,
);

describeFieldAriaHost('CngxTypeahead', CngxTypeahead, 'cngx-typeahead', {
  ctx: () => ({
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  }),
  inputs: '[options]="ctx[\'options\']"',
  initial: null,
  userWrite: (cmp) => (cmp as CngxTypeahead<string>).value.set('a'),
});

// ── Input text from the option label ───────────────────────────────────

describe('CngxTypeahead - input text shows the option label', () => {
  @Component({
    template: `
      <cngx-typeahead
        [label]="'Colour'"
        [options]="options()"
        [displayWith]="format()"
        [clearOnBlur]="clearOnBlur()"
        [(value)]="value"
      />
    `,
    imports: [CngxTypeahead],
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
    const instance = fixture.debugElement.query(By.directive(CngxTypeahead))
      .componentInstance as CngxTypeahead<string>;
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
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

describeMobileSheet('CngxTypeahead', CngxTypeahead, 'cngx-typeahead', {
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

describeSelectBehaviourHost('CngxTypeahead', CngxTypeahead, 'cngx-typeahead', {
  inputs: '[options]="options"',
  optionSelector: '[cngxOption]',
  readValue: (cmp) => (cmp as { value: () => unknown }).value(),
});

describe('CngxTypeahead - placeholder falls back to the label', () => {
  @Component({
    template: `
      <cngx-typeahead [label]="label()" [placeholder]="placeholder()" [options]="options" />
    `,
    imports: [CngxTypeahead],
  })
  class PlaceholderHost {
    readonly options = USERS;
    readonly label = signal('User');
    readonly placeholder = signal('');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PlaceholderHost] });
  });

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<PlaceholderHost>>;
    input: HTMLInputElement;
  } {
    const fixture = TestBed.createComponent(PlaceholderHost);
    flush(fixture);
    const input = fixture.nativeElement.querySelector(
      'input.cngx-typeahead__input',
    ) as HTMLInputElement;
    return { fixture, input };
  }

  it('shows the label as the input placeholder when no placeholder is set', () => {
    const { input } = setup();
    expect(input.placeholder).toBe('User');
  });

  it('shows the placeholder over the label when one is set', () => {
    const { fixture, input } = setup();
    fixture.componentInstance.placeholder.set('Search users');
    flush(fixture);
    expect(input.placeholder).toBe('Search users');
  });
});

describePickCloseTiming('typeahead');
