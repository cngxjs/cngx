import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxRovingTabindex: Remove the focused item',
  subtitle:
    'Removing the item that holds focus moves focus to the next item, or to the previous one at the end of the list. Focus never drops to the page.',
  description:
    'Each button removes its own tag. When the removed item held focus and focus fell to <code>body</code>, <code>cngxRovingTabindex</code> focuses the item that now holds the tab stop after render. A disabled successor is skipped in favour of the first enabled item, and focus a consumer moved elsewhere stays there.',
  level: 'atom',
  audience: ['a11y', 'dev'],
  artifact: 'building-block',
  focus: ['a11y-pattern', 'behavior'],
  apiComponents: ['CngxRovingTabindex', 'CngxRovingItem'],
  moduleImports: [
    "import { DestroyRef, ElementRef } from '@angular/core';",
    "import { CngxRovingTabindex, CngxRovingItem } from '@cngx/common/a11y';",
  ],
  imports: ['CngxRovingTabindex', 'CngxRovingItem'],
  references: [
    {
      label: 'WAI-ARIA APG: Toolbar pattern',
      href: 'https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/',
    },
    {
      label: 'WAI-ARIA APG: Roving tabindex',
      href: 'https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_roving_tabindex',
    },
    {
      label: 'WCAG 2.1 SC 2.4.3 Focus Order',
      href: 'https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html',
    },
  ],
  setup: `protected readonly tags = signal(['Frontend', 'Backend', 'Design', 'Docs']);

  protected remove(tag: string): void {
    this.tags.update((list) => list.filter((t) => t !== tag));
  }`,
  template: `  <div cngxRovingTabindex
       orientation="horizontal"
       role="toolbar"
       aria-label="Tags"
       style="display:flex;flex-wrap:wrap;gap:8px">
    @for (tag of tags(); track tag) {
      <button type="button" cngxRovingItem class="chip" (click)="remove(tag)">Remove {{ tag }}</button>
    }
  </div>`,
  setupChrome: `private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly focusedText = signal('none');

  protected reset(): void {
    this.tags.set(['Frontend', 'Backend', 'Design', 'Docs']);
  }

  private readonly trackFocus = (() => {
    const host = this.hostEl.nativeElement;
    const onIn = (event: FocusEvent): void => {
      const target = event.target as HTMLElement | null;
      this.focusedText.set(target?.textContent?.trim() || target?.tagName.toLowerCase() || 'none');
    };
    const onOut = (event: FocusEvent): void => {
      if (event.relatedTarget === null) {
        this.focusedText.set('body');
      }
    };
    host.addEventListener('focusin', onIn);
    host.addEventListener('focusout', onOut);
    inject(DestroyRef).onDestroy(() => {
      host.removeEventListener('focusin', onIn);
      host.removeEventListener('focusout', onOut);
    });
  })();`,
  templateChrome: `<div class="button-row" style="margin-top:12px">
    <button type="button" class="chip" (click)="reset()">Reset</button>
  </div>
  <div class="event-grid" style="margin-top:12px">
    <div class="event-row">
      <span class="event-label">Focused element</span>
      <span class="event-value" data-testid="focused-readout">{{ focusedText() }}</span>
    </div>
  </div>`,
};
