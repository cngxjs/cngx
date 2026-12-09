/// <reference types="@vitest/browser-playwright" />

import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

import { CngxSelectOption } from './option.component';

// Runs in a real Chromium (the `test-geometry` target) against the shipped
// select-base stylesheet. The shell projects declarative `<cngx-option>` hosts,
// which carry the atom class `cngx-option--highlighted` but not
// `.cngx-select__option`. The forced-colors highlight rule keys on the atom
// class, so a highlighted shell option paints the Highlight pair without the
// `@cngx/common` listbox stylesheet on the page (I5 / verify-first). The
// listbox sheet has its own unlayered forced cursor rule (a CanvasText ring);
// loaded after `select-base.css` it must not take over the shell option.

@Component({
  selector: 'cngx-option-forced-host',
  standalone: true,
  imports: [CngxSelectOption],
  styleUrls: ['../shared/select-base.css'],
  encapsulation: ViewEncapsulation.None,
  template: `<cngx-option class="probe" [value]="'red'">Red</cngx-option>`,
})
class Host {}

@Component({
  selector: 'cngx-option-forced-skin-last-host',
  standalone: true,
  imports: [CngxSelectOption],
  styleUrls: ['../shared/select-base.css', '../../../common/theming/components/cngx-listbox.css'],
  encapsulation: ViewEncapsulation.None,
  template: `
    <cngx-option class="probe" [value]="'red'">Red</cngx-option>
    <cngx-option class="disabled" [value]="'green'" [disabled]="true">Green</cngx-option>
  `,
})
class SkinLastHost {}

@Component({
  selector: 'cngx-option-forced-disabled-host',
  standalone: true,
  imports: [CngxSelectOption],
  styleUrls: ['../shared/select-base.css'],
  encapsulation: ViewEncapsulation.None,
  template: `<cngx-option class="disabled" [value]="'green'" [disabled]="true">Green</cngx-option>`,
})
class DisabledHost {}

function mountHost(host: typeof Host | typeof SkinLastHost | typeof DisabledHost): HTMLElement {
  const fixture = TestBed.createComponent(host);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  return mountedRoot;
}

function systemColours(): { highlight: string; highlightText: string; grayText: string } {
  const probe = document.createElement('span');
  probe.style.backgroundColor = 'Highlight';
  probe.style.color = 'HighlightText';
  probe.style.borderColor = 'GrayText';
  document.body.appendChild(probe);
  const colours = {
    highlight: computedValue(probe, 'background-color'),
    highlightText: computedValue(probe, 'color'),
    grayText: computedValue(probe, 'border-top-color'),
  };
  probe.remove();
  return colours;
}

async function forceColours(): Promise<void> {
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'forced-colors', value: 'active' }],
  });
}

let mountedRoot: HTMLElement | null = null;

afterEach(async () => {
  mountedRoot?.remove();
  mountedRoot = null;
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

describe('declarative option forced-colors highlight', () => {
  it('paints a highlighted declarative option in the Highlight pair', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    const fixture = TestBed.createComponent(Host);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();

    const option = mountedRoot.querySelector<HTMLElement>('.probe')!;
    option.classList.add('cngx-option--highlighted');

    const probe = document.createElement('span');
    probe.style.backgroundColor = 'Highlight';
    probe.style.color = 'HighlightText';
    document.body.appendChild(probe);
    const highlight = computedValue(probe, 'background-color');
    const highlightText = computedValue(probe, 'color');
    probe.remove();

    expect(computedValue(option, 'background-color')).toBe(highlight);
    expect(computedValue(option, 'color')).toBe(highlightText);
    // The normal-mode rule draws the ring too; forced colors recolour it.
    expect(computedValue(option, 'outline-style')).toBe('solid');
    expect(computedValue(option, 'outline-color')).toBe(highlightText);
  });

  it('keeps the HighlightText ring when the listbox sheet loads after select-base', async () => {
    await forceColours();
    const root = mountHost(SkinLastHost);
    const option = root.querySelector<HTMLElement>('.probe')!;
    option.classList.add('cngx-option--highlighted');
    const { highlight, highlightText } = systemColours();

    expect(computedValue(option, 'background-color')).toBe(highlight);
    expect(computedValue(option, 'outline-color')).toBe(highlightText);
  });

  it.each([
    ['select-base only', DisabledHost],
    ['listbox sheet last', SkinLastHost],
  ] as const)('keeps GrayText on a disabled highlighted option (%s)', async (_order, host) => {
    await forceColours();
    const root = mountHost(host);
    const option = root.querySelector<HTMLElement>('.disabled')!;
    option.classList.add('cngx-option--highlighted');
    const { grayText } = systemColours();

    expect(option.getAttribute('aria-disabled')).toBe('true');
    expect(computedValue(option, 'color')).toBe(grayText);
  });
});
