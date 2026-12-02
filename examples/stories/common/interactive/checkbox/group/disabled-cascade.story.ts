import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxCheckboxGroup: disabled cascade',
  subtitle:
    'Toggle <code>[disabled]</code> on the group: <code>select</code>, <code>deselect</code>, and <code>toggleAll</code> all short-circuit, the host reflects <code>aria-disabled="true"</code>, and every projected leaf takes the disabled state from the group without a binding of its own.',
  description:
    'Demonstrates the disabled-mutation contract on <code>CngxCheckboxGroup</code>. <code>[disabled]</code> sits on the group only: each leaf reads the group through <code>CNGX_CHECKBOX_GROUP</code>, sets its own <code>aria-disabled="true"</code> and ignores clicks, like radios in a radio group. Arrow keys still reach a group-disabled leaf. The button toggling <code>groupDisabled</code> carries an explicit <code>type="button"</code> so it never accidentally submits a containing form.',
  level: 'molecule',
  audience: ['dev', 'a11y'],
  artifact: 'building-block',
  focus: ['behavior', 'a11y-pattern'],
  references: [
    {
      label: 'WAI-ARIA APG: Checkbox Pattern',
      href: 'https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/',
    },
    {
      label: 'WCAG 1.3.1 Info and Relationships',
      href: 'https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships.html',
    },
    {
      label: 'WCAG 4.1.2 Name, Role, Value',
      href: 'https://www.w3.org/WAI/WCAG21/Understanding/name-role-value.html',
    },
  ],
  apiComponents: ['CngxCheckboxGroup', 'CngxCheckbox'],
  moduleImports: [
    "import { CngxCheckboxGroup, CngxCheckbox } from '@cngx/common/interactive';",
  ],
  imports: ['CngxCheckboxGroup', 'CngxCheckbox'],
  setup: `protected readonly options = ['email', 'sms', 'push'] as const;
  protected readonly picked = signal<string[]>(['email']);
  protected readonly groupDisabled = signal(false);
  protected readonly checkedFor = (value: string) =>
    computed(() => this.picked().includes(value));
  protected readonly toggleValue = (value: string) => (next: boolean): void => {
    this.picked.update((curr) =>
      next ? [...curr, value] : curr.filter((v) => v !== value),
    );
  };`,
  templateChromeBefore: `<div class="button-row" style="margin-bottom: 16px">
    <button type="button" (click)="groupDisabled.set(!groupDisabled())">
      {{ groupDisabled() ? 'Enable group' : 'Disable group' }}
    </button>
  </div>`,
  template: `
  <cngx-checkbox-group
    label="Disabled-cascade demo"
    [allValues]="options"
    [(selectedValues)]="picked"
    [disabled]="groupDisabled()"
  >
    @for (opt of options; track opt) {
      <cngx-checkbox
        [value]="checkedFor(opt)()"
        (valueChange)="toggleValue(opt)($event)"
      >{{ opt }}</cngx-checkbox>
    }
  </cngx-checkbox-group>`,
};
