import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { disabled, form, FormField, readonly } from '@angular/forms/signals';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxChip } from '@cngx/common/display';
import {
  CngxButtonMultiToggleGroup,
  CngxButtonToggle,
  CngxButtonToggleGroup,
  CngxCheckbox,
  CngxCheckboxGroup,
  CngxChipGroup,
  CngxChipInGroup,
  CngxChipInteraction,
  CngxMultiChipGroup,
  CngxRadio,
  CngxRadioGroup,
  CngxRangeSlider,
  CngxSlider,
  CngxToggle,
} from '@cngx/common/interactive';
import { CngxInput } from '@cngx/forms/input';

import { CngxFormField } from './form-field.component';
import { CngxRangeSliderFieldBridge } from './range-slider-field-bridge.directive';
import { CngxSliderFieldBridge } from './slider-field-bridge.directive';
import { CngxSuffix } from './suffix.directive';

// A disabled or readonly field reaches the atom it discovered: disabled
// blocks every value change and marks the atom aria-disabled; readonly
// blocks every value change but keeps the atom focusable and sets
// aria-readonly only on the roles that allow it.

type Lock = 'none' | 'disabled' | 'readonly';

@Component({
  template: `
    <cngx-form-field [field]="f.check" data-atom="checkbox">
      <cngx-checkbox>Check</cngx-checkbox>
    </cngx-form-field>
    <cngx-form-field [field]="f.toggle" data-atom="toggle">
      <cngx-toggle>Toggle</cngx-toggle>
    </cngx-form-field>
    <cngx-form-field [field]="f.chip" data-atom="chip-interaction">
      <cngx-chip cngxChipInteraction [value]="'chip'">Chip</cngx-chip>
    </cngx-form-field>
    <cngx-form-field [field]="f.radio" data-atom="radio-group">
      <cngx-radio-group label="Radio">
        <cngx-radio value="a">A</cngx-radio>
        <cngx-radio value="b">B</cngx-radio>
      </cngx-radio-group>
    </cngx-form-field>
    <cngx-form-field [field]="f.single" data-atom="button-toggle-group">
      <cngx-button-toggle-group label="Single">
        <button type="button" cngxButtonToggle value="a">A</button>
        <button type="button" cngxButtonToggle value="b">B</button>
      </cngx-button-toggle-group>
    </cngx-form-field>
    <cngx-form-field [field]="f.multi" data-atom="button-multi-toggle-group">
      <cngx-button-multi-toggle-group label="Multi">
        <button type="button" cngxButtonToggle value="a">A</button>
        <button type="button" cngxButtonToggle value="b">B</button>
      </cngx-button-multi-toggle-group>
    </cngx-form-field>
    <cngx-form-field [field]="f.boxes" data-atom="checkbox-group">
      <cngx-checkbox-group label="Boxes" [allValues]="options" #g="cngxCheckboxGroup">
        @for (opt of options; track opt) {
          <cngx-checkbox
            [value]="g.selectedValues().includes(opt)"
            (valueChange)="$event ? g.select(opt) : g.deselect(opt)"
            >{{ opt }}</cngx-checkbox
          >
        }
      </cngx-checkbox-group>
      <span class="readout">{{ g.selectedValues().join(',') }}</span>
    </cngx-form-field>
    <cngx-form-field [field]="f.size" data-atom="chip-group">
      <cngx-chip-group label="Size">
        <cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip>
        <cngx-chip cngxChipInGroup [value]="'b'">B</cngx-chip>
      </cngx-chip-group>
    </cngx-form-field>
    <cngx-form-field [field]="f.tags" data-atom="multi-chip-group">
      <cngx-multi-chip-group label="Tags">
        <cngx-chip cngxChipInGroup [value]="'a'">A</cngx-chip>
        <cngx-chip cngxChipInGroup [value]="'b'">B</cngx-chip>
      </cngx-multi-chip-group>
    </cngx-form-field>
    <cngx-form-field [field]="f.volume" data-atom="slider">
      <cngx-slider cngxSliderFieldBridge [min]="0" [max]="100" />
    </cngx-form-field>
    <cngx-form-field [field]="f.price" data-atom="range-slider">
      <cngx-range-slider cngxRangeSliderFieldBridge [min]="0" [max]="100" />
    </cngx-form-field>
  `,
  imports: [
    CngxFormField,
    CngxCheckbox,
    CngxToggle,
    CngxChip,
    CngxChipInteraction,
    CngxRadioGroup,
    CngxRadio,
    CngxButtonToggleGroup,
    CngxButtonMultiToggleGroup,
    CngxButtonToggle,
    CngxCheckboxGroup,
    CngxChipGroup,
    CngxMultiChipGroup,
    CngxChipInGroup,
    CngxSlider,
    CngxSliderFieldBridge,
    CngxRangeSlider,
    CngxRangeSliderFieldBridge,
  ],
})
class AtomsHost {
  readonly options = ['a', 'b'];
  readonly lock = signal<Lock>('none');
  readonly model = signal({
    check: false,
    toggle: false,
    chip: false,
    radio: '',
    single: '',
    multi: [] as string[],
    boxes: [] as string[],
    size: '',
    tags: [] as string[],
    volume: 50,
    price: [20, 80] as [number, number],
  });
  readonly f = form(this.model, (p) => {
    disabled(p, () => this.lock() === 'disabled');
    readonly(p, () => this.lock() === 'readonly');
  });
}

interface AtomCase {
  readonly name: string;
  /** The field's control host. */
  readonly host: string;
  /** The element a user clicks or presses keys on. */
  readonly target: string;
  /** Leaves that must report the group's disabled state. */
  readonly leaves?: string;
  /** Whether the host role allows `aria-readonly` (checkbox, switch, radiogroup, listbox, slider). */
  readonly ariaReadonly: boolean;
  readonly state: (field: HTMLElement) => string;
}

const attr =
  (selector: string, name: string) =>
  (field: HTMLElement): string =>
    Array.from(field.querySelectorAll(selector))
      .map((n) => n.getAttribute(name))
      .join('|');

const CASES: readonly AtomCase[] = [
  {
    name: 'checkbox',
    host: 'cngx-checkbox',
    target: 'cngx-checkbox',
    ariaReadonly: true,
    state: attr('cngx-checkbox', 'aria-checked'),
  },
  {
    name: 'toggle',
    host: 'cngx-toggle',
    target: 'cngx-toggle',
    ariaReadonly: true,
    state: attr('cngx-toggle', 'aria-checked'),
  },
  {
    name: 'chip-interaction',
    host: '[cngxChipInteraction]',
    target: '[cngxChipInteraction]',
    ariaReadonly: false,
    state: attr('[cngxChipInteraction]', 'aria-selected'),
  },
  {
    name: 'radio-group',
    host: 'cngx-radio-group',
    target: 'cngx-radio',
    leaves: 'cngx-radio',
    ariaReadonly: true,
    state: attr('cngx-radio', 'aria-checked'),
  },
  {
    name: 'button-toggle-group',
    host: 'cngx-button-toggle-group',
    target: 'button',
    leaves: 'button',
    ariaReadonly: true,
    state: attr('button', 'aria-checked'),
  },
  {
    name: 'button-multi-toggle-group',
    host: 'cngx-button-multi-toggle-group',
    target: 'button',
    ariaReadonly: false,
    state: attr('button', 'aria-pressed'),
  },
  {
    name: 'checkbox-group',
    host: 'cngx-checkbox-group',
    target: 'cngx-checkbox',
    ariaReadonly: false,
    state: (field) => field.querySelector('.readout')!.textContent ?? '',
  },
  {
    name: 'chip-group',
    host: 'cngx-chip-group',
    target: '[cngxChipInGroup]',
    ariaReadonly: true,
    state: attr('[cngxChipInGroup]', 'aria-selected'),
  },
  {
    name: 'multi-chip-group',
    host: 'cngx-multi-chip-group',
    target: '[cngxChipInGroup]',
    ariaReadonly: true,
    state: attr('[cngxChipInGroup]', 'aria-selected'),
  },
  {
    name: 'slider',
    host: 'cngx-slider',
    target: 'cngx-slider',
    ariaReadonly: true,
    state: attr('cngx-slider', 'aria-valuenow'),
  },
  {
    name: 'range-slider',
    host: 'cngx-range-slider',
    target: '[cngxSliderThumb]',
    leaves: '[cngxSliderThumb]',
    // role="group" takes no aria-readonly; the thumbs carry it.
    ariaReadonly: false,
    state: attr('[cngxSliderThumb]', 'aria-valuenow'),
  },
];

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
}

function mountAtoms(lock: Lock) {
  const fixture = TestBed.createComponent(AtomsHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.componentInstance.lock.set(lock);
  fixture.detectChanges();
  flush(fixture);
  return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

function key(target: Element, k: string): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
}

function interact(fixture: { detectChanges: () => void }, field: HTMLElement, c: AtomCase): void {
  const target = field.querySelector<HTMLElement>(c.target)!;
  target.click();
  flush(fixture);
  key(target, ' ');
  flush(fixture);
  key(target, 'Enter');
  flush(fixture);
  const host = field.querySelector<HTMLElement>(c.host)!;
  key(host, 'ArrowDown');
  flush(fixture);
  key(host, 'ArrowRight');
  flush(fixture);
}

afterEach(() => {
  document.body.innerHTML = '';
});

// The range host has no keydown of its own, so interact() never reaches a
// thumb with an arrow. These drive the single track and each thumb directly
// with ArrowRight and a pointerdown at 90% of a mocked track.
function driveSliders(fixture: { detectChanges: () => void }, el: HTMLElement): void {
  const rect = () =>
    ({ left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10 }) as DOMRect;
  const single = el.querySelector<HTMLElement>('cngx-slider')!;
  const range = el.querySelector<HTMLElement>('cngx-range-slider')!;
  single.getBoundingClientRect = rect;
  range.getBoundingClientRect = rect;
  const targets = [single, ...Array.from(range.querySelectorAll<HTMLElement>('[cngxSliderThumb]'))];
  for (const target of targets) {
    target.setPointerCapture = () => undefined;
    key(target, 'ArrowRight');
    flush(fixture);
    target.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 180, clientY: 5, pointerId: 1, cancelable: true }),
    );
    target.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    flush(fixture);
  }
}

describe('field atom interaction lock - sliders', () => {
  it('an unlocked field lets arrows and the pointer move the slider and both thumbs', () => {
    const { fixture, host, el } = mountAtoms('none');
    driveSliders(fixture, el);
    expect(host.model().volume).not.toBe(50);
    expect(host.model().price).not.toEqual([20, 80]);
  });

  for (const lock of ['disabled', 'readonly'] as const) {
    it(`a ${lock} field blocks arrows and the pointer on the slider and both thumbs`, () => {
      const { fixture, host, el } = mountAtoms(lock);
      const thumbs = Array.from(el.querySelectorAll<HTMLElement>('[cngxSliderThumb]'));
      expect(thumbs.length).toBe(2);
      for (const thumb of thumbs) {
        expect(thumb.getAttribute('aria-readonly')).toBe(lock === 'readonly' ? 'true' : null);
      }
      const valuesBefore = attr('[role="slider"]', 'aria-valuenow')(el);

      driveSliders(fixture, el);

      expect(attr('[role="slider"]', 'aria-valuenow')(el)).toBe(valuesBefore);
      expect(host.model().volume).toBe(50);
      expect(host.model().price).toEqual([20, 80]);
      expect(host.f.volume().dirty()).toBe(false);
      expect(host.f.price().dirty()).toBe(false);
    });
  }
});

describe('field atom interaction lock - disabled field', () => {
  for (const c of CASES) {
    it(`${c.name}: aria-disabled and no value change on click, Space, Enter and arrows`, () => {
      const { fixture, host, el } = mountAtoms('disabled');
      const field = el.querySelector<HTMLElement>(`[data-atom="${c.name}"]`)!;
      const before = c.state(field);
      const modelBefore = host.model();

      expect(field.querySelector(c.host)!.getAttribute('aria-disabled')).toBe('true');
      interact(fixture, field, c);

      expect(c.state(field)).toBe(before);
      expect(host.model()).toEqual(modelBefore);
    });
  }

  for (const c of CASES.filter((x) => x.leaves)) {
    it(`${c.name}: every leaf reports the field's disabled state`, () => {
      const { el } = mountAtoms('disabled');
      const field = el.querySelector<HTMLElement>(`[data-atom="${c.name}"]`)!;
      const leaves = Array.from(field.querySelectorAll(c.leaves!));
      expect(leaves.length).toBeGreaterThan(0);
      for (const leaf of leaves) {
        expect(leaf.getAttribute('aria-disabled')).toBe('true');
      }
    });
  }

  it('an enabled field leaves every atom enabled', () => {
    const { el } = mountAtoms('none');
    for (const c of CASES) {
      const field = el.querySelector<HTMLElement>(`[data-atom="${c.name}"]`)!;
      expect(field.querySelector(c.host)!.hasAttribute('aria-disabled')).toBe(false);
      expect(field.querySelector(c.host)!.hasAttribute('aria-readonly')).toBe(false);
    }
  });

  it('a checkbox-group leaf is not the field control and takes the group disabled state', () => {
    const { el } = mountAtoms('disabled');
    const field = el.querySelector<HTMLElement>('[data-atom="checkbox-group"]')!;
    const leaves = Array.from(field.querySelectorAll('cngx-checkbox'));
    expect(leaves.length).toBeGreaterThan(0);
    for (const leaf of leaves) {
      expect(leaf.getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('a checkbox-group leaf click in a disabled field does not flip the leaf', () => {
    const { fixture, el } = mountAtoms('disabled');
    const field = el.querySelector<HTMLElement>('[data-atom="checkbox-group"]')!;
    const leaf = field.querySelector<HTMLElement>('cngx-checkbox')!;
    leaf.click();
    flush(fixture);
    expect(leaf.getAttribute('aria-checked')).toBe('false');
  });

  @Component({
    template: `
      <cngx-form-field [field]="f.email">
        <input cngxInput [formField]="f.email" />
        <cngx-toggle cngxSuffix>Remember</cngx-toggle>
      </cngx-form-field>
    `,
    imports: [CngxFormField, CngxInput, FormField, CngxToggle, CngxSuffix],
  })
  class AffixHost {
    readonly f = form(signal({ email: '' }), (p) => {
      disabled(p.email);
      readonly(p.email);
    });
  }

  it('an affix atom is not the field control and ignores the field', () => {
    const fixture = TestBed.createComponent(AffixHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    flush(fixture);
    const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'cngx-toggle',
    )!;
    expect(toggle.hasAttribute('aria-disabled')).toBe(false);
    expect(toggle.hasAttribute('aria-readonly')).toBe(false);
    toggle.click();
    flush(fixture);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  @Component({
    template: `
      <cngx-form-field [field]="f.check">
        <cngx-checkbox [disabled]="true">Check</cngx-checkbox>
      </cngx-form-field>
    `,
    imports: [CngxFormField, CngxCheckbox],
  })
  class ConsumerDisabledHost {
    readonly f = form(signal({ check: false }));
  }

  it('a consumer [disabled] in an enabled field still wins', () => {
    const fixture = TestBed.createComponent(ConsumerDisabledHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    flush(fixture);
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('cngx-checkbox')!;
    expect(box.getAttribute('aria-disabled')).toBe('true');
    box.click();
    flush(fixture);
    expect(box.getAttribute('aria-checked')).toBe('false');
  });
});

describe('field atom interaction lock - readonly field', () => {
  for (const c of CASES) {
    it(`${c.name}: no value change, focus kept, aria-readonly ${c.ariaReadonly ? 'set' : 'absent'}`, () => {
      const { fixture, host, el } = mountAtoms('readonly');
      const field = el.querySelector<HTMLElement>(`[data-atom="${c.name}"]`)!;
      const atom = field.querySelector<HTMLElement>(c.host)!;
      const before = c.state(field);
      const modelBefore = host.model();

      expect(atom.getAttribute('aria-readonly')).toBe(c.ariaReadonly ? 'true' : null);
      expect(atom.hasAttribute('aria-disabled')).toBe(false);

      interact(fixture, field, c);
      expect(c.state(field)).toBe(before);
      expect(host.model()).toEqual(modelBefore);

      const stop = field.querySelector<HTMLElement>('[tabindex="0"]');
      expect(stop).not.toBeNull();
      stop!.focus();
      expect(document.activeElement).toBe(stop);
    });
  }

  it('a checkbox-group leaf carries aria-readonly and does not flip on click or Space', () => {
    const { fixture, el } = mountAtoms('readonly');
    const field = el.querySelector<HTMLElement>('[data-atom="checkbox-group"]')!;
    const leaf = field.querySelector<HTMLElement>('cngx-checkbox')!;
    expect(leaf.getAttribute('aria-readonly')).toBe('true');
    expect(leaf.hasAttribute('aria-disabled')).toBe(false);

    leaf.click();
    flush(fixture);
    expect(leaf.getAttribute('aria-checked')).toBe('false');

    key(leaf, ' ');
    flush(fixture);
    expect(leaf.getAttribute('aria-checked')).toBe('false');
  });
});
