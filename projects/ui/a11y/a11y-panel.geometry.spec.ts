import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CngxLiveAnnouncer } from '@cngx/common/a11y';
import { provideA11yPreferences } from '@cngx/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CngxA11yPanel } from './a11y-panel.component';

// Runs in a real Chromium (the `test-geometry` target): jsdom has no layout.
// The panel sits in a card as narrow as a 360px viewport leaves it; its
// segment rows must fit, also with the check of a checked segment.

@Component({
  selector: 'a11y-panel-geometry-host',
  imports: [CngxA11yPanel],
  styleUrls: ['../../common/theming/components/cngx-button-toggle.css'],
  encapsulation: ViewEncapsulation.None,
  template: `<div style="inline-size: 240px"><cngx-a11y-panel /></div>`,
})
class NarrowHost {}

let mountedRoot: HTMLElement | null = null;

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
  for (const name of ['data-density', 'data-text-size', 'data-motion', 'data-contrast']) {
    document.documentElement.removeAttribute(name);
  }
});

describe('CngxA11yPanel geometry', () => {
  it('fits every segment row into a narrow card', () => {
    TestBed.configureTestingModule({
      providers: [
        provideA11yPreferences(),
        { provide: CngxLiveAnnouncer, useValue: { announce: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(NarrowHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    TestBed.flushEffects();

    const groups = Array.from(
      mountedRoot.querySelectorAll<HTMLElement>('.cngx-a11y-panel__group'),
    );
    expect(groups.length).toBe(4);
    for (const group of groups) {
      const groupBox = group.getBoundingClientRect();
      const last = group.lastElementChild!.getBoundingClientRect();
      expect(last.right, group.getAttribute('aria-labelledby') ?? '').toBeLessThanOrEqual(
        groupBox.right + 0.5,
      );
    }
  });
});
