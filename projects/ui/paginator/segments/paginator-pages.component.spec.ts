import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, test } from 'vitest';

import { CngxPaginate } from '@cngx/common/data';
import { CngxListbox } from '@cngx/common/interactive';
import { CngxPopover } from '@cngx/common/popover';
import { provideLocale } from '@cngx/core/utils';
import { CNGX_ICON_MORE_HORIZONTAL } from '@cngx/utils';

import { CngxPaginator } from '../paginator.component';
import { CngxPaginatorPages } from './paginator-pages.component';
import { CNGX_PAGINATOR_PAGE_WINDOW_FACTORY } from './paginator-page-window.token';

@Component({
  standalone: true,
  imports: [CngxPaginator, CngxPaginatorPages],
  template: `
    <cngx-paginator [total]="total()" [pageIndex]="index()" (pageIndexChange)="index.set($event)">
      <cngx-pgn-pages />
    </cngx-paginator>
  `,
})
class HostCmp {
  readonly total = signal(100); // 10 pages of 10
  readonly index = signal<number | undefined>(undefined);
}

@Component({
  standalone: true,
  imports: [CngxPaginator, CngxPaginatorPages],
  template: `
    <cngx-paginator [total]="100">
      <cngx-pgn-pages [siblingCount]="sibling()" [boundaryCount]="boundary()" />
    </cngx-paginator>
  `,
})
class ConfigurableHostCmp {
  readonly sibling = signal(1);
  readonly boundary = signal(1);
}

const providers = [provideZonelessChangeDetection()];

interface Plumbing {
  fixture: ReturnType<typeof TestBed.createComponent<HostCmp>>;
  paginate: CngxPaginate;
}

async function settle<T>(fixture: ComponentFixture<T>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
}

async function setup(): Promise<Plumbing> {
  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(HostCmp);
  await settle(fixture);
  return {
    fixture,
    paginate: fixture.debugElement.query(By.directive(CngxPaginator)).injector.get(CngxPaginate),
  };
}

function pageButtons(fixture: Plumbing['fixture']): HTMLButtonElement[] {
  const root = fixture.nativeElement as HTMLElement;
  return Array.from(root.querySelectorAll<HTMLButtonElement>('.cngx-paginator__page'));
}

describe('CngxPaginatorPages', () => {
  test('the roving row is one tab stop and marks the current page', async () => {
    const { fixture } = await setup();
    const current = pageButtons(fixture).filter((b) => b.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0].textContent?.trim()).toBe('1');
  });

  test('aria-current follows the active page', async () => {
    const { fixture, paginate } = await setup();
    paginate.setPage(3);
    await settle(fixture);
    const current = pageButtons(fixture).find((b) => b.getAttribute('aria-current') === 'page');
    expect(current?.textContent?.trim()).toBe('4');
  });

  test('each page button carries the EN page aria-label', async () => {
    const { fixture } = await setup();
    const first = pageButtons(fixture)[0];
    expect(first.getAttribute('aria-label')).toBe('Page 1');
  });

  test('clicking a page button navigates through the brain', async () => {
    const { fixture, paginate } = await setup();
    const target = pageButtons(fixture).find((b) => b.textContent?.trim() === '3');
    target?.click();
    await settle(fixture);
    expect(paginate.pageIndex()).toBe(2);
  });

  test('a truncation gap renders an ellipsis menu trigger', async () => {
    const { fixture } = await setup();
    // 10 pages, current 0 -> one trailing gap -> one ellipsis trigger.
    const more = fixture.nativeElement.querySelectorAll('.cngx-paginator__more');
    expect(more).toHaveLength(1);
    expect(more[0].getAttribute('aria-label')).toBe('More pages');
    expect(more[0].querySelector('svg.cngx-icon-svg > path')?.getAttribute('d')).toBe(
      CNGX_ICON_MORE_HORIZONTAL.d,
    );
  });

  test('no ellipsis when every page fits', async () => {
    const { fixture } = await setup();
    fixture.componentInstance.total.set(50); // 5 pages
    await settle(fixture);
    expect(fixture.nativeElement.querySelectorAll('.cngx-paginator__more')).toHaveLength(0);
    expect(pageButtons(fixture)).toHaveLength(5);
  });

  test('the ellipsis panel is the grid overflow panel, not the listbox panel', async () => {
    // 10 pages, current 0 -> a trailing gap renders the ellipsis menu (content is
    // inline in the popover, queryable without opening - jsdom lacks showPopover).
    const { fixture, paginate } = await setup();
    const root = fixture.nativeElement as HTMLElement;

    const panel = root.querySelector('.cngx-paginator__overflow-panel');
    expect(panel).not.toBeNull();
    // Decoupled from the listbox-select look.
    expect(root.querySelector('.cngx-paginator__select-panel')).toBeNull();

    // Keyboard model intact: activating a hidden-page item jumps through the brain.
    const item = panel?.querySelector<HTMLElement>('.cngx-paginator__option');
    expect(item).not.toBeNull();
    item?.click();
    await settle(fixture);
    expect(paginate.pageIndex()).toBeGreaterThan(0);
  });

  test('selecting a hidden page focuses the now-current page button after the re-render', async () => {
    const { fixture, paginate } = await setup();
    const root = fixture.nativeElement as HTMLElement;

    // Select a hidden page from the gap panel. The selection re-renders the
    // window (the selected page becomes current) and closes the popover where
    // focus lived - without the explicit restore, focus drops to the body.
    const item = root.querySelector<HTMLElement>('.cngx-paginator__option');
    expect(item).not.toBeNull();
    item?.click();
    await settle(fixture);

    const current = root.querySelector<HTMLElement>(
      '.cngx-paginator__page[aria-current="page"]',
    );
    expect(current).not.toBeNull();
    expect(current?.textContent?.trim()).toBe(String(paginate.pageIndex() + 1));
    expect(document.activeElement).toBe(current);
  });

  test('a late popover close toggle after a selection does not bounce focus to the trigger', async () => {
    const { fixture } = await setup();
    const root = fixture.nativeElement as HTMLElement;

    root.querySelector<HTMLElement>('.cngx-paginator__option')?.click();
    await settle(fixture);
    const current = root.querySelector<HTMLElement>('.cngx-paginator__page[aria-current="page"]');
    expect(document.activeElement).toBe(current);

    // The native close toggle is a queued task that can trail the re-render.
    // The selection flag must be consumed by the toggle handler itself, so a
    // reused (still-connected) trigger is not re-focused after the restore.
    const popoverDiv = root.querySelector<HTMLElement>('[cngxpopover], [cngxPopover]');
    const lateClose = new Event('toggle');
    (lateClose as unknown as { newState: string }).newState = 'closed';
    popoverDiv?.dispatchEvent(lateClose);
    await settle(fixture);
    expect(document.activeElement).toBe(current);

    // A subsequent close WITHOUT a selection restores the trigger normally
    // (the flag was consumed, not left dangling).
    const secondClose = new Event('toggle');
    (secondClose as unknown as { newState: string }).newState = 'closed';
    popoverDiv?.dispatchEvent(secondClose);
    await settle(fixture);
    expect(document.activeElement).toBe(root.querySelector('.cngx-paginator__more'));
  });
});

describe('CngxPaginatorPages - ellipsis trigger keyboard', () => {
  function key(target: HTMLElement, name: string, alt = false): void {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, altKey: alt, bubbles: true, cancelable: true }),
    );
  }

  async function open() {
    const { fixture } = await setup();
    const root = fixture.nativeElement as HTMLElement;
    const more = root.querySelector<HTMLElement>('.cngx-paginator__more')!;
    const popover = fixture.debugElement.query(By.directive(CngxPopover)).injector.get(CngxPopover);
    const listbox = fixture.debugElement.query(By.directive(CngxListbox)).injector.get(CngxListbox);
    return { fixture, more, popover, listbox };
  }

  test('Alt+ArrowDown opens the gap panel and Alt+ArrowUp closes it', async () => {
    const { fixture, more, popover } = await open();
    key(more, 'ArrowDown', true);
    await settle(fixture);
    expect(popover.isVisible()).toBe(true);

    key(more, 'ArrowUp', true);
    await settle(fixture);
    expect(popover.isVisible()).toBe(false);
  });

  test('Escape closes the gap panel and leaves no highlight behind', async () => {
    const { fixture, more, popover, listbox } = await open();
    key(more, 'ArrowDown');
    await settle(fixture);
    expect(popover.isVisible()).toBe(true);
    expect(listbox.ad.activeIndex()).toBeGreaterThanOrEqual(0);

    key(more, 'Escape');
    await settle(fixture);
    expect(popover.isVisible()).toBe(false);
    expect(listbox.ad.activeIndex()).toBe(-1);
    expect(more.hasAttribute('aria-activedescendant')).toBe(false);
  });
});

describe('CngxPaginatorPages - configurable truncation', () => {
  async function setupConfigurable(): Promise<ComponentFixture<ConfigurableHostCmp>> {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfigurableHostCmp);
    await settle(fixture);
    return fixture;
  }

  function pages(fixture: ComponentFixture<ConfigurableHostCmp>): HTMLButtonElement[] {
    const root = fixture.nativeElement as HTMLElement;
    return Array.from(root.querySelectorAll<HTMLButtonElement>('.cngx-paginator__page'));
  }

  test('siblingCount widens the rendered page-button count', async () => {
    const fixture = await setupConfigurable();
    const atDefault = pages(fixture).length;
    fixture.componentInstance.sibling.set(2);
    await settle(fixture);
    expect(pages(fixture).length).toBeGreaterThan(atDefault);
  });

  test('boundaryCount of 0 drops the pinned last page', async () => {
    const fixture = await setupConfigurable();
    const labels = () => pages(fixture).map((b) => b.textContent?.trim());
    expect(labels()).toContain('10'); // pinned last page at the 1 / 1 default
    fixture.componentInstance.boundary.set(0);
    await settle(fixture);
    expect(labels()).not.toContain('10');
  });

  test('a CNGX_PAGINATOR_PAGE_WINDOW_FACTORY override replaces the algorithm', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: CNGX_PAGINATOR_PAGE_WINDOW_FACTORY,
          useValue: () => () => ({
            pages: [
              { kind: 'page', index: 0 },
              { kind: 'page', index: 1 },
            ],
            gaps: 0,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ConfigurableHostCmp);
    await settle(fixture);
    // 10 real pages, but the override hard-codes a two-button window and no gap.
    expect(pages(fixture).map((b) => b.textContent?.trim())).toEqual(['1', '2']);
    expect(fixture.nativeElement.querySelectorAll('.cngx-paginator__more')).toHaveLength(0);
  });

  test('formats the visible page numbers in the locale', async () => {
    TestBed.configureTestingModule({ providers: [...providers, provideLocale('de')] });
    const fixture = TestBed.createComponent(HostCmp);
    fixture.componentInstance.total.set(20_000);
    fixture.componentInstance.index.set(1_499);
    await settle(fixture);
    const current = fixture.nativeElement.querySelector(
      '.cngx-paginator__page--current',
    ) as HTMLElement;
    expect(current.textContent?.trim()).toBe('1.500');
  });
});

describe('CngxPaginatorPages - gap combobox triggers', () => {
  test('each gap trigger is a combobox whose aria-controls names its own listbox', async () => {
    const { fixture } = await setup();
    fixture.componentInstance.total.set(200);
    fixture.componentInstance.index.set(10);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const triggers = Array.from(root.querySelectorAll<HTMLElement>('.cngx-paginator__more'));
    expect(triggers).toHaveLength(2);
    const ids = triggers.map((t) => t.getAttribute('aria-controls'));
    expect(new Set(ids).size).toBe(2);
    for (const [i, t] of triggers.entries()) {
      expect(t.getAttribute('role')).toBe('combobox');
      const controlled = root.querySelector(`#${ids[i]}`);
      expect(controlled?.getAttribute('role')).toBe('listbox');
    }
  });

  test('ArrowDown on a gap trigger names the highlighted option', async () => {
    const { fixture } = await setup();
    const root = fixture.nativeElement as HTMLElement;
    const more = root.querySelector<HTMLElement>('.cngx-paginator__more')!;
    more.focus();
    more.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle(fixture);
    const activeId = more.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(root.querySelector(`#${activeId}`)?.getAttribute('role')).toBe('option');
  });
});
