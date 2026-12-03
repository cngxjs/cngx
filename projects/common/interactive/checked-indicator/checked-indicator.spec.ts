import { Component, Directive, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CNGX_ICON_CHECK } from '@cngx/utils';
import { describe, expect, it } from 'vitest';

import { injectCheckedIndicator } from './checked-indicator';

@Directive({ selector: '[testChecked]' })
class TestChecked {
  readonly testChecked = input(false);

  constructor() {
    injectCheckedIndicator(this.testChecked, CNGX_ICON_CHECK, {
      className: 'test-indicator',
      svgClassName: 'test-indicator-svg',
    });
  }
}

@Component({
  template: `<button type="button" [testChecked]="checked()">Label</button>`,
  imports: [TestChecked],
})
class Host {
  readonly checked = signal(false);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  TestBed.flushEffects();
  const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
  const set = (value: boolean): void => {
    fixture.componentInstance.checked.set(value);
    fixture.detectChanges();
    TestBed.flushEffects();
  };
  return { button, set };
}

describe('injectCheckedIndicator', () => {
  it('renders nothing while unchecked', () => {
    const { button } = setup();
    expect(button.querySelector('.test-indicator')).toBeNull();
  });

  it('inserts an aria-hidden indicator with the svg class as the first child when checked', () => {
    const { button, set } = setup();
    set(true);

    const first = button.firstElementChild as HTMLElement;
    expect(first.classList).toContain('test-indicator');
    expect(first.getAttribute('aria-hidden')).toBe('true');
    expect(first.querySelector('svg')?.classList).toContain('test-indicator-svg');
    expect(button.textContent?.trim()).toBe('Label');
  });

  it('removes the indicator when unchecked', () => {
    const { button, set } = setup();
    set(true);
    set(false);
    expect(button.querySelector('.test-indicator')).toBeNull();
  });

  it('keeps a single indicator across re-checks', () => {
    const { button, set } = setup();
    set(true);
    set(false);
    set(true);
    expect(button.querySelectorAll('.test-indicator')).toHaveLength(1);
  });
});
