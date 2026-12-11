import { Component, signal, viewChildren } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActiveDescendantItem } from '@cngx/common/a11y';

import { CngxListboxSearch, type ListboxMatchFn } from './listbox-search.directive';
import { CngxListbox } from './listbox.directive';
import { CngxOption } from './option.directive';

interface Fruit {
  value: string;
  label: string;
  disabled?: boolean;
}

@Component({
  template: `
    <div
      cngxListbox
      [label]="label()"
      [multiple]="multiple()"
      [value]="valueIn()"
      [selectedValues]="selectedIn()"
      [disabled]="disabledIn()"
      [readonly]="readonlyIn()"
      (valueChange)="lastValue.set($any($event))"
      (selectedValuesChange)="lastSelected.set($any($event))"
      (activated)="activations.set(activations() + 1)"
      tabindex="0"
      #lb="cngxListbox"
    >
      @for (f of fruits(); track f.label) {
        <div cngxOption [value]="f.value" [label]="f.label" [disabled]="f.disabled ?? false">
          {{ f.label }}
        </div>
      }
    </div>
  `,
  imports: [CngxListbox, CngxOption],
})
class ListboxHost {
  readonly label = signal('Fruit selection');
  readonly multiple = signal(false);
  readonly valueIn = signal<string | undefined>(undefined);
  readonly selectedIn = signal<string[]>([]);
  readonly disabledIn = signal(false);
  readonly readonlyIn = signal(false);
  readonly fruits = signal<Fruit[]>([
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Cherry' },
    { value: 'd', label: 'Date', disabled: true },
  ]);
  readonly lastValue = signal<string | null>(null);
  readonly lastSelected = signal<string[] | null>(null);
  readonly activations = signal(0);
}

describe('CngxListbox', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ListboxHost] });
  });

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<ListboxHost>>;
    listbox: CngxListbox;
    hostEl: HTMLElement;
  } {
    const fixture = TestBed.createComponent(ListboxHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.directive(CngxListbox));
    return {
      fixture,
      listbox: el.injector.get(CngxListbox),
      hostEl: el.nativeElement as HTMLElement,
    };
  }

  it('sets role="listbox" and aria-label on host', () => {
    const { hostEl } = setup();
    expect(hostEl.getAttribute('role')).toBe('listbox');
    expect(hostEl.getAttribute('aria-label')).toBe('Fruit selection');
  });

  it('does not set aria-multiselectable in single mode', () => {
    const { hostEl } = setup();
    expect(hostEl.getAttribute('aria-multiselectable')).toBeNull();
  });

  it('sets aria-multiselectable="true" in multi mode', () => {
    const { fixture, hostEl } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(hostEl.getAttribute('aria-multiselectable')).toBe('true');
  });

  it('collects options via contentChildren', () => {
    const { listbox } = setup();
    expect(listbox.options()).toHaveLength(4);
  });

  it('re-exposes activated on the host and fires it even when the value does not change', () => {
    const { fixture } = setup();
    const options = fixture.nativeElement.querySelectorAll('[cngxOption]');
    options[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.activations()).toBe(1);
    expect(fixture.componentInstance.lastValue()).toBe('b');

    // Re-picking the selected option: valueChange stays silent, activated fires.
    options[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.activations()).toBe(2);
  });

  it('select() in single mode emits valueChange and flags the option', () => {
    const { fixture, listbox } = setup();
    listbox.select('b');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selected()).toEqual(['b']);
    expect(fixture.componentInstance.lastValue()).toBe('b');
  });

  it('select() in single mode replaces previous value', () => {
    const { fixture, listbox } = setup();
    listbox.select('a');
    listbox.select('b');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selected()).toEqual(['b']);
    expect(fixture.componentInstance.lastValue()).toBe('b');
  });

  it('select() in multi mode adds to selection', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.select('a');
    listbox.select('b');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selected().sort()).toEqual(['a', 'b']);
    expect(fixture.componentInstance.lastSelected()?.sort()).toEqual(['a', 'b']);
  });

  it('deselect() removes a value in multi mode', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.select('a');
    listbox.select('b');
    listbox.deselect('a');
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual(['b']);
  });

  it('toggle() flips a value', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.toggle('a');
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual(['a']);
    listbox.toggle('a');
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual([]);
  });

  it('clear() wipes selection', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.select('a');
    listbox.select('b');
    listbox.clear();
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual([]);
  });

  it('selectAll() in multi mode selects all non-disabled options', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.selectAll();
    TestBed.flushEffects();
    expect(listbox.selected().sort()).toEqual(['a', 'b', 'c']);
    expect(listbox.isAllSelected()).toBe(true);
  });

  it('selectAll() keeps disabled and unrendered selections', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.componentInstance.selectedIn.set(['d', 'z']);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.selectAll();
    TestBed.flushEffects();
    expect(listbox.selected().sort()).toEqual(['a', 'b', 'c', 'd', 'z']);
  });

  it('selectAll() from a partial selection keeps it and adds the rest', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.componentInstance.selectedIn.set(['b']);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.selectAll();
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual(['b', 'a', 'c']);
  });

  it('selectAll() adds a value shared by two enabled options once', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.componentInstance.fruits.set([
      { value: 'a', label: 'Apple' },
      { value: 'a', label: 'Apple again' },
    ]);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.selectAll();
    TestBed.flushEffects();
    expect(listbox.selected()).toEqual(['a']);
  });

  it('selectedLabels returns labels in the same order as selected', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.multiple.set(true);
    fixture.detectChanges();
    TestBed.flushEffects();
    listbox.select('b');
    listbox.select('c');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selectedLabels().sort()).toEqual(['Banana', 'Cherry']);
  });

  it('value input seeds selection (uncontrolled fallback)', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.valueIn.set('c');
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selected()).toEqual(['c']);
    expect(listbox.isSelected('c')).toBe(true);
  });

  it('activating an option via AD toggles or sets selection', () => {
    const { fixture, listbox } = setup();
    const adHost = fixture.debugElement.query(By.directive(CngxListbox)).nativeElement as HTMLElement;
    adHost.focus();
    // Activation triggers via Enter
    adHost.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    TestBed.flushEffects();
    fixture.detectChanges();
    adHost.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(listbox.selected()).toEqual(['a']);
  });

  it('reflects disabled and readonly as aria-disabled / aria-readonly on the host', () => {
    const { fixture, hostEl } = setup();
    expect(hostEl.getAttribute('aria-disabled')).toBeNull();
    expect(hostEl.getAttribute('aria-readonly')).toBeNull();

    fixture.componentInstance.disabledIn.set(true);
    fixture.componentInstance.readonlyIn.set(true);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(hostEl.getAttribute('aria-disabled')).toBe('true');
    expect(hostEl.getAttribute('aria-readonly')).toBe('true');
  });

  for (const flag of ['disabledIn', 'readonlyIn'] as const) {
    it(`refuses every selection write while ${flag === 'disabledIn' ? 'disabled' : 'readonly'}`, () => {
      const { fixture, listbox } = setup();
      fixture.componentInstance.multiple.set(true);
      fixture.componentInstance.selectedIn.set(['a']);
      fixture.componentInstance[flag].set(true);
      TestBed.flushEffects();
      fixture.detectChanges();

      listbox.select('b');
      listbox.deselect('a');
      listbox.toggle('c');
      listbox.selectAll();
      listbox.clear();
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(listbox.selected()).toEqual(['a']);
      expect(fixture.componentInstance.lastSelected()).toBeNull();
    });

    it(`ignores keyboard activation but keeps navigation while ${flag === 'disabledIn' ? 'disabled' : 'readonly'}`, () => {
      const { fixture, listbox, hostEl } = setup();
      fixture.componentInstance[flag].set(true);
      TestBed.flushEffects();
      fixture.detectChanges();
      const ariaDisabled = () =>
        Array.from(hostEl.querySelectorAll('[role="option"]')).map((o) =>
          o.getAttribute('aria-disabled'),
        );
      // Disabled reaches every option; readonly leaves only the disabled Date.
      expect(ariaDisabled()).toEqual(
        flag === 'disabledIn' ? ['true', 'true', 'true', 'true'] : [null, null, null, 'true'],
      );
      hostEl.focus();
      hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      TestBed.flushEffects();
      fixture.detectChanges();
      const firstActive = hostEl.getAttribute('aria-activedescendant');
      expect(firstActive).not.toBeNull();
      hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(hostEl.getAttribute('aria-activedescendant')).not.toBe(firstActive);

      hostEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(listbox.selected()).toEqual([]);
      expect(fixture.componentInstance.lastValue()).toBeNull();

      fixture.componentInstance[flag].set(false);
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(ariaDisabled()).toEqual([null, null, null, 'true']);
    });
  }

  it('is option reflected via host class + aria-selected after select()', () => {
    const { fixture, listbox } = setup();
    listbox.select('b');
    TestBed.flushEffects();
    fixture.detectChanges();
    const optionEls = fixture.debugElement.queryAll(By.directive(CngxOption));
    const bHost = optionEls[1].nativeElement as HTMLElement;
    expect(bHost.getAttribute('aria-selected')).toBe('true');
    expect(bHost.classList.contains('cngx-option--selected')).toBe(true);
  });
});

interface Row {
  readonly id: number;
}

@Component({
  template: `
    <div cngxListbox [label]="'Rows'" [items]="rows()" [compareWith]="byId" tabindex="0"></div>
  `,
  imports: [CngxListbox],
})
class CompareWithListboxHost {
  readonly byId = (a: Row, b: Row): boolean => a?.id === b?.id;
  readonly rows = signal<ActiveDescendantItem[]>(rowItems());
}

function rowItems(): ActiveDescendantItem[] {
  return [1, 2, 3].map((id) => ({ id: `row-${id}`, value: { id } as Row, label: `Row ${id}` }));
}

describe('CngxListbox - compareWith reaches the active descendant', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CompareWithListboxHost] });
  });

  it('keeps the highlight when the items are re-fetched as new objects', () => {
    const fixture = TestBed.createComponent(CompareWithListboxHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    const lb = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox);
    expect(lb.compareWith()({ id: 1 }, { id: 1 })).toBe(true);
    lb.ad.highlightByIndex(0);
    TestBed.flushEffects();
    fixture.componentInstance.rows.set([...rowItems()].reverse());
    fixture.detectChanges();
    TestBed.flushEffects();
    expect((lb.ad.activeValue() as Row | null)?.id).toBe(1);
    expect(lb.ad.activeIndex()).toBe(2);
  });
});

const OBJ_A = { id: 'a' };
const OBJ_A_COPY = { id: 'a' };

@Component({
  template: `
    <div
      cngxListbox
      [label]="'Values'"
      [multiple]="true"
      [selectedValues]="selected()"
      [compareWith]="compare()"
      tabindex="0"
    >
      @for (v of values; track $index) {
        <div cngxOption [value]="v" [label]="'Value ' + $index">Value {{ $index }}</div>
      }
    </div>
  `,
  imports: [CngxListbox, CngxOption],
})
class SelectionMatchHost {
  readonly values: readonly unknown[] = [0, -0, NaN, OBJ_A, OBJ_A_COPY, 'x'];
  readonly selected = signal<unknown[]>([]);
  readonly compare = signal<(a: unknown, b: unknown) => boolean>(Object.is);
  readonly options = viewChildren(CngxOption);
}

describe('CngxListbox - selection match', () => {
  function marked(selected: unknown[], compare?: (a: unknown, b: unknown) => boolean): boolean[] {
    const fixture = TestBed.createComponent(SelectionMatchHost);
    fixture.componentInstance.selected.set(selected);
    if (compare) {
      fixture.componentInstance.compare.set(compare);
    }
    fixture.detectChanges();
    TestBed.flushEffects();
    return fixture.componentInstance.options().map((o) => o.isSelected());
  }

  it('tells 0 and -0 apart under the default Object.is', () => {
    expect(marked([0])).toEqual([true, false, false, false, false, false]);
    expect(marked([-0])).toEqual([false, true, false, false, false, false]);
  });

  it('matches NaN under the default Object.is', () => {
    expect(marked([NaN])).toEqual([false, false, true, false, false, false]);
  });

  it('matches objects by reference under the default Object.is', () => {
    expect(marked([OBJ_A, 'x'])).toEqual([false, false, false, true, false, true]);
  });

  it('still asks a custom compareWith for every option', () => {
    const byId = vi.fn(
      (a: unknown, b: unknown) =>
        Object.is(a, b) || (a as { id?: string })?.id === (b as { id?: string })?.id,
    );
    expect(marked([OBJ_A], byId)).toEqual([false, false, false, true, true, false]);
    expect(byId).toHaveBeenCalledWith(OBJ_A, OBJ_A_COPY);
  });
});

describe('CngxListbox - server render', () => {
  beforeEach(() => {
    // afterNextRender reads the ngServerMode global, not PLATFORM_ID.
    vi.stubGlobal('ngServerMode', true);
    TestBed.configureTestingModule({ imports: [ListboxHost] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('marks the seeded option selected on the first change detection', () => {
    const fixture = TestBed.createComponent(ListboxHost);
    fixture.componentInstance.valueIn.set('b');
    fixture.detectChanges();
    const banana = fixture.debugElement
      .queryAll(By.directive(CngxOption))
      .find((de) => de.nativeElement.textContent.trim() === 'Banana')!;
    expect(banana.nativeElement.getAttribute('aria-selected')).toBe('true');
  });
});

@Component({
  selector: 'cngx-test-option-panel',
  template: `
    <div cngxOption value="p1">Panel one</div>
    <div cngxOption value="p2">Panel two</div>
  `,
  imports: [CngxOption],
})
class OptionPanel {
  readonly options = viewChildren(CngxOption);
}

@Component({
  template: `
    <div cngxListbox label="Explicit" [explicitOptions]="explicit() ? panel.options() : undefined" tabindex="0">
      <cngx-test-option-panel #panel />
      <div cngxOption value="direct">Direct</div>
    </div>
  `,
  imports: [CngxListbox, CngxOption, OptionPanel],
})
class ExplicitOptionsHost {
  readonly explicit = signal(true);
}

describe('CngxListbox - explicitOptions', () => {
  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<ExplicitOptionsHost>>;
    listbox: CngxListbox<string>;
    optionEl: (value: string) => HTMLElement;
  } {
    const fixture = TestBed.createComponent(ExplicitOptionsHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const listbox = fixture.debugElement
      .query(By.directive(CngxListbox))
      .injector.get(CngxListbox) as CngxListbox<string>;
    const optionEl = (value: string): HTMLElement =>
      fixture.debugElement
        .queryAll(By.directive(CngxOption))
        .find((d) => d.injector.get(CngxOption).value() === value)!.nativeElement as HTMLElement;
    return { fixture, listbox, optionEl };
  }

  it('reads the bound list instead of the content children', () => {
    const { listbox } = setup();
    expect(listbox.options().map((o) => o.value())).toEqual(['p1', 'p2']);
  });

  it('marks an explicit option aria-selected on select()', () => {
    const { fixture, listbox, optionEl } = setup();
    listbox.select('p2');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(optionEl('p2').getAttribute('aria-selected')).toBe('true');
    expect(optionEl('p1').getAttribute('aria-selected')).toBe('false');
  });

  it('falls back to the content children once the list is unbound', () => {
    const { fixture, listbox } = setup();
    fixture.componentInstance.explicit.set(false);
    fixture.detectChanges();
    expect(listbox.options().map((o) => o.value())).toEqual(['direct']);
  });
});

@Component({
  template: `
    <div
      cngxListbox
      label="External"
      [externalActivation]="external()"
      [(value)]="value"
      (valueChange)="changes.set(changes() + 1)"
      (activated)="activations.set(activations() + 1)"
      tabindex="0"
    >
      <div cngxOption value="a">Apple</div>
      <div cngxOption value="b">Banana</div>
    </div>
  `,
  imports: [CngxListbox, CngxOption],
})
class ExternalActivationHost {
  readonly external = signal(true);
  readonly value = signal<string | undefined>('a');
  readonly changes = signal(0);
  readonly activations = signal(0);
}

describe('CngxListbox - externalActivation', () => {
  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<ExternalActivationHost>>;
    listbox: CngxListbox<string>;
    activate: (value: string) => void;
  } {
    const fixture = TestBed.createComponent(ExternalActivationHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const listbox = fixture.debugElement
      .query(By.directive(CngxListbox))
      .injector.get(CngxListbox) as CngxListbox<string>;
    const activate = (value: string): void => {
      listbox.ad.highlightByValue(value);
      listbox.ad.activateCurrent();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    return { fixture, listbox, activate };
  }

  it('emits activated but leaves value and valueChange alone', () => {
    const { fixture, listbox, activate } = setup();
    activate('b');
    const host = fixture.componentInstance;
    expect(host.activations()).toBe(1);
    expect(listbox.value()).toBe('a');
    expect(host.value()).toBe('a');
    expect(host.changes()).toBe(0);
  });

  it('still writes on a programmatic select()', () => {
    const { fixture, listbox } = setup();
    listbox.select('b');
    fixture.detectChanges();
    expect(listbox.value()).toBe('b');
    expect(fixture.componentInstance.value()).toBe('b');
  });

  it('writes on activation again once flipped to false', () => {
    const { fixture, listbox, activate } = setup();
    fixture.componentInstance.external.set(false);
    fixture.detectChanges();
    activate('b');
    expect(listbox.value()).toBe('b');
    expect(fixture.componentInstance.value()).toBe('b');
    expect(fixture.componentInstance.changes()).toBe(1);
  });
});

@Component({
  template: `
    <input cngxListboxSearch [debounceMs]="0" [matchFn]="matchFn" #search="cngxListboxSearch" />
    <div cngxListbox label="Matcher" [cngxSearchRef]="search" tabindex="0">
      @for (f of fruits(); track $index) {
        <div cngxOption [value]="f.value" [label]="f.label" [disabled]="f.disabled ?? false">
          {{ f.label }}
        </div>
      }
    </div>
  `,
  imports: [CngxListbox, CngxOption, CngxListboxSearch],
})
class MatcherHost {
  readonly fruits = signal<Fruit[]>([
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Apricot' },
  ]);
  readonly matchFn = vi.fn<ListboxMatchFn>((item, term) =>
    item.label.toLowerCase().includes(term.toLowerCase()),
  );
}

@Component({
  template: `
    <input cngxListboxSearch [debounceMs]="0" #search="cngxListboxSearch" />
    <div cngxListbox label="Default matcher" [cngxSearchRef]="search" tabindex="0">
      @for (f of fruits; track f.value) {
        <div cngxOption [value]="f.value" [label]="f.label">{{ f.label }}</div>
      }
    </div>
  `,
  imports: [CngxListbox, CngxOption, CngxListboxSearch],
})
class DefaultMatcherHost {
  readonly fruits: Fruit[] = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Apricot' },
  ];
}

describe('CngxListbox - search matcher items', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [MatcherHost, DefaultMatcherHost] });
  });

  function setup(): {
    fixture: ReturnType<typeof TestBed.createComponent<MatcherHost>>;
    listbox: CngxListbox<string>;
    type: (term: string) => void;
    lastItemFor: (value: string) => ActiveDescendantItem | undefined;
  } {
    const fixture = TestBed.createComponent(MatcherHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const listbox = fixture.debugElement
      .query(By.directive(CngxListbox))
      .injector.get(CngxListbox) as CngxListbox<string>;
    const input = fixture.debugElement.query(By.directive(CngxListboxSearch))
      .nativeElement as HTMLInputElement;
    const type = (term: string): void => {
      input.value = term;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(1);
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    const lastItemFor = (value: string): ActiveDescendantItem | undefined =>
      fixture.componentInstance.matchFn.mock.calls
        .map(([item]) => item)
        .filter((item) => item.value === value)
        .at(-1);
    return { fixture, listbox, type, lastItemFor };
  }

  it('hands the matcher the same item per option and keeps the array when the matches hold', () => {
    const { fixture, listbox, type, lastItemFor } = setup();
    type('ap');
    const first = listbox.filteredOptions();
    const appleItem = lastItemFor('a');
    expect(first.map((o) => o.value())).toEqual(['a', 'c']);

    const callsBefore = fixture.componentInstance.matchFn.mock.calls.length;
    type('p');
    const second = listbox.filteredOptions();
    expect(fixture.componentInstance.matchFn.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(lastItemFor('a')).toBe(appleItem);
    expect(second.map((o) => o.value())).toEqual(['a', 'c']);
    // Compared as a boolean: a failing toBe would diff two arrays of directive instances.
    expect(second === first).toBe(true);
  });

  it('hands the matcher a new item once the option label changes', () => {
    const { fixture, listbox, type, lastItemFor } = setup();
    type('ap');
    listbox.filteredOptions();
    const appleItem = lastItemFor('a');

    fixture.componentInstance.fruits.update((list) =>
      list.map((f) => (f.value === 'a' ? { ...f, label: 'Apfel' } : f)),
    );
    fixture.detectChanges();
    const filtered = listbox.filteredOptions();

    const next = lastItemFor('a');
    expect(next).not.toBe(appleItem);
    expect(next?.label).toBe('Apfel');
    expect(filtered.map((o) => o.value())).toEqual(['a', 'c']);
  });

  it('hands the matcher a new item once the option value changes', () => {
    const { fixture, listbox, type, lastItemFor } = setup();
    type('ap');
    listbox.filteredOptions();
    const apple = listbox.options()[0];
    const appleItem = lastItemFor('a');

    fixture.componentInstance.fruits.update((list) =>
      list.map((f) => (f.value === 'a' ? { ...f, value: 'z' } : f)),
    );
    fixture.detectChanges();
    const filtered = listbox.filteredOptions();

    // Same option instance, so the item cache decides, not a re-created option.
    expect(listbox.options()[0] === apple).toBe(true);
    const next = lastItemFor('z');
    expect(next).toBeDefined();
    expect(next).not.toBe(appleItem);
    expect(filtered.map((o) => o.value())).toEqual(['z', 'c']);
  });

  it('hands the matcher a new item once the option disabled state changes', () => {
    const { fixture, listbox, type, lastItemFor } = setup();
    type('ap');
    listbox.filteredOptions();
    const apple = listbox.options()[0];
    const appleItem = lastItemFor('a');

    fixture.componentInstance.fruits.update((list) =>
      list.map((f) => (f.value === 'a' ? { ...f, disabled: true } : f)),
    );
    fixture.detectChanges();
    listbox.filteredOptions();

    expect(listbox.options()[0] === apple).toBe(true);
    const next = lastItemFor('a');
    expect(next).not.toBe(appleItem);
    expect(next?.disabled).toBe(true);
  });

  it('folds each option label once across terms with the default matcher', () => {
    const fixture = TestBed.createComponent(DefaultMatcherHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    const listbox = fixture.debugElement
      .query(By.directive(CngxListbox))
      .injector.get(CngxListbox) as CngxListbox<string>;
    const input = fixture.debugElement.query(By.directive(CngxListboxSearch))
      .nativeElement as HTMLInputElement;
    const type = (term: string): void => {
      input.value = term;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(1);
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    // The fold normalizes the lowercased label, so each label fold shows up as
    // one `normalize` call on that text; term folds run on the term text.
    const folded = new Set(['apple', 'banana', 'apricot']);
    const normalize = vi.spyOn(String.prototype, 'normalize');
    try {
      type('ap');
      expect(listbox.filteredOptions().map((o) => o.value())).toEqual(['a', 'c']);
      type('p');
      expect(listbox.filteredOptions().map((o) => o.value())).toEqual(['a', 'c']);
      const labelFolds = normalize.mock.contexts.filter((ctx) => folded.has(String(ctx)));
      expect(labelFolds.length).toBe(3);
    } finally {
      normalize.mockRestore();
    }
  });
});
