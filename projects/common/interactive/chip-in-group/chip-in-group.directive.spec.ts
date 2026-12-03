import { Component, Directive, signal } from '@angular/core';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxChip } from '@cngx/common/display';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CNGX_CHIP_GROUP_HOST, type CngxChipGroupHost } from '../chip-group/chip-group-host.token';
import { CngxChipGroup } from '../chip-group/chip-group.component';
import { CNGX_CONTROL_VALUE } from '../control-value/control-value.token';
import { CngxMultiChipGroup } from '../multi-chip-group/multi-chip-group.component';
import { CngxChipInGroup } from './chip-in-group.directive';

@Directive({
  selector: '[fakeChipGroupHost]',
  exportAs: 'fakeChipGroupHost',
  standalone: true,
  providers: [{ provide: CNGX_CHIP_GROUP_HOST, useExisting: FakeChipGroupHost }],
})
class FakeChipGroupHost<T = string> implements CngxChipGroupHost<T> {
  readonly selectedValues = signal<readonly T[]>([]);
  readonly disabled = signal(false);

  readonly isDisabled = this.disabled.asReadonly();
  readonly readonlyState = signal(false);
  readonly isReadonly = this.readonlyState.asReadonly();

  toggleCalls: T[] = [];
  removeCalls: T[] = [];

  isSelected(value: T): boolean {
    return this.selectedValues().some((v) => Object.is(v, value));
  }

  toggle(value: T): void {
    this.toggleCalls.push(value);
  }

  remove(value: T): void {
    this.removeCalls.push(value);
  }

  setSelected(value: T, selected: boolean): void {
    const cur = this.selectedValues();
    if (selected && !cur.some((v) => Object.is(v, value))) {
      this.selectedValues.set([...cur, value]);
    } else if (!selected) {
      this.selectedValues.set(cur.filter((v) => !Object.is(v, value)));
    }
  }
}

@Component({
  template: `
    <div fakeChipGroupHost #fake="fakeChipGroupHost">
      <cngx-chip cngxChipInGroup [value]="'x'" [disabled]="off()">x</cngx-chip>
    </div>
  `,
  imports: [FakeChipGroupHost, CngxChip, CngxChipInGroup],
})
class Host {
  off = signal(false);
}

@Component({
  template: `
    <div fakeChipGroupHost #fake="fakeChipGroupHost">
      <cngx-chip cngxChipInGroup [value]="'a'" [removable]="true">A</cngx-chip>
    </div>
  `,
  imports: [FakeChipGroupHost, CngxChip, CngxChipInGroup],
})
class RemovableHost {}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const fakeDe = fixture.debugElement.query(By.directive(FakeChipGroupHost));
  const chipDe = fixture.debugElement.query(By.directive(CngxChipInGroup));
  return {
    fixture,
    host: fixture.componentInstance,
    fake: fakeDe.injector.get(FakeChipGroupHost) as FakeChipGroupHost<string>,
    chipEl: chipDe.nativeElement as HTMLElement,
    chipDe,
  };
}

describe('CngxChipInGroup', () => {
  it('initialises with role=option, aria-selected=false', () => {
    const { chipEl } = setup();
    expect(chipEl.getAttribute('role')).toBe('option');
    expect(chipEl.getAttribute('aria-selected')).toBe('false');
  });

  it('selected mirrors parent.isSelected reactively (computed, not local model)', () => {
    const { fixture, fake, chipEl } = setup();
    expect(chipEl.getAttribute('aria-selected')).toBe('false');
    fake.setSelected('x', true);
    fixture.detectChanges();
    expect(chipEl.getAttribute('aria-selected')).toBe('true');
  });

  it('click and Space/Enter call parent.toggle(value)', () => {
    const { fake, chipEl } = setup();
    chipEl.click();
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(fake.toggleCalls).toEqual(['x', 'x', 'x']);
  });

  it('Backspace and Delete call parent.remove(value)', () => {
    const { fake, chipEl } = setup();
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }));
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    expect(fake.removeCalls).toEqual(['x', 'x']);
  });

  it('blocks toggle and remove when own disabled is true', () => {
    const { fixture, host, fake, chipEl } = setup();
    host.off.set(true);
    fixture.detectChanges();
    chipEl.click();
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    expect(fake.toggleCalls).toEqual([]);
    expect(fake.removeCalls).toEqual([]);
    expect(chipEl.getAttribute('aria-disabled')).toBe('true');
  });

  it('blocks toggle and remove when group is disabled (cascade)', () => {
    const { fixture, fake, chipEl } = setup();
    fake.disabled.set(true);
    fixture.detectChanges();
    expect(chipEl.getAttribute('aria-disabled')).toBe('true');
    chipEl.click();
    expect(fake.toggleCalls).toEqual([]);
  });

  it('blocks toggle and remove but stays enabled when the group is readonly', () => {
    const { fixture, fake, chipEl } = setup();
    fake.readonlyState.set(true);
    fixture.detectChanges();
    expect(chipEl.hasAttribute('aria-disabled')).toBe(false);
    chipEl.click();
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
    chipEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    expect(fake.toggleCalls).toEqual([]);
    expect(fake.removeCalls).toEqual([]);
  });

  it('throws CNGX1068 when no chip group is above it', () => {
    @Component({
      template: `<cngx-chip cngxChipInGroup [value]="'a'">a</cngx-chip>`,
      imports: [CngxChip, CngxChipInGroup],
    })
    class Orphan {}
    expect(() => {
      const fixture = TestBed.createComponent(Orphan);
      fixture.detectChanges();
    }).toThrow(
      expect.objectContaining({
        name: 'CngxRuntimeError',
        code: 'CNGX1068',
        message: expect.stringMatching(
          /^CNGX1068: \[cngxChipInGroup\] must be placed inside <cngx-chip-group> or <cngx-multi-chip-group>\./,
        ),
      }),
    );
  });

  it('does not throw inside a chip group', () => {
    expect(() => setup()).not.toThrow();
  });

  it('does NOT provide CNGX_CONTROL_VALUE (parent group is the field control)', () => {
    const { chipDe } = setup();
    expect(chipDe.injector.get(CNGX_CONTROL_VALUE, null)).toBeNull();
  });

  it('does NOT toggle when click originates inside the chip close button', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(RemovableHost);
    fixture.detectChanges();
    const fake = fixture.debugElement
      .query(By.directive(FakeChipGroupHost))
      .injector.get(FakeChipGroupHost) as FakeChipGroupHost<string>;
    const chipEl = fixture.debugElement.query(By.directive(CngxChipInGroup))
      .nativeElement as HTMLElement;
    const closeBtn = chipEl.querySelector('.cngx-chip__remove') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    closeBtn.click();
    expect(fake.toggleCalls).toEqual([]);
    warnSpy.mockRestore();
  });
});

@Component({
  template: `
    <cngx-chip-group label="Size" [(selected)]="single">
      <cngx-chip cngxChipInGroup [value]="'a'" [removable]="true" [disabled]="off()">A</cngx-chip>
    </cngx-chip-group>
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="multi">
      <cngx-chip cngxChipInGroup [value]="'b'" [removable]="true">B</cngx-chip>
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxChipGroup, CngxMultiChipGroup, CngxChipInGroup],
})
class RealGroupsHost {
  single = signal<string | undefined>(undefined);
  multi = signal<string[]>(['b']);
  off = signal(false);
}

@Component({
  template: `
    <cngx-chip-group label="Size" [(selected)]="single">
      <button type="button" cngxChipInGroup [value]="'a'">A</button>
    </cngx-chip-group>
  `,
  imports: [CngxChipGroup, CngxChipInGroup],
})
class NativeButtonHost {
  single = signal<string | undefined>(undefined);
}

function setupRealGroups() {
  const fixture = TestBed.createComponent(RealGroupsHost);
  fixture.detectChanges();
  const chips = fixture.debugElement
    .queryAll(By.directive(CngxChipInGroup))
    .map((d) => d.nativeElement as HTMLElement);
  return { fixture, host: fixture.componentInstance, singleChip: chips[0], multiChip: chips[1] };
}

function key(target: HTMLElement, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function removeButton(chip: HTMLElement): HTMLButtonElement {
  const btn = chip.querySelector<HTMLButtonElement>('.cngx-chip__remove');
  expect(btn).not.toBeNull();
  return btn!;
}

describe('CngxChipInGroup keys on the remove button', () => {
  // These chips are [removable] on purpose; CNGX1087 has its own cases.
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([' ', 'Enter', 'Delete', 'Backspace'])(
    '%j bubbling from the remove button neither toggles nor removes, nor is cancelled',
    (k) => {
      const { fixture, host, singleChip, multiChip } = setupRealGroups();
      const single = key(removeButton(singleChip), k);
      const multi = key(removeButton(multiChip), k);
      fixture.detectChanges();
      expect(single.defaultPrevented).toBe(false);
      expect(multi.defaultPrevented).toBe(false);
      expect(host.single()).toBeUndefined();
      expect(host.multi()).toEqual(['b']);
    },
  );

  it('Space and Enter on the chip itself still toggle, Delete deselects', () => {
    const { fixture, host, singleChip, multiChip } = setupRealGroups();
    expect(key(singleChip, ' ').defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(host.single()).toBe('a');
    key(multiChip, 'Delete');
    fixture.detectChanges();
    expect(host.multi()).toEqual([]);
  });

  it('a held Space toggles once', () => {
    const { fixture, host, multiChip } = setupRealGroups();
    key(multiChip, ' ');
    const repeat = key(multiChip, ' ', { repeat: true });
    fixture.detectChanges();
    expect(repeat.defaultPrevented).toBe(true);
    expect(host.multi()).toEqual([]);
  });

  it('a disabled chip cancels Space without toggling', () => {
    const { fixture, host, singleChip } = setupRealGroups();
    host.off.set(true);
    fixture.detectChanges();
    expect(key(singleChip, ' ').defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(host.single()).toBeUndefined();
  });

  it('a native button leaf activates once, through the browser click only', () => {
    const fixture = TestBed.createComponent(NativeButtonHost);
    fixture.detectChanges();
    const button = fixture.debugElement.query(By.directive(CngxChipInGroup))
      .nativeElement as HTMLButtonElement;
    const enter = key(button, 'Enter');
    const space = key(button, ' ');
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBe(false);
    expect(space.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.single()).toBeUndefined();
    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.single()).toBe('a');
  });
});

@Component({
  template: `
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="multi" [disabled]="groupOff()">
      <cngx-chip
        cngxChipInGroup
        [value]="'b'"
        [removable]="true"
        [disabled]="chipOff()"
        (remove)="removed.set(removed() + 1)"
        >B</cngx-chip
      >
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxMultiChipGroup, CngxChipInGroup],
})
class RemoveClickHost {
  multi = signal<string[]>(['b']);
  groupOff = signal(false);
  chipOff = signal(false);
  removed = signal(0);
}

const readonlyControl = signal<object | undefined>(undefined);

@Component({
  template: `
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="multi">
      <cngx-chip
        cngxChipInGroup
        [value]="'b'"
        [removable]="true"
        (remove)="removed.set(removed() + 1)"
        >B</cngx-chip
      >
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxMultiChipGroup, CngxChipInGroup],
  providers: [
    {
      provide: CNGX_FORM_FIELD_HOST,
      useValue: {
        showError: () => false,
        markAsTouched: () => undefined,
        readonly: () => true,
        control: readonlyControl,
      },
    },
  ],
})
class ReadonlyRemoveClickHost {
  multi = signal<string[]>(['b']);
  removed = signal(0);
}

function clickRemove(fixture: { nativeElement: HTMLElement; detectChanges: () => void }): void {
  const chip = fixture.nativeElement.querySelector('cngx-chip') as HTMLElement;
  removeButton(chip).click();
  fixture.detectChanges();
}

describe('CngxChipInGroup clicks on the remove button', () => {
  // These chips are [removable] on purpose; CNGX1087 has its own cases.
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('neither toggles the selection nor stays unhandled while enabled', () => {
    const fixture = TestBed.createComponent(RemoveClickHost);
    fixture.detectChanges();
    clickRemove(fixture);
    expect(fixture.componentInstance.multi()).toEqual(['b']);
    expect(fixture.componentInstance.removed()).toBe(1);
  });

  it.each([
    ['the chip is disabled', (h: RemoveClickHost) => h.chipOff.set(true)],
    ['the group is disabled', (h: RemoveClickHost) => h.groupOff.set(true)],
  ])('emits no (remove) and keeps the selection while %s', (_, lock) => {
    const fixture = TestBed.createComponent(RemoveClickHost);
    fixture.detectChanges();
    lock(fixture.componentInstance);
    fixture.detectChanges();
    clickRemove(fixture);
    expect(fixture.componentInstance.removed()).toBe(0);
    expect(fixture.componentInstance.multi()).toEqual(['b']);
  });

  it('emits no (remove) and keeps the selection while the group is readonly', () => {
    const fixture = TestBed.createComponent(ReadonlyRemoveClickHost);
    readonlyControl.set(
      fixture.debugElement.query(By.directive(CngxMultiChipGroup)).injector.get(CngxMultiChipGroup),
    );
    fixture.detectChanges();
    clickRemove(fixture);
    expect(fixture.componentInstance.removed()).toBe(0);
    expect(fixture.componentInstance.multi()).toEqual(['b']);
    readonlyControl.set(undefined);
  });
});

@Component({
  template: `
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="multi">
      <cngx-chip cngxChipInGroup [value]="'b'" [removable]="removable()">B</cngx-chip>
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxMultiChipGroup, CngxChipInGroup],
})
class WarnHost {
  multi = signal<string[]>([]);
  removable = signal(true);
}

describe('CngxChipInGroup on a removable chip (CNGX1087)', () => {
  async function warningsFor(removable: boolean): Promise<unknown[][]> {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(WarnHost);
    fixture.componentInstance.removable.set(removable);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.multi.set(['b']);
    fixture.detectChanges();
    await fixture.whenStable();
    const warnings = warnSpy.mock.calls.filter((call) => /^CNGX1087:/.test(String(call[0])));
    warnSpy.mockRestore();
    return warnings;
  }

  it('warns once for a removable chip', async () => {
    const warnings = await warningsFor(true);
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toMatch(
      /^CNGX1087: \[cngxChipInGroup\] does not support \[removable\]/,
    );
  });

  it('stays silent for a chip without [removable]', async () => {
    expect((await warningsFor(false)).length).toBe(0);
  });

  it('stays silent when ngDevMode is off, as in a production build', async () => {
    vi.stubGlobal('ngDevMode', false);
    try {
      expect((await warningsFor(true)).length).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

@Component({
  template: `
    <button class="before">Before</button>
    <cngx-chip-group label="Size" [(selected)]="single">
      @for (v of values; track v) {
        <cngx-chip cngxChipInGroup [value]="v" [disabled]="v === off()">{{ v }}</cngx-chip>
      }
    </cngx-chip-group>
  `,
  imports: [CngxChip, CngxChipGroup, CngxChipInGroup],
})
class SingleAnchorHost {
  readonly values = ['sm', 'md', 'lg'];
  single = signal<string | undefined>('lg');
  off = signal<string | null>(null);
}

@Component({
  template: `
    <cngx-multi-chip-group label="Tags" [(selectedValues)]="multi">
      @for (v of values; track v) {
        <cngx-chip cngxChipInGroup [value]="v">{{ v }}</cngx-chip>
      }
    </cngx-multi-chip-group>
  `,
  imports: [CngxChip, CngxMultiChipGroup, CngxChipInGroup],
})
class MultiAnchorHost {
  readonly values = ['a', 'b', 'c'];
  multi = signal<string[]>(['b', 'c']);
}

describe('CngxChipInGroup as the tab-stop anchor', () => {
  const attached: HTMLElement[] = [];
  afterEach(() => attached.splice(0).forEach((el) => el.remove()));

  function render<C>(cmp: new () => C) {
    const fixture = TestBed.createComponent(cmp);
    attached.push(document.body.appendChild(fixture.nativeElement as HTMLElement));
    const settle = (): void => {
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.detectChanges();
    };
    settle();
    const chips = (): HTMLElement[] =>
      fixture.debugElement
        .queryAll(By.directive(CngxChipInGroup))
        .map((d) => d.nativeElement as HTMLElement);
    const stops = (): string =>
      chips()
        .map((c) => c.getAttribute('tabindex'))
        .join(',');
    return { fixture, settle, chips, stops };
  }

  it('puts the tab stop on the selected chip of a single group, without NG0950 in @for', () => {
    const { stops, chips } = render(SingleAnchorHost);
    expect(stops()).toBe('-1,-1,0');
    expect(
      chips()
        .find((c) => c.getAttribute('tabindex') === '0')
        ?.textContent?.trim(),
    ).toBe('lg');
  });

  it('moves the tab stop with the selection while focus is outside', () => {
    const { fixture, settle, stops } = render(SingleAnchorHost);
    fixture.componentInstance.single.set('md');
    settle();
    expect(stops()).toBe('-1,0,-1');
  });

  it('puts the tab stop on the first selected chip of a multi group', () => {
    const { stops } = render(MultiAnchorHost);
    expect(stops()).toBe('-1,0,-1');
  });

  it('falls back to the first enabled chip when the selected chip is disabled', () => {
    const { fixture, settle, stops } = render(SingleAnchorHost);
    fixture.componentInstance.off.set('lg');
    settle();
    expect(stops()).toBe('0,-1,-1');
  });
});
