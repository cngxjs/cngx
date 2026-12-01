import type { DemoSpec } from '../../../../dev-tools/demo-spec';

export const STORY: DemoSpec = {
  title: 'CngxRangeSlider: Thumb glyph',
  subtitle:
    '<code>[thumbGlyph]</code> renders one template inside both handles; <code>showValueBubble</code> floats the range as a pill while a thumb is focused or dragged.',
  description:
    'The range slider shares the thumb slot of <code>&lt;cngx-slider&gt;</code>: pass an <code>ng-template</code> and it renders in the start and the end thumb. Each thumb keeps its own accessible name through <code>startLabel</code> and <code>endLabel</code>; the glyph is decoration only.',
  level: 'molecule',
  audience: ['dev', 'design'],
  artifact: 'standalone',
  focus: ['visual-variants', 'composition'],
  apiComponents: ['CngxRangeSlider'],
  imports: ['CngxRangeSlider'],
  references: [
    {
      label: 'WAI-ARIA APG: Slider (Multi-Thumb) pattern',
      href: 'https://www.w3.org/WAI/ARIA/apg/patterns/slider-multithumb/',
    },
  ],
  setup: `protected readonly price = signal<[number, number]>([200, 800]);`,
  template: `  <ng-template #grip>
    <span style="font-size:9px;line-height:1;color:var(--cngx-color-primary,oklch(0.66 0.19 50))">||</span>
  </ng-template>
  <div style="max-width:320px;padding-top:32px">
    <label id="price-glyph-label" style="display:block;margin-bottom:12px;font-weight:600">Price range</label>
    <cngx-range-slider
      aria-labelledby="price-glyph-label"
      [(value)]="price"
      [min]="0"
      [max]="1000"
      [step]="10"
      [thumbGlyph]="grip"
      startLabel="Minimum price"
      endLabel="Maximum price"
      showValueBubble />
  </div>`,
  templateChrome: `<div class="event-grid" style="margin-top:16px">
    <div class="event-row"><span class="event-label">min</span><span class="event-value">{{ price()[0] }}</span></div>
    <div class="event-row"><span class="event-label">max</span><span class="event-value">{{ price()[1] }}</span></div>
  </div>`,
};
