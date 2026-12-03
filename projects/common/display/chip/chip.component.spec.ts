import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CNGX_ICON_CHECK, CNGX_ICON_X } from '@cngx/utils';
import { describe, expect, it } from 'vitest';

import { CNGX_CHIP_LEAF } from './chip-leaf.token';
import { CngxChip } from './chip.component';

@Component({
  template: `
    <cngx-chip
      [removable]="removable()"
      [removeAriaLabel]="ariaLabel"
      [id]="chipId"
      (remove)="removeCount.set(removeCount() + 1)"
    >
      Rot
    </cngx-chip>
  `,
  imports: [CngxChip],
})
class Host {
  readonly removable = signal<boolean>(true);
  readonly removeCount = signal<number>(0);
  ariaLabel = 'Remove Red';
  chipId: string | null = null;
}

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
}

describe('CngxChip', () => {
  it('projects label content', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const label: HTMLElement = fixture.nativeElement.querySelector('.cngx-chip__label');
    expect(label.textContent!.trim()).toBe('Rot');
  });

  it('renders close button only when removable() is true', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    expect(fixture.nativeElement.querySelector('.cngx-chip__remove')).not.toBeNull();

    fixture.componentInstance.removable.set(false);
    flush(fixture);
    expect(fixture.nativeElement.querySelector('.cngx-chip__remove')).toBeNull();
  });

  it('emits (remove) when close button is clicked', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.cngx-chip__remove');
    btn.click();
    flush(fixture);
    expect(fixture.componentInstance.removeCount()).toBe(1);
  });

  it('passes removeAriaLabel through to the close button', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.cngx-chip__remove');
    expect(btn.getAttribute('aria-label')).toBe('Remove Red');
  });

  it('gives the label span the host id plus "-label", auto id and consumer id', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const host: HTMLElement = fixture.nativeElement.querySelector('cngx-chip');
    const label: HTMLElement = fixture.nativeElement.querySelector('.cngx-chip__label');
    expect(host.id).not.toBe('');
    expect(label.id).toBe(`${host.id}-label`);

    const consumer = TestBed.createComponent(Host);
    consumer.componentInstance.chipId = 'my-chip';
    flush(consumer);
    expect(consumer.nativeElement.querySelector('cngx-chip').id).toBe('my-chip');
    expect(consumer.nativeElement.querySelector('.cngx-chip__label').id).toBe('my-chip-label');
  });

  it('host element receives an auto-generated id when none is supplied', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const host: HTMLElement = fixture.nativeElement.querySelector('cngx-chip');
    expect(host.getAttribute('id')).toMatch(/^cngx-chip-\d+$/);
  });

  it('honors a consumer-supplied id', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.chipId = 'my-tag-1';
    flush(fixture);
    const host: HTMLElement = fixture.nativeElement.querySelector('cngx-chip');
    expect(host.getAttribute('id')).toBe('my-tag-1');
  });

  it('falls back to the auto id on an empty [id] binding and a bare id attribute', () => {
    const empty = TestBed.createComponent(Host);
    empty.componentInstance.chipId = '';
    flush(empty);
    const host: HTMLElement = empty.nativeElement.querySelector('cngx-chip');
    expect(host.getAttribute('id')).toMatch(/^cngx-chip-\d+$/);
    expect(empty.nativeElement.querySelector('.cngx-chip__label').id).toBe(`${host.id}-label`);

    @Component({
      template: `<cngx-chip id>Bare</cngx-chip>`,
      imports: [CngxChip],
    })
    class BareIdHost {}
    const bare = TestBed.createComponent(BareIdHost);
    flush(bare);
    expect(bare.nativeElement.querySelector('cngx-chip').getAttribute('id')).toMatch(
      /^cngx-chip-\d+$/,
    );
  });

  it('draws the default close glyph from the shared X icon, hidden from AT', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const svg = fixture.nativeElement.querySelector('.cngx-chip__remove > svg') as SVGElement;
    expect(svg.classList.contains('cngx-chip__remove-icon')).toBe(true);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(CNGX_ICON_X.d);
  });

  it('renders one leading check glyph, hidden from AT, without touching the name', () => {
    @Component({
      template: `<cngx-chip aria-selected="true" role="option">Rot</cngx-chip>`,
      imports: [CngxChip],
    })
    class SelectedHost {}
    TestBed.configureTestingModule({ imports: [SelectedHost] });
    const fixture = TestBed.createComponent(SelectedHost);
    flush(fixture);
    const host: HTMLElement = fixture.nativeElement.querySelector('.cngx-chip');
    const checks = host.querySelectorAll('svg.cngx-chip__check');
    expect(checks).toHaveLength(1);
    const check = checks[0];
    expect(check.getAttribute('aria-hidden')).toBe('true');
    expect(check.getAttribute('focusable')).toBe('false');
    expect(check.querySelector('path')?.getAttribute('d')).toBe(CNGX_ICON_CHECK.d);
    expect(check.nextElementSibling?.classList.contains('cngx-chip__label')).toBe(true);
    // The name from content skips aria-hidden subtrees; the glyph contributes nothing.
    const named = host.cloneNode(true) as HTMLElement;
    named.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
    expect(named.textContent!.trim()).toBe('Rot');
    expect(check.textContent!.trim()).toBe('');
  });

  it('renders projected [cngxChipClose] content instead of the default X glyph', () => {
    @Component({
      template: `
        <cngx-chip [removable]="true">
          Custom
          <span cngxChipClose class="my-close">dismiss</span>
        </cngx-chip>
      `,
      imports: [CngxChip],
    })
    class CloseSlotHost {}
    TestBed.configureTestingModule({ imports: [CloseSlotHost] });
    const fixture = TestBed.createComponent(CloseSlotHost);
    flush(fixture);
    const button: HTMLElement = fixture.nativeElement.querySelector('.cngx-chip__remove');
    expect(button).not.toBeNull();
    expect(button.querySelector('.my-close')).not.toBeNull();
    // The default X fallback is not rendered when the slot is filled.
    expect(button.textContent).toContain('dismiss');
    expect(button.querySelector('.cngx-chip__remove-icon')).toBeNull();
  });
});

@Directive({
  selector: '[testChipLeaf]',
  standalone: true,
  providers: [{ provide: CNGX_CHIP_LEAF, useExisting: TestChipLeaf }],
})
class TestChipLeaf {
  readonly removeLocked = signal(false);
}

@Component({
  template: `
    <cngx-chip testChipLeaf [removable]="removable()" (remove)="removeCount.set(removeCount() + 1)"
      >Leaf</cngx-chip
    >
  `,
  imports: [CngxChip, TestChipLeaf],
})
class LeafHost {
  readonly removable = signal<boolean>(true);
  readonly removeCount = signal<number>(0);
}

function setupLeaf() {
  const fixture = TestBed.createComponent(LeafHost);
  flush(fixture);
  const chip: HTMLElement = fixture.nativeElement.querySelector('cngx-chip');
  const leaf = fixture.debugElement.children[0].injector.get(TestChipLeaf);
  return {
    fixture,
    chip,
    leaf,
    btn: () => chip.querySelector<HTMLButtonElement>('.cngx-chip__remove')!,
  };
}

function clickEvent(type: 'click' | 'mousedown'): MouseEvent {
  return new MouseEvent(type, { bubbles: true, cancelable: true });
}

describe('CngxChip inside an interactive leaf', () => {
  it('a bare chip keeps a real, tabbable close button', () => {
    const fixture = TestBed.createComponent(Host);
    flush(fixture);
    const chip: HTMLElement = fixture.nativeElement.querySelector('cngx-chip');
    const btn = chip.querySelector<HTMLButtonElement>('.cngx-chip__remove')!;
    expect(btn.hasAttribute('tabindex')).toBe(false);
    expect(btn.hasAttribute('aria-hidden')).toBe(false);
    expect(chip.hasAttribute('aria-keyshortcuts')).toBe(false);
    const down = clickEvent('mousedown');
    btn.dispatchEvent(down);
    const click = clickEvent('click');
    btn.dispatchEvent(click);
    expect(down.defaultPrevented).toBe(false);
    expect(click.defaultPrevented).toBe(false);
  });

  it('takes the close button out of the tab order and the accessibility tree', () => {
    const { btn } = setupLeaf();
    expect(btn().getAttribute('tabindex')).toBe('-1');
    expect(btn().getAttribute('aria-hidden')).toBe('true');
  });

  it('prevents mousedown on the close button so focus stays on the chip', () => {
    const { btn } = setupLeaf();
    const down = clickEvent('mousedown');
    btn().dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });

  it('marks the close-button click handled and emits (remove) while unlocked', () => {
    const { fixture, btn } = setupLeaf();
    const click = clickEvent('click');
    btn().dispatchEvent(click);
    flush(fixture);
    expect(click.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.removeCount()).toBe(1);
  });

  it('stays silent while the leaf is locked, the click still marked handled', () => {
    const { fixture, leaf, btn } = setupLeaf();
    leaf.removeLocked.set(true);
    flush(fixture);
    const click = clickEvent('click');
    btn().dispatchEvent(click);
    flush(fixture);
    expect(click.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.removeCount()).toBe(0);
  });

  it('announces Delete Backspace only while removable and unlocked', () => {
    const { fixture, chip, leaf } = setupLeaf();
    expect(chip.getAttribute('aria-keyshortcuts')).toBe('Delete Backspace');
    leaf.removeLocked.set(true);
    flush(fixture);
    expect(chip.hasAttribute('aria-keyshortcuts')).toBe(false);
    leaf.removeLocked.set(false);
    fixture.componentInstance.removable.set(false);
    flush(fixture);
    expect(chip.hasAttribute('aria-keyshortcuts')).toBe(false);
  });
});
