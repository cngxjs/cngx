import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { computedValue, rasterise } from '@cngx/testing/geometry';
import { afterEach, describe, expect, it } from 'vitest';

import { CngxToggle } from './toggle.component';

// Runs in a real Chromium (the `test-geometry` target). The `@scope
// (.cngx-toggle)` block (toggle.component.css:259) lays the track + label on
// one inline-flex line, floors the block axis to `--cngx-target-min`, sizes a
// rigid track that hosts an absolutely-positioned thumb, and reverses the row
// under `--label-before`. jsdom reports `''` for every read.

let mountedRoot: HTMLElement | null = null;

@Component({
  standalone: true,
  imports: [CngxToggle],
  template: `<cngx-toggle [labelPosition]="labelPosition">Notify</cngx-toggle>`,
})
class ToggleHost {
  labelPosition: 'before' | 'after' = 'after';
}

function mount(labelPosition: 'before' | 'after' = 'after'): HTMLElement {
  const fixture = TestBed.createComponent(ToggleHost);
  fixture.componentInstance.labelPosition = labelPosition;
  mountedRoot = fixture.nativeElement as HTMLElement;
  document.body.appendChild(mountedRoot);
  fixture.detectChanges();
  const host = mountedRoot.querySelector('.cngx-toggle');
  if (!host) {
    throw new Error('cngx-toggle did not render');
  }
  return host as HTMLElement;
}

function query(root: HTMLElement, selector: string): HTMLElement {
  const el = root.querySelector(selector);
  if (!el) {
    throw new Error(`${selector} did not render`);
  }
  return el as HTMLElement;
}

@Component({
  standalone: true,
  imports: [CngxToggle],
  template: `
    <cngx-toggle class="toggle-default" [value]="true">Default</cngx-toggle>
    <div style="--cngx-color-primary: oklch(0.55 0.15 250)">
      <cngx-toggle class="toggle-branded" [value]="true">Branded</cngx-toggle>
    </div>
  `,
})
class CheckedToggleHost {}

// Track and thumb tokens are read on the __track / __thumb descendants, so a
// consumer SET on the host only reaches them through inheritance.
@Component({
  standalone: true,
  imports: [CngxToggle],
  template: `
    <cngx-toggle
      [value]="true"
      style="
        --cngx-toggle-track-bg-on: rgb(255, 0, 0);
        --cngx-toggle-track-width: 3rem;
        --cngx-toggle-track-height: 2rem;
        --cngx-toggle-track-radius: 4px;
        --cngx-toggle-thumb-size: 1.5rem;
        --cngx-toggle-thumb-travel: 1.5rem;
        --cngx-toggle-thumb-bg: rgb(0, 0, 255);
        --cngx-toggle-thumb-shadow: none;
      "
      >Host tokens</cngx-toggle
    >
  `,
})
class HostTokenToggleHost {}

@Component({
  standalone: true,
  imports: [CngxToggle],
  template: `
    <cngx-toggle class="toggle-on" [value]="true">On</cngx-toggle>
    <cngx-toggle class="toggle-off" [value]="false">Off</cngx-toggle>
  `,
})
class RtlToggleHost {}

// The track outline is an inset shadow from two tokens; the outlined twin sits
// next to a plain one so the thumb positions can be compared.
@Component({
  standalone: true,
  imports: [CngxToggle],
  template: `
    <cngx-toggle class="toggle-plain">Plain</cngx-toggle>
    <cngx-toggle
      class="toggle-outlined"
      style="--cngx-toggle-track-outline-width: 2px; --cngx-toggle-track-outline-color: rgb(255, 0, 0)"
      >Outlined</cngx-toggle
    >
  `,
})
class OutlineToggleHost {}

afterEach(() => {
  mountedRoot?.remove();
  mountedRoot = null;
  document.documentElement.removeAttribute('dir');
});

describe('CngxToggle geometry', () => {
  it('lays the track and label on one inline-flex line', () => {
    const host = mount();
    expect(computedValue(host, 'display')).toBe('inline-flex');
    expect(computedValue(host, 'align-items')).toBe('center');
    // Only the block axis is floored - the track is intrinsically wide.
    host.style.setProperty('--cngx-target-min', '44px');
    expect(computedValue(host, 'min-block-size')).toBe('44px');
  });

  it('anchors the thumb inside a rigid track', () => {
    const host = mount();
    const track = query(host, '.cngx-toggle__track');
    expect(computedValue(track, 'position')).toBe('relative');
    expect(computedValue(track, 'flex-grow')).toBe('0');
    expect(computedValue(track, 'flex-shrink')).toBe('0');
    // The thumb is absolutely placed against the track.
    expect(computedValue(query(host, '.cngx-toggle__thumb'), 'position')).toBe('absolute');
  });

  it('reverses the row under label-before', () => {
    const host = mount('before');
    expect(computedValue(host, 'flex-direction')).toBe('row-reverse');
  });

  // The on-track falls back to the primary at the use site; a registered
  // initial-value would shadow that fallback and paint Ember under any brand.
  it('paints the checked track with the primary in scope', () => {
    const fixture = TestBed.createComponent(CheckedToggleHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const trackBg = (selector: string): string =>
      computedValue(
        query(mountedRoot as HTMLElement, `${selector} .cngx-toggle__track`),
        'background-color',
      );
    expect(rasterise(trackBg('.toggle-branded'))).toEqual(rasterise('oklch(0.55 0.15 250)'));
    expect(rasterise(trackBg('.toggle-default'))).toEqual(rasterise('oklch(0.66 0.19 50)'));
  });

  it('carries track and thumb tokens set on the host to the descendants', () => {
    const fixture = TestBed.createComponent(HostTokenToggleHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const track = query(mountedRoot, '.cngx-toggle__track');
    const thumb = query(mountedRoot, '.cngx-toggle__thumb');
    expect(rasterise(computedValue(track, 'background-color'))).toEqual(
      rasterise('rgb(255, 0, 0)'),
    );
    expect(computedValue(track, 'inline-size')).toBe('48px');
    expect(computedValue(track, 'block-size')).toBe('32px');
    expect(computedValue(track, 'border-top-left-radius')).toBe('4px');
    expect(computedValue(thumb, 'inline-size')).toBe('24px');
    expect(computedValue(thumb, 'transform')).toBe('matrix(1, 0, 0, 1, 24, 0)');
    expect(rasterise(computedValue(thumb, 'background-color'))).toEqual(
      rasterise('rgb(0, 0, 255)'),
    );
    expect(computedValue(thumb, 'box-shadow')).toBe('none');
    // The inset is derived on the host from the same height and size, so the
    // thumb stays centred in the track instead of overflowing it.
    expect(computedValue(thumb, 'inset-block-start')).toBe('4px');
  });
});

describe('CngxToggle track outline', () => {
  function mountOutline(): HTMLElement {
    const fixture = TestBed.createComponent(OutlineToggleHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    return mountedRoot;
  }

  it('draws no outline by default', () => {
    const root = mountOutline();
    const track = query(root, '.toggle-plain .cngx-toggle__track');
    expect(computedValue(track, '--cngx-toggle-track-outline-width')).toBe('0px');
    expect(rasterise(computedValue(track, '--cngx-toggle-track-outline-color'))).toEqual(
      rasterise('transparent'),
    );
    // The shadow resolves to a zero-spread transparent inset: nothing paints.
    expect(computedValue(track, 'box-shadow')).toBe('rgba(0, 0, 0, 0) 0px 0px 0px 0px inset');
  });

  it('draws a set outline inside the track without moving the thumb or growing the track', () => {
    const root = mountOutline();
    const plainTrack = query(root, '.toggle-plain .cngx-toggle__track');
    const track = query(root, '.toggle-outlined .cngx-toggle__track');
    expect(computedValue(track, 'box-shadow')).toBe('rgb(255, 0, 0) 0px 0px 0px 2px inset');
    expect(computedValue(track, 'border-top-width')).toBe('0px');
    expect(computedValue(track, 'inline-size')).toBe(computedValue(plainTrack, 'inline-size'));
    expect(computedValue(track, 'block-size')).toBe(computedValue(plainTrack, 'block-size'));

    const offset = (selector: string): number[] => {
      const t = query(root, `${selector} .cngx-toggle__track`).getBoundingClientRect();
      const th = query(root, `${selector} .cngx-toggle__thumb`).getBoundingClientRect();
      return [th.left - t.left, th.top - t.top, th.width, th.height];
    };
    expect(offset('.toggle-outlined')).toEqual(offset('.toggle-plain'));
  });
});

// The focus and track radii are registered with a fixed initial, so a use-site
// fallback never paints: the theme reaches them only through the SET.
describe('CngxToggle theme-derived radii', () => {
  it('derives the focus radius from the sm radius and the track radius from the pill radius', () => {
    const host = mount();
    mountedRoot!.style.setProperty('--cngx-radius-sm', '5px');
    mountedRoot!.style.setProperty('--cngx-radius-pill', '6px');
    expect(computedValue(host, '--cngx-toggle-focus-radius')).toBe('5px');
    expect(computedValue(query(host, '.cngx-toggle__track'), 'border-top-left-radius')).toBe('6px');
  });

  it('paints the focus ring with the primary in scope', () => {
    const host = mount();
    mountedRoot!.style.setProperty('--cngx-color-primary', 'rgb(0, 0, 200)');
    expect(computedValue(host, '--cngx-toggle-focus-outline')).toBe('2px solid rgb(0, 0, 200)');
  });
});

describe('CngxToggle under dir=rtl', () => {
  it('moves the checked thumb toward the inline end and keeps it in the track', () => {
    document.documentElement.dir = 'rtl';
    const fixture = TestBed.createComponent(RtlToggleHost);
    mountedRoot = fixture.nativeElement as HTMLElement;
    document.body.appendChild(mountedRoot);
    fixture.detectChanges();
    const on = query(mountedRoot, '.toggle-on');
    const off = query(mountedRoot, '.toggle-off');
    const thumbEl = query(on, '.cngx-toggle__thumb');
    expect(computedValue(thumbEl, 'transform')).toBe('matrix(1, 0, 0, 1, -16, 0)');

    const thumb = thumbEl.getBoundingClientRect();
    const track = query(on, '.cngx-toggle__track').getBoundingClientRect();
    expect(thumb.left).toBeGreaterThanOrEqual(track.left);
    expect(thumb.right).toBeLessThanOrEqual(track.right);
    const checkedEndInset = thumb.left - track.left;
    expect(Math.abs(checkedEndInset - (thumb.top - track.top))).toBeLessThanOrEqual(1);

    const offThumb = query(off, '.cngx-toggle__thumb').getBoundingClientRect();
    const offTrack = query(off, '.cngx-toggle__track').getBoundingClientRect();
    expect(Math.abs(checkedEndInset - (offTrack.right - offThumb.right))).toBeLessThanOrEqual(1);
  });
});
