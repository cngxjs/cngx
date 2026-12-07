import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';

import { CngxActiveDescendant } from '@cngx/common/a11y';

import {
  CNGX_OPTION_FILTER_HOST,
  type CngxOptionFilterHost,
} from './option-filter-host';
import { CngxOption } from './option.directive';

@Component({
  template: `
    <div cngxActiveDescendant tabindex="0">
      <div cngxOption value="a" label="Apple">Apple</div>
      <div cngxOption value="b" label="Banana">Banana</div>
      <div cngxOption value="c" label="Cherry">Cherry</div>
    </div>
  `,
  imports: [CngxActiveDescendant, CngxOption],
  providers: [{ provide: CNGX_OPTION_FILTER_HOST, useExisting: FilterHostHarness }],
})
class FilterHostHarness implements CngxOptionFilterHost {
  readonly searchTerm = signal<string>('');

  matches<T>(_value: T, label: string, term: string): boolean {
    return label.toLowerCase().includes(term.toLowerCase());
  }
}

// A host that keys on the calling option through the optional fourth argument.
@Component({
  template: `
    <div cngxActiveDescendant tabindex="0">
      <div cngxOption value="a" label="Apple">Apple</div>
      <div cngxOption value="b" label="Banana">Banana</div>
    </div>
  `,
  imports: [CngxActiveDescendant, CngxOption],
  providers: [{ provide: CNGX_OPTION_FILTER_HOST, useExisting: OptionAwareHost }],
})
class OptionAwareHost implements CngxOptionFilterHost {
  readonly searchTerm = signal<string>('');
  readonly seen: (CngxOption | undefined)[] = [];

  matches<T>(_value: T, label: string, term: string, option?: CngxOption): boolean {
    this.seen.push(option);
    return label.toLowerCase().includes(term.toLowerCase());
  }
}

function setup(): {
  fixture: ComponentFixture<FilterHostHarness>;
  host: FilterHostHarness;
  optionEls: { el: HTMLElement; opt: CngxOption }[];
} {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(FilterHostHarness);
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
  return {
    fixture,
    host: fixture.componentInstance,
    optionEls: fixture.debugElement
      .queryAll(By.directive(CngxOption))
      .map((d) => ({ el: d.nativeElement as HTMLElement, opt: d.injector.get(CngxOption) })),
  };
}

describe('CNGX_OPTION_FILTER_HOST', () => {
  it('all options visible when no filter host is provided', () => {
    @Component({
      template: `<div cngxActiveDescendant tabindex="0">
        <div cngxOption value="a" label="Apple">Apple</div>
      </div>`,
      imports: [CngxActiveDescendant, CngxOption],
    })
    class HostlessHost {}

    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(HostlessHost);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();

    const optEl = fixture.debugElement.query(By.directive(CngxOption));
    expect(optEl.injector.get(CngxOption).hidden()).toBe(false);
    expect((optEl.nativeElement as HTMLElement).hasAttribute('hidden')).toBe(false);
  });

  it('all options visible when search term is empty', () => {
    const { optionEls } = setup();
    optionEls.forEach(({ el, opt }) => {
      expect(opt.hidden()).toBe(false);
      expect(el.hasAttribute('hidden')).toBe(false);
      expect(el.classList.contains('cngx-option--hidden')).toBe(false);
    });
  });

  it('non-matching options carry [hidden] AND .cngx-option--hidden when filter rejects them', () => {
    const { fixture, host, optionEls } = setup();

    host.searchTerm.set('an');
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(optionEls[0].opt.hidden()).toBe(true);
    expect(optionEls[1].opt.hidden()).toBe(false);
    expect(optionEls[2].opt.hidden()).toBe(true);

    expect(optionEls[0].el.hasAttribute('hidden')).toBe(true);
    expect(optionEls[0].el.classList.contains('cngx-option--hidden')).toBe(true);
    expect(optionEls[1].el.hasAttribute('hidden')).toBe(false);
    expect(optionEls[1].el.classList.contains('cngx-option--hidden')).toBe(false);
  });

  it('passes the calling option instance as the fourth argument', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(OptionAwareHost);
    fixture.detectChanges();
    const options = fixture.debugElement
      .queryAll(By.directive(CngxOption))
      .map((d) => d.injector.get(CngxOption));
    const host = fixture.componentInstance;

    host.searchTerm.set('an');
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(options[0].hidden()).toBe(true);
    expect(options[1].hidden()).toBe(false);
    expect(host.seen).toEqual(expect.arrayContaining(options));
    expect(host.seen.every((o) => o === options[0] || o === options[1])).toBe(true);
  });

  it('clearing the term restores visibility for previously hidden options', () => {
    const { fixture, host, optionEls } = setup();

    host.searchTerm.set('an');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(optionEls[0].opt.hidden()).toBe(true);

    host.searchTerm.set('');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(optionEls[0].opt.hidden()).toBe(false);
    expect(optionEls[0].el.hasAttribute('hidden')).toBe(false);
  });
});

describe('CNGX_OPTION_FILTER_HOST - active descendant item list', () => {
  it('leaves hidden options out of navigation', () => {
    const { fixture, host } = setup();
    host.searchTerm.set('an');
    TestBed.flushEffects();
    fixture.detectChanges();
    const adDe = fixture.debugElement.query(By.directive(CngxActiveDescendant));
    const ad = adDe.injector.get(CngxActiveDescendant);
    expect(ad.resolvedItems().map((i) => i.value)).toEqual(['b']);

    const adEl = adDe.nativeElement as HTMLElement;
    adEl.focus();
    adEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(ad.activeValue()).toBe('b');
  });
});
