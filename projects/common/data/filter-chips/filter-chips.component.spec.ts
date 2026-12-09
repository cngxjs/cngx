import { Component, OutputEmitterRef, ViewChild, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxChipInGroup } from '@cngx/common/interactive';
import { describe, expect, it, vi } from 'vitest';

import { CngxFilter } from '../filter/filter.directive';
import { CngxFilterChip, CngxFilterChips } from './filter-chips.component';

interface Tag {
  readonly id: string;
  readonly label: string;
}

const TAGS: readonly Tag[] = [
  { id: 'red', label: 'Red' },
  { id: 'green', label: 'Green' },
  { id: 'blue', label: 'Blue' },
];

@Component({
  template: `
    <ng-container [cngxFilter]="null" #filter="cngxFilter">
      @if (mounted()) {
        <cngx-filter-chips
          label="Tags"
          [options]="options"
          [optionLabel]="byLabel"
          [optionValue]="byId"
          [filterRef]="filter"
          filterKey="tags"
        />
      }
    </ng-container>
  `,
  imports: [CngxFilter, CngxFilterChips],
})
class Host {
  readonly options: readonly unknown[] = TAGS;
  readonly byLabel = (t: unknown): string => (t as Tag).label;
  readonly byId = (t: unknown): string => (t as Tag).id;
  mounted = signal(true);
  @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
}

// Filter and strip in one view, no `@if`: the story shape. Here the strip's
// effect cleanup runs after the filter's outputs were destroyed.
@Component({
  template: `
    <ng-container [cngxFilter]="null" #filter="cngxFilter">
      <cngx-filter-chips
        label="Tags"
        [options]="options"
        [optionLabel]="byLabel"
        [optionValue]="byId"
        [filterRef]="filter"
        filterKey="tags"
      />
    </ng-container>
  `,
  imports: [CngxFilter, CngxFilterChips],
})
class SameViewHost {
  readonly options: readonly unknown[] = TAGS;
  readonly byLabel = (t: unknown): string => (t as Tag).label;
  readonly byId = (t: unknown): string => (t as Tag).id;
  @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  // afterNextRender fires registration after the first render
  await fixture.whenStable();
  fixture.detectChanges();
  const bridgeDe = fixture.debugElement.query(By.directive(CngxFilterChips));
  return {
    fixture,
    host: fixture.componentInstance,
    bridge: bridgeDe.injector.get(CngxFilterChips) as CngxFilterChips<unknown, string>,
    filter: fixture.componentInstance.filterRef,
  };
}

describe('CngxFilterChips', () => {
  it('registers exactly one predicate on mount via addPredicate(filterKey, fn)', async () => {
    const { filter } = await setup();
    expect(filter.predicates().has('tags')).toBe(true);
    expect(filter.predicates().size).toBe(1);
  });

  it('empty selectedValues - predicate returns true for every item (no-filter short-circuit)', async () => {
    const { filter } = await setup();
    const pred = filter.predicate();
    expect(pred).not.toBeNull();
    for (const tag of TAGS) {
      expect(pred!(tag)).toBe(true);
    }
  });

  it('selected values - predicate keeps matching items, drops the rest', async () => {
    const { fixture, bridge, filter } = await setup();
    bridge.selectedValues.set(['red', 'blue']);
    fixture.detectChanges();
    const pred = filter.predicate();
    expect(pred).not.toBeNull();
    expect(pred!({ id: 'red', label: 'Red' })).toBe(true);
    expect(pred!({ id: 'green', label: 'Green' })).toBe(false);
    expect(pred!({ id: 'blue', label: 'Blue' })).toBe(true);
  });

  it('toggling chips does NOT re-register the predicate (register-once contract via spy)', async () => {
    const { fixture, bridge, filter } = await setup();
    const addSpy = vi.spyOn(filter, 'addPredicate');
    expect(addSpy).toHaveBeenCalledTimes(0);
    bridge.selectedValues.set(['red']);
    fixture.detectChanges();
    bridge.selectedValues.set(['red', 'green']);
    fixture.detectChanges();
    bridge.selectedValues.set([]);
    fixture.detectChanges();
    bridge.selectedValues.set(['blue']);
    fixture.detectChanges();
    expect(addSpy).toHaveBeenCalledTimes(0);
  });

  it('predicate closure reads selectedValues lazily - pure derivation, not effect-driven', async () => {
    const { fixture, bridge, filter } = await setup();
    const initial = filter.predicate();
    expect(initial).not.toBeNull();
    bridge.selectedValues.set(['red']);
    fixture.detectChanges();
    const afterToggle = filter.predicate();
    // Predicate identity stays - only the closure's read of selectedValues changes.
    expect(afterToggle).toBe(initial);
    expect(afterToggle!({ id: 'green', label: 'Green' })).toBe(false);
    expect(afterToggle!({ id: 'red', label: 'Red' })).toBe(true);
  });

  it('removePredicate is called exactly once on destroy', async () => {
    const { fixture, host, filter } = await setup();
    const removeSpy = vi.spyOn(filter, 'removePredicate');
    host.mounted.set(false);
    fixture.detectChanges();
    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith('tags');
    expect(filter.predicates().has('tags')).toBe(false);
  });

  it('destroying a host that holds filter and strip in one view makes no emit on a destroyed output', async () => {
    const fixture = TestBed.createComponent(SameViewHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const filter = fixture.componentInstance.filterRef;
    expect(filter.predicates().has('tags')).toBe(true);
    const emit = vi.spyOn(OutputEmitterRef.prototype, 'emit');
    fixture.destroy();
    const contexts = [...emit.mock.contexts];
    // Restore before asserting: a failed expect must not leak the prototype spy
    // into later files (isolate: false).
    emit.mockRestore();
    const lateEmits = contexts.filter(
      (ref) => (ref as { readonly destroyed?: boolean }).destroyed === true,
    );
    expect(lateEmits).toHaveLength(0);
    expect(filter.predicates().has('tags')).toBe(false);
  });

  it('unmounting only the strip still emits predicatesChange', async () => {
    const { fixture, host, filter } = await setup();
    const spy = vi.fn();
    filter.predicatesChange.subscribe(spy);
    host.mounted.set(false);
    fixture.detectChanges();
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0][0] as Map<string, unknown>).has('tags')).toBe(false);
  });

  it('re-registers its predicate after filter.clear() wiped the stack', async () => {
    const { fixture, filter } = await setup();
    expect(filter.predicates().has('tags')).toBe(true);
    filter.clear();
    fixture.detectChanges();
    await fixture.whenStable();
    // The chips are still visually selected-capable; UI and predicate stack
    // must not diverge - the eviction watcher restores the registration.
    expect(filter.predicates().has('tags')).toBe(true);
  });

  it('destroy leaves a foreign same-key registration alone (identity guard)', async () => {
    const { fixture, host, filter } = await setup();
    const foreign = (): boolean => true;
    // A second party replaced our registration under the same key.
    filter.addPredicate('tags', foreign);
    host.mounted.set(false);
    fixture.detectChanges();
    expect(filter.predicates().get('tags')).toBe(foreign);
  });

  it('prunes selections whose option vanished from [options]', async () => {
    TestBed.resetTestingModule();
    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            label="Tags"
            [options]="options()"
            [optionLabel]="byLabel"
            [optionValue]="byId"
            [filterRef]="filter"
            filterKey="tags"
          />
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips],
    })
    class ShrinkHost {
      readonly options = signal<readonly unknown[]>(TAGS);
      readonly byLabel = (t: unknown): string => (t as Tag).label;
      readonly byId = (t: unknown): string => (t as Tag).id;
      @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
    }

    const fixture = TestBed.createComponent(ShrinkHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const bridge = fixture.debugElement
      .query(By.directive(CngxFilterChips))
      .injector.get(CngxFilterChips) as CngxFilterChips<unknown, string>;

    bridge.selectedValues.set(['red', 'blue']);
    fixture.detectChanges();

    fixture.componentInstance.options.set(TAGS.filter((t) => (t as Tag).id !== 'blue'));
    fixture.detectChanges();
    await fixture.whenStable();

    // 'blue' has no chip anymore - it must not keep filtering invisibly.
    expect(bridge.selectedValues()).toEqual(['red']);
  });

  it('renders the required label as an aria-hidden visible caption; the inner group keeps the aria name', async () => {
    const { fixture } = await setup();
    const caption = (fixture.nativeElement as HTMLElement).querySelector(
      '.cngx-filter-chips__label',
    ) as HTMLElement;
    expect(caption).not.toBeNull();
    expect(caption.textContent?.trim()).toBe('Tags');
    expect(caption.getAttribute('aria-hidden')).toBe('true');

    // The inner group carries the same string as its accessible name,
    // so the visible caption is hidden from AT to avoid a double announce.
    const groupEl = (fixture.nativeElement as HTMLElement).querySelector(
      'cngx-multi-chip-group',
    ) as HTMLElement;
    expect(groupEl.getAttribute('aria-label')).toBe('Tags');
  });

  it('optionLabel and optionValue functions resolve correctly through the inner chip rendering', async () => {
    const { fixture } = await setup();
    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Red');
    expect(html).toContain('Green');
    expect(html).toContain('Blue');
  });

  it('*cngxFilterChip slot - bridge wraps decoration in cngxChipInGroup; selection works end-to-end', async () => {
    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            label="Tags"
            [options]="options"
            [optionLabel]="byLabel"
            [optionValue]="byId"
            [filterRef]="filter"
            filterKey="tags"
          >
            <ng-template cngxFilterChip let-label="label">
              <span data-test="custom-deco">★ {{ label }}</span>
            </ng-template>
          </cngx-filter-chips>
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips, CngxFilterChip],
    })
    class SlotHost {
      readonly options: readonly unknown[] = TAGS;
      readonly byLabel = (t: unknown): string => (t as Tag).label;
      readonly byId = (t: unknown): string => (t as Tag).id;
      @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
    }

    const fixture = TestBed.createComponent(SlotHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // Decoration projects into the bridge-wrapped chip - both the
    // custom span AND the cngxChipInGroup chip are rendered.
    const customDeco = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-test="custom-deco"]',
    );
    expect(customDeco.length).toBe(TAGS.length);
    expect(customDeco[0].textContent?.trim()).toContain('★ Red');

    const chipEls = fixture.debugElement
      .queryAll(By.directive(CngxChipInGroup))
      .map((d) => d.nativeElement as HTMLElement);
    expect(chipEls.length).toBe(TAGS.length);
    expect(chipEls[0].textContent).toContain('★ Red');

    // Selection flow: click toggles via the bridge-wrapped cngxChipInGroup,
    // propagates into the inner group's selection controller, and the
    // bridge's selectedValues + filter predicate reflect it.
    const bridge = fixture.debugElement
      .query(By.directive(CngxFilterChips))
      .injector.get(CngxFilterChips) as CngxFilterChips<unknown, string>;
    chipEls[0].click();
    fixture.detectChanges();
    expect(bridge.selectedValues()).toEqual(['red']);

    const pred = fixture.componentInstance.filterRef.predicate();
    expect(pred).not.toBeNull();
    expect(pred!(TAGS[0])).toBe(true);
    expect(pred!(TAGS[1])).toBe(false);
  });

  it('forwards form-state (disabled / required / invalid / errorMessageId / orientation) into the inner group', async () => {
    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            #bridge="cngxFilterChips"
            label="Tags"
            [options]="options"
            [optionLabel]="byLabel"
            [optionValue]="byId"
            [filterRef]="filter"
            filterKey="tags"
            [(disabled)]="off"
            [(required)]="req"
            [(invalid)]="bad"
            [errorMessageId]="errId()"
            [orientation]="ori()"
          />
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips],
    })
    class FormStateHost {
      readonly options: readonly unknown[] = TAGS;
      readonly byLabel = (t: unknown): string => (t as Tag).label;
      readonly byId = (t: unknown): string => (t as Tag).id;
      off = signal(false);
      req = signal(false);
      bad = signal(false);
      errId = signal<string | null>(null);
      ori = signal<'horizontal' | 'vertical'>('horizontal');
    }

    const fixture = TestBed.createComponent(FormStateHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const groupEl = (fixture.nativeElement as HTMLElement).querySelector(
      'cngx-multi-chip-group',
    ) as HTMLElement;
    expect(groupEl).not.toBeNull();

    // Initial state - no aria attributes set.
    expect(groupEl.getAttribute('aria-disabled')).toBeNull();
    expect(groupEl.getAttribute('aria-required')).toBeNull();
    expect(groupEl.getAttribute('aria-invalid')).toBeNull();
    expect(groupEl.getAttribute('aria-errormessage')).toBeNull();

    // Drive each input via the host signals; assert ARIA reflects.
    fixture.componentInstance.off.set(true);
    fixture.componentInstance.req.set(true);
    fixture.componentInstance.bad.set(true);
    fixture.componentInstance.errId.set('err-1');
    fixture.detectChanges();

    expect(groupEl.getAttribute('aria-disabled')).toBe('true');
    expect(groupEl.getAttribute('aria-required')).toBe('true');
    expect(groupEl.getAttribute('aria-invalid')).toBe('true');
    expect(groupEl.getAttribute('aria-errormessage')).toBe('err-1');

    // Orientation toggles the inner group's modifier class.
    fixture.componentInstance.ori.set('vertical');
    fixture.detectChanges();
    expect(
      groupEl.classList.contains('cngx-multi-chip-group--horizontal'),
    ).toBe(false);
  });

  it('keyFn - object-valued TValue with stable id survives re-emission with fresh references', async () => {
    interface Tagged {
      readonly id: string;
      readonly label: string;
    }
    interface OptionRow {
      readonly tag: Tagged;
    }
    const initialOptions: readonly OptionRow[] = [
      { tag: { id: 'a', label: 'A' } },
      { tag: { id: 'b', label: 'B' } },
    ];

    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            label="Tagged"
            [options]="options()"
            [optionLabel]="byLabel"
            [optionValue]="byTag"
            [keyFn]="byTagId"
            [filterRef]="filter"
            filterKey="tagged"
          />
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips],
    })
    class ObjHost {
      options = signal<readonly unknown[]>(initialOptions);
      readonly byLabel = (o: unknown): string => (o as OptionRow).tag.label;
      readonly byTag = (o: unknown): unknown => (o as OptionRow).tag;
      readonly byTagId = (t: unknown): string => (t as Tagged).id;
      @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
    }

    const fixture = TestBed.createComponent(ObjHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const bridge = fixture.debugElement
      .query(By.directive(CngxFilterChips))
      .injector.get(CngxFilterChips) as CngxFilterChips<unknown, unknown>;

    // Select the first tag's identity (object value with id 'a').
    bridge.selectedValues.set([initialOptions[0].tag]);
    fixture.detectChanges();

    const filter = fixture.componentInstance.filterRef;
    const pred = filter.predicate();
    expect(pred).not.toBeNull();
    // Refetch with a FRESH OBJECT reference for the same id - Object.is
    // alone would fail; keyFn extracts a stable string key so membership
    // holds across the re-emission.
    const refreshed: OptionRow = { tag: { id: 'a', label: 'A' } };
    expect(refreshed.tag).not.toBe(initialOptions[0].tag);
    expect(pred!(refreshed)).toBe(true);
    // Negative case: the other id is rejected.
    const otherRefreshed: OptionRow = { tag: { id: 'b', label: 'B' } };
    expect(pred!(otherRefreshed)).toBe(false);
  });

  describe('[itemValue] - a filtered list shaped unlike the options', () => {
    interface Role {
      readonly id: string;
      readonly label: string;
    }
    interface Employee {
      readonly name: string;
      readonly roleId: string;
      readonly tags: readonly string[];
    }
    const ROLES: readonly Role[] = [
      { id: 'dev', label: 'Developer' },
      { id: 'ops', label: 'Operations' },
    ];
    const ADA: Employee = { name: 'Ada', roleId: 'dev', tags: ['dev', 'lead'] };
    const BOB: Employee = { name: 'Bob', roleId: 'ops', tags: ['ops'] };
    const CY: Employee = { name: 'Cy', roleId: 'ops', tags: ['dev', 'ops'] };

    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            label="Roles"
            [options]="roles"
            [optionLabel]="byLabel"
            [optionValue]="byId"
            [itemValue]="itemValue"
            [filterRef]="filter"
            filterKey="roles"
          />
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips],
    })
    class ItemValueHost {
      readonly roles: readonly unknown[] = ROLES;
      readonly byLabel = (r: unknown): string => (r as Role).label;
      readonly byId = (r: unknown): string => (r as Role).id;
      itemValue: (e: unknown) => string | readonly string[] = (e) => (e as Employee).roleId;
      @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
    }

    async function mountItemValue(
      itemValue?: (e: unknown) => string | readonly string[],
    ): Promise<{ bridge: CngxFilterChips<unknown, string>; filter: CngxFilter<unknown> }> {
      const fixture = TestBed.createComponent(ItemValueHost);
      if (itemValue) {
        fixture.componentInstance.itemValue = itemValue;
      }
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const bridge = fixture.debugElement
        .query(By.directive(CngxFilterChips))
        .injector.get(CngxFilterChips) as CngxFilterChips<unknown, string>;
      return { bridge, filter: fixture.componentInstance.filterRef };
    }

    it('filters a list shaped unlike the options through [itemValue]', async () => {
      const { bridge, filter } = await mountItemValue();
      bridge.selectedValues.set(['dev']);

      const pred = filter.predicate()!;
      expect(pred(ADA)).toBe(true);
      expect(pred(BOB)).toBe(false);
      expect(pred(CY)).toBe(false);
    });

    it('matches any-of when itemValue returns an array', async () => {
      const { bridge, filter } = await mountItemValue((e) => (e as Employee).tags);
      bridge.selectedValues.set(['dev']);

      const pred = filter.predicate()!;
      expect(pred(ADA)).toBe(true);
      expect(pred(BOB)).toBe(false);
      expect(pred(CY)).toBe(true);
    });
  });

  it('without [itemValue] the predicate uses optionValue', async () => {
    const { fixture, bridge, filter } = await setup();
    bridge.selectedValues.set(['green']);
    fixture.detectChanges();

    const pred = filter.predicate()!;
    expect(pred(TAGS[1])).toBe(true);
    expect(pred(TAGS[0])).toBe(false);
  });

  it('without [itemValue] an array-valued option compares as one value through keyFn', async () => {
    interface Range {
      readonly label: string;
      readonly span: readonly [number, number];
    }
    const RANGES: readonly Range[] = [
      { label: 'Low', span: [0, 10] },
      { label: 'High', span: [10, 20] },
    ];

    @Component({
      template: `
        <ng-container [cngxFilter]="null" #filter="cngxFilter">
          <cngx-filter-chips
            label="Ranges"
            [options]="ranges"
            [optionLabel]="byLabel"
            [optionValue]="bySpan"
            [keyFn]="byKey"
            [filterRef]="filter"
            filterKey="ranges"
          />
        </ng-container>
      `,
      imports: [CngxFilter, CngxFilterChips],
    })
    class RangeHost {
      readonly ranges: readonly unknown[] = RANGES;
      readonly byLabel = (r: unknown): string => (r as Range).label;
      readonly bySpan = (r: unknown): readonly [number, number] => (r as Range).span;
      readonly byKey = (v: unknown): string => (v as readonly number[]).join('-');
      @ViewChild('filter', { static: true }) filterRef!: CngxFilter<unknown>;
    }

    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const bridge = fixture.debugElement
      .query(By.directive(CngxFilterChips))
      .injector.get(CngxFilterChips) as CngxFilterChips<unknown, readonly [number, number]>;
    bridge.selectedValues.set([[0, 10]]);
    fixture.detectChanges();

    const pred = fixture.componentInstance.filterRef.predicate()!;
    expect(pred({ label: 'Low copy', span: [0, 10] })).toBe(true);
    expect(pred(RANGES[1])).toBe(false);
  });
});
