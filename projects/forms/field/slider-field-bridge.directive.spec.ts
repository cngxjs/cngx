import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { CNGX_CONTROL_VALUE, CngxSlider, CngxSliderTrack } from '@cngx/common/interactive';

import { CngxFormField } from './form-field.component';
import { CNGX_FORM_FIELD_CONTROL } from './form-field.token';
import { CngxSliderFieldBridge } from './slider-field-bridge.directive';
import { createMockField, type MockFieldRef } from './testing/mock-field';

@Component({
  template: `
    <cngx-form-field [field]="field">
      <cngx-slider cngxSliderFieldBridge [min]="0" [max]="100" [step]="5" aria-label="Volume" />
    </cngx-form-field>
  `,
  imports: [CngxFormField, CngxSlider, CngxSliderFieldBridge],
})
class Host {
  readonly _mock = createMockField<number>({ name: 'volume', value: 40 });
  readonly field = this._mock.accessor;
  readonly ref: MockFieldRef<number> = this._mock.ref;
}

function flush(fixture: { detectChanges: () => void }): void {
  TestBed.flushEffects();
  fixture.detectChanges();
  TestBed.flushEffects();
  fixture.detectChanges();
}

describe('CngxSliderFieldBridge', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host] });
  });

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    flush(fixture);
    const sliderDe = fixture.debugElement.query(By.directive(CngxSlider));
    return {
      fixture,
      brain: sliderDe.injector.get(CngxSliderTrack),
      bridge: sliderDe.injector.get(CngxSliderFieldBridge),
      ref: fixture.componentInstance.ref,
    };
  }

  it('provides CNGX_FORM_FIELD_CONTROL via the bridge', () => {
    const { fixture, bridge } = setup();
    const resolved = fixture.debugElement
      .query(By.directive(CngxSliderFieldBridge))
      .injector.get(CNGX_FORM_FIELD_CONTROL);
    expect(resolved).toBe(bridge);
  });

  it('syncs the initial field value into the slider', () => {
    const { brain } = setup();
    expect(brain.value()).toBe(40);
  });

  it('pushes external field mutation into the slider', () => {
    const { fixture, brain, ref } = setup();
    ref.value.set(75);
    flush(fixture);
    expect(brain.value()).toBe(75);
  });

  it('pushes internal slider movement back into the field', () => {
    const { fixture, brain, ref } = setup();
    brain.value.set(65);
    flush(fixture);
    expect(ref.value()).toBe(65);
  });

  it('skips a null or empty field value, keeps the slider value and seeds it on the next write', () => {
    const { fixture, brain, ref } = setup();
    const writable = ref.value as unknown as { set(v: unknown): void };
    writable.set(null);
    flush(fixture);
    expect(brain.value()).toBe(40);

    writable.set('');
    flush(fixture);
    expect(brain.value()).toBe(40);

    brain.value.set(45);
    flush(fixture);
    expect(ref.value()).toBe(45);
  });

  it('reads a numeric string field value as its number', () => {
    const { fixture, brain, ref } = setup();
    (ref.value as unknown as { set(v: unknown): void }).set('42');
    flush(fixture);
    expect(brain.value()).toBe(42);
  });

  it('provides CNGX_CONTROL_VALUE from the track and still syncs one ArrowRight once', () => {
    const { fixture, brain, ref } = setup();
    const sliderDe = fixture.debugElement.query(By.directive(CngxSlider));
    expect(sliderDe.injector.get(CNGX_CONTROL_VALUE)).toBe(brain);

    const writes: number[] = [];
    brain.value.subscribe((v) => writes.push(v));
    (sliderDe.nativeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    flush(fixture);
    expect(writes).toEqual([45]);
    expect(ref.value()).toBe(45);
  });

  it('is never empty (a numeric slider always has a value)', () => {
    const { bridge } = setup();
    expect(bridge.empty()).toBe(false);
  });

  it('ORs the field disabled state into the track and back out again', () => {
    const { fixture, brain, bridge, ref } = setup();
    expect(brain.isDisabled()).toBe(false);

    ref.disabled.set(true);
    flush(fixture);
    expect(bridge.disabled()).toBe(true);
    expect(brain.isDisabled()).toBe(true);

    ref.disabled.set(false);
    flush(fixture);
    expect(brain.isDisabled()).toBe(false);
  });

  it('reflects field disabled on the track host (aria-disabled, tabindex=-1)', () => {
    const { fixture, ref } = setup();
    const host = fixture.debugElement.query(By.directive(CngxSlider)).nativeElement as HTMLElement;
    expect(host.getAttribute('aria-disabled')).toBeNull();
    expect(host.getAttribute('tabindex')).toBe('0');

    ref.disabled.set(true);
    flush(fixture);
    expect(host.getAttribute('aria-disabled')).toBe('true');
    expect(host.getAttribute('tabindex')).toBe('-1');
  });

  it('reflects errorState from the presenter', () => {
    const { fixture, bridge, ref } = setup();
    expect(bridge.errorState()).toBe(false);
    ref.invalid.set(true);
    ref.touched.set(true);
    flush(fixture);
    expect(bridge.errorState()).toBe(true);
  });
});

// Characterises the mount-time init-push: a numeric slider is never empty, so
// when it mounts over an undefined field it seeds that field with its own
// value. This guards against a symmetric field<->control migration silently
// dropping the write (field stays undefined) - the Field->Slider read skips a
// non-finite field, but the Slider->Field write must still fire.
@Component({
  selector: 'empty-slider-host',
  template: `
    <cngx-form-field [field]="field">
      <cngx-slider cngxSliderFieldBridge [min]="0" [max]="100" [step]="5" aria-label="Volume" />
    </cngx-form-field>
  `,
  imports: [CngxFormField, CngxSlider, CngxSliderFieldBridge],
})
class EmptyHost {
  readonly _mock = createMockField<number>({ name: 'volume' });
  readonly field = this._mock.accessor;
  readonly ref: MockFieldRef<number> = this._mock.ref;
  constructor() {
    this.ref.value.set(undefined as unknown as number);
  }
}

describe('CngxSliderFieldBridge - empty field mount', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EmptyHost] });
  });

  it('seeds an undefined field with the slider value on mount', () => {
    const fixture = TestBed.createComponent(EmptyHost);
    fixture.detectChanges();
    flush(fixture);
    expect(fixture.componentInstance.ref.value()).toBe(0);
  });
});
