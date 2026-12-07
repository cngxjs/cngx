import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, test } from 'vitest';

import { CngxPaginate, createManualState } from '@cngx/common/data';
import type { CngxAsyncState } from '@cngx/core/utils';

import { provideCngxPaginatorConfig, withPaginatorPageSizeOptions } from '../paginator-config';
import { CngxPaginator } from '../paginator.component';
import { CngxPaginatorPageSize } from './paginator-page-size.component';

@Component({
  standalone: true,
  imports: [CngxPaginator, CngxPaginatorPageSize],
  template: `
    <cngx-paginator [total]="total()" [state]="state()">
      <cngx-pgn-page-size [options]="sizes" />
    </cngx-paginator>
  `,
})
class HostCmp {
  readonly total = signal(100);
  readonly state = signal<CngxAsyncState<unknown> | undefined>(undefined);
  readonly sizes = [10, 20, 50] as const;
}

const providers = [provideZonelessChangeDetection()];

interface Plumbing {
  fixture: ReturnType<typeof TestBed.createComponent<HostCmp>>;
  host: HostCmp;
  paginate: CngxPaginate;
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
}

async function setup(): Promise<Plumbing> {
  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(HostCmp);
  await settle(fixture);
  const paginate = fixture.debugElement
    .query(By.directive(CngxPaginator))
    .injector.get(CngxPaginate);
  return { fixture, host: fixture.componentInstance, paginate };
}

function trigger(fixture: ComponentFixture<unknown>): HTMLButtonElement {
  return fixture.debugElement.query(By.css('.cngx-paginator__select'))
    .nativeElement as HTMLButtonElement;
}

function options(fixture: ComponentFixture<unknown>): HTMLElement[] {
  const root = fixture.nativeElement as HTMLElement;
  return Array.from(root.querySelectorAll<HTMLElement>('.cngx-paginator__option'));
}

async function pick(fixture: ComponentFixture<unknown>, size: string): Promise<void> {
  // Drive the option activation directly; the popover open/close belongs to
  // CngxPopover (and jsdom has no native showPopover). What this segment owns
  // is the activation -> host wiring.
  options(fixture)
    .find((o) => o.textContent?.trim() === size)
    ?.click();
  await settle(fixture);
}

describe('CngxPaginatorPageSize', () => {
  test('the trigger shows the current size and carries the EN aria-label', async () => {
    const { fixture } = await setup();
    expect(trigger(fixture).getAttribute('aria-label')).toBe('Items per page');
    expect(trigger(fixture).getAttribute('aria-haspopup')).toBe('listbox');
    expect(
      fixture.nativeElement.querySelector('.cngx-paginator__select-label').textContent?.trim(),
    ).toBe('10');
  });

  test('renders one option per provided size with the listbox aria role wired', async () => {
    const { fixture } = await setup();
    const panel = fixture.nativeElement.querySelector('.cngx-paginator__select-panel');
    expect(panel.getAttribute('role')).toBe('listbox');
    expect(panel.getAttribute('aria-label')).toBe('Items per page');
    expect(options(fixture).map((o) => o.textContent?.trim())).toEqual(['10', '20', '50']);
  });

  test('the option matching the current size is aria-selected', async () => {
    const { fixture } = await setup();
    const selected = options(fixture).filter((o) => o.getAttribute('aria-selected') === 'true');
    expect(selected.map((o) => o.textContent?.trim())).toEqual(['10']);
  });

  test('selecting a size changes the page size and resets to page 0', async () => {
    const { fixture, paginate } = await setup();
    paginate.setPage(3);
    await settle(fixture);
    expect(paginate.pageIndex()).toBe(3);

    await pick(fixture, '20');

    expect(paginate.pageSize()).toBe(20);
    expect(paginate.pageIndex()).toBe(0);
  });

  test('selecting a size returns focus to the trigger so the closing panel never holds focus', async () => {
    const { fixture } = await setup();
    await pick(fixture, '20');
    expect(document.activeElement).toBe(trigger(fixture));
  });

  test('re-picking the current size still runs the close path (focus back on the trigger)', async () => {
    const { fixture, paginate } = await setup();
    const sizeBefore = paginate.pageSize();
    // Activation of the already-selected size: value does not change, so
    // valueChange stays silent - the activated wiring must close regardless.
    await pick(fixture, String(sizeBefore));

    expect(paginate.pageSize()).toBe(sizeBefore);
    expect(document.activeElement).toBe(trigger(fixture));
  });

  test('disables the trigger and does not change the size while busy', async () => {
    const { fixture, host, paginate } = await setup();
    const busy = createManualState<unknown>();
    busy.set('loading');
    host.state.set(busy);
    await settle(fixture);

    // Native disabled gates both pointer and keyboard open, so the panel is
    // unreachable while busy; the brain also no-ops the write as a backstop.
    expect(trigger(fixture).disabled).toBe(true);
    await pick(fixture, '50');
    expect(paginate.pageSize()).toBe(10);
  });
});

@Component({
  standalone: true,
  imports: [CngxPaginator, CngxPaginatorPageSize],
  template: `
    <cngx-paginator [total]="100">
      <cngx-pgn-page-size />
    </cngx-paginator>
  `,
})
class NoOptionsHostCmp {}

@Component({
  standalone: true,
  imports: [CngxPaginator, CngxPaginatorPageSize],
  template: `
    <cngx-paginator [total]="100">
      <cngx-pgn-page-size [options]="[5]" />
    </cngx-paginator>
  `,
})
class InputWinsHostCmp {}

describe('CngxPaginatorPageSize config-cascade fallback', () => {
  test('with no [options], the dropdown renders the configured cascade default', async () => {
    TestBed.configureTestingModule({
      providers: [...providers, provideCngxPaginatorConfig(withPaginatorPageSizeOptions([15, 30]))],
    });
    const fixture = TestBed.createComponent(NoOptionsHostCmp);
    await settle(fixture);
    expect(options(fixture).map((o) => o.textContent?.trim())).toEqual(['15', '30']);
  });

  test('a non-empty [options] input still wins over the config default', async () => {
    TestBed.configureTestingModule({
      providers: [...providers, provideCngxPaginatorConfig(withPaginatorPageSizeOptions([15, 30]))],
    });
    const fixture = TestBed.createComponent(InputWinsHostCmp);
    await settle(fixture);
    expect(options(fixture).map((o) => o.textContent?.trim())).toEqual(['5']);
  });
});

describe('CngxPaginatorPageSize combobox trigger', () => {
  test('the trigger is a combobox whose aria-controls names the listbox', async () => {
    const { fixture } = await setup();
    const btn = trigger(fixture);
    expect(btn.getAttribute('role')).toBe('combobox');
    const controlled = document.getElementById(btn.getAttribute('aria-controls') ?? '');
    expect(controlled?.getAttribute('role')).toBe('listbox');
    expect((fixture.nativeElement as HTMLElement).contains(controlled)).toBe(true);
  });

  test('ArrowDown on the trigger opens and names the highlighted option', async () => {
    const { fixture } = await setup();
    const btn = trigger(fixture);
    btn.focus();
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle(fixture);
    const activeId = btn.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(document.getElementById(activeId ?? '')?.getAttribute('role')).toBe('option');
  });
});
