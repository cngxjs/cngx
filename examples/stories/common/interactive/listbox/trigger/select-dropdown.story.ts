import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxListboxTrigger: select dropdown',
  subtitle:
    'Closed: Down/Enter/Space opens and highlights the selected option (the first option while nothing is selected), Up opens on the selected option (else the last), Alt+Down opens without a highlight; a click opens on the selected option too. Open: arrows, Home, End navigate; Enter/Space activates and closes, a click on an option closes too; Escape closes. Focus stays on the trigger throughout.',
  description:
    'Select-only combobox composition: CngxListboxTrigger owns the keyboard model, CngxPopover owns the open/close state, a click outside the panel closes it ([closeOnOutsideClick]) and the panel flips when it would overflow the viewport ([positionTryFallbacks]). CngxPopoverTrigger wires aria-haspopup="listbox" onto the trigger and, through [controls], aria-controls naming the listbox. The trigger carries role="combobox", so it can name the highlighted option in aria-activedescendant; a combobox takes no name from its content, so aria-labelledby points at the visible label.',
  level: 'molecule',
  audience: ['dev', 'a11y'],
  artifact: 'building-block',
  focus: ['composition', 'a11y-pattern', 'behavior'],
  references: [
    {
      label: 'WAI-ARIA APG: Select-Only Combobox',
      href: 'https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/',
    },
    {
      label: 'WCAG 2.1.1 Keyboard',
      href: 'https://www.w3.org/WAI/WCAG21/Understanding/keyboard',
    },
    {
      label: 'WCAG 4.1.2 Name, Role, Value',
      href: 'https://www.w3.org/WAI/WCAG21/Understanding/name-role-value',
    },
  ],
  apiComponents: [
    'CngxListboxTrigger',
    'CngxListbox',
    'CngxOption',
  ],
  moduleImports: [
    "import { CngxListbox, CngxListboxTrigger, CngxOption } from '@cngx/common/interactive';",
    "import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';",
  ],
  imports: [
    'CngxListbox',
    'CngxListboxTrigger',
    'CngxOption',
    'CngxPopover',
    'CngxPopoverTrigger',
  ],
  setup: `protected readonly selectedColor = signal<string | null>(null);`,
  template: `  <span id="color-label">Color</span>
  <button
    type="button"
    role="combobox"
    aria-labelledby="color-label"
    class="demo-listbox-trigger"
    [cngxListboxTrigger]="lb"
    [cngxPopoverTrigger]="pop"
    [haspopup]="'listbox'"
    [controls]="'color-listbox'"
    [popover]="pop"
    (click)="pop.toggle()"
    #trigger="cngxListboxTrigger"
  >
    <span>{{ lb.selectedLabel() ?? 'Choose a color' }}</span>
  </button>
  <div
    cngxPopover
    #pop="cngxPopover"
    [closeOnOutsideClick]="true"
    [positionTryFallbacks]="['flip-block', 'flip-inline', 'flip-block flip-inline']"
  >
    <div
      cngxListbox
      id="color-listbox"
      [label]="'Color'"
      tabindex="0"
      class="demo-listbox-surface"
      (valueChange)="selectedColor.set($any($event))"
      #lb="cngxListbox"
    >
      <div cngxOption value="red">Red</div>
      <div cngxOption value="green">Green</div>
      <div cngxOption value="blue">Blue</div>
      <div cngxOption value="orange">Orange</div>
      <div cngxOption value="purple">Purple</div>
    </div>
  </div>`,
  templateChrome: `<div class="event-grid">
    <div class="event-row">
      <span class="event-label">Selected</span>
      <span class="event-value">{{ selectedColor() ?? '-' }}</span>
    </div>
    <div class="event-row">
      <span class="event-label">Open</span>
      <span class="event-value">{{ trigger.isOpen() ? 'yes' : 'no' }}</span>
    </div>
  </div>`,
};
