import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CngxLiveAnnouncer } from '@cngx/common/a11y';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CngxErrorSource } from '../error-source/error-source.directive';
import { CngxErrorAggregator } from './error-aggregator.directive';

// Runs in a real Chromium (the `test-geometry` target): `checkVisibility()`
// and the layout it reads do not exist in jsdom.

@Component({
  selector: 'cngx-error-aggregator-geometry-host',
  standalone: true,
  imports: [CngxErrorAggregator, CngxErrorSource],
  template: `
    <div [attr.hidden]="wrapper() === 'hidden' ? '' : null" [style.visibility]="visibility()">
      <section cngxErrorAggregator [style.display]="hostDisplay()">
        <span [cngxErrorSource]="'a'" [when]="aOn()" [label]="'A failed'"></span>
      </section>
    </div>
  `,
})
class GeometryHost {
  readonly aOn = signal(false);
  readonly wrapper = signal<'plain' | 'hidden' | 'invisible'>('plain');
  readonly hostDisplay = signal<string | null>(null);
  readonly visibility = (): string | null => (this.wrapper() === 'invisible' ? 'hidden' : null);
}

let mountedRoot: HTMLElement | null = null;

async function mount(configure: (host: GeometryHost) => void) {
  const announce = vi.spyOn(TestBed.inject(CngxLiveAnnouncer), 'announce');
  const fixture = TestBed.createComponent(GeometryHost);
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  configure(fixture.componentInstance);
  fixture.detectChanges();
  await fixture.whenStable();
  const host = mountedRoot.querySelector('section') as HTMLElement;
  const region = host.querySelector('span[aria-live]') as HTMLSpanElement;

  fixture.componentInstance.aOn.set(true);
  fixture.detectChanges();
  await fixture.whenStable();
  return { announce, host, region };
}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
});

describe('CngxErrorAggregator hidden region fallback, real browser', () => {
  it('keeps speaking through its region on a display: contents host', async () => {
    const { announce, host, region } = await mount((h) => h.hostDisplay.set('contents'));

    expect(host.checkVisibility()).toBe(false);
    expect(region.checkVisibility({ visibilityProperty: true })).toBe(true);
    expect(announce).not.toHaveBeenCalled();
    expect(region.textContent).toBe('A failed');
  });

  it('hands the text to the announcer under a [hidden] ancestor', async () => {
    const { announce, host, region } = await mount((h) => h.wrapper.set('hidden'));

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('A failed', 'polite', host);
    expect(region.textContent).toBe('');
  });

  it('hands the text to the announcer under a visibility: hidden ancestor', async () => {
    const { announce, host, region } = await mount((h) => h.wrapper.set('invisible'));

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('A failed', 'polite', host);
    expect(region.textContent).toBe('');
  });
});
