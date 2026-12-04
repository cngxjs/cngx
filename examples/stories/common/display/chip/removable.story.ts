import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxChip: Removable',
  subtitle: '<code>[removable]="true"</code> renders the close button; <code>(remove)</code> fires on click. The chip never mutates state itself.',
  description: 'The chip atom does not own the removal: it dispatches the event and the parent decides whether to splice the value out of an array, route through a commit controller, or do nothing. Click the X on a chip below to fire the event; the log shows what the parent sees. The chip does not own focus either: after the splice the parent moves focus to the remove button of the next chip (the previous one at the end) once the removed chip has left the DOM. Use <code>[removeAriaLabel]</code> to feed the close button a specific accessible name like "Remove Frontend" instead of the generic default.',
  level: 'atom',
  audience: ['dev', 'a11y'],
  artifact: 'standalone',
  focus: ['behavior', 'a11y-pattern'],
  apiComponents: [
    'CngxChip',
  ],
  moduleImports: [
    'import { CngxChip } from \'@cngx/common/display\';',
  ],
  imports: ['CngxChip'],
  references: [
    { label: 'WAI-ARIA 1.2: `aria-label`', href: 'https://www.w3.org/TR/wai-aria-1.2/#aria-label' },
    { label: 'WCAG 2.1 SC 4.1.2 Name, Role, Value', href: 'https://www.w3.org/WAI/WCAG21/Understanding/name-role-value.html' },
  ],
  setup: `
  protected readonly tags = signal<string[]>(['Frontend', 'Cleared', 'Pending review']);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected handleRemove(tag: string): void {
    const index = this.tags().indexOf(tag);
    this.tags.update((current) => current.filter((t) => t !== tag));
    this.removeLog.update((log) => [...log.slice(-9), tag + ' @ ' + new Date().toLocaleTimeString()]);
    // The removed button is still in the DOM here; focus after the next render.
    afterNextRender(
      () => {
        const buttons = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.cngx-chip__remove');
        buttons[Math.min(index, buttons.length - 1)]?.focus();
      },
      { injector: this.injector },
    );
  }

  protected readonly removeLog = signal<string[]>([]);`,
  setupChrome: `protected handleReset(): void {
    this.tags.set(['Frontend', 'Cleared', 'Pending review']);
    this.removeLog.set([]);
  }`,
  template: `
  <div style="display:flex; gap:8px; flex-wrap:wrap; min-height:2rem">
    @for (tag of tags(); track tag) {
      <cngx-chip
        [removable]="true"
        [removeAriaLabel]="'Remove ' + tag"
        (remove)="handleRemove(tag)"
      >
        {{ tag }}
      </cngx-chip>
    } @empty {
      <span>No tags. Reset to restore.</span>
    }
  </div>`,
  templateChrome: `
  <div class="button-row" style="margin-top:12px">
    <button type="button" (click)="handleReset()">Reset</button>
  </div>
  <div class="event-grid" style="margin-top:12px">
    @for (entry of removeLog(); track entry) {
      <div class="event-row">
        <span class="event-label">remove</span>
        <span class="event-value">{{ entry }}</span>
      </div>
    } @empty {
      <div class="event-row">
        <span class="event-label">remove</span>
        <span class="event-value">No events yet</span>
      </div>
    }
  </div>`,
};
