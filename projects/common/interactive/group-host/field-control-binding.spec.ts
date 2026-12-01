import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CNGX_FORM_FIELD_HOST } from '@cngx/core/tokens';
import { describe, expect, it, vi } from 'vitest';

import { injectFieldControlBinding } from './field-control-binding';

function makeHost(control: object | undefined) {
  return {
    showError: signal(true),
    markAsTouched: vi.fn(),
    control: signal<object | undefined>(control),
    labelId: signal('field-label'),
    describedBy: signal('field-hint'),
    errorId: signal('field-error'),
    required: signal(true),
    disabled: signal(true),
    readonly: signal(true),
  };
}

function setup(control: () => object | null | undefined, host?: ReturnType<typeof makeHost>) {
  TestBed.configureTestingModule({
    providers: host ? [{ provide: CNGX_FORM_FIELD_HOST, useValue: host }] : [],
  });
  return TestBed.runInInjectionContext(() => injectFieldControlBinding(control));
}

describe('injectFieldControlBinding', () => {
  it('outside a field every channel is false or null', () => {
    const own = {};
    const field = setup(() => own);
    expect(field.host).toBeNull();
    expect(field.isFieldControl()).toBe(false);
    expect(field.showError()).toBe(false);
    expect(field.labelledBy()).toBeNull();
    expect(field.describedBy()).toBeNull();
    expect(field.errorMessage()).toBeNull();
    expect(field.required()).toBe(false);
    expect(field.disabled()).toBe(false);
    expect(field.readonly()).toBe(false);
  });

  it('a field that discovered another control gives nothing, even while it shows an error', () => {
    const own = {};
    const host = makeHost({});
    const field = setup(() => own, host);
    expect(host.showError()).toBe(true);
    expect(field.host).toBe(host);
    expect(field.isFieldControl()).toBe(false);
    expect(field.showError()).toBe(false);
    expect(field.labelledBy()).toBeNull();
    expect(field.describedBy()).toBeNull();
    expect(field.errorMessage()).toBeNull();
    expect(field.required()).toBe(false);
    expect(field.disabled()).toBe(false);
    expect(field.readonly()).toBe(false);
  });

  it('a field that discovered this control drives every channel', () => {
    const own = {};
    const host = makeHost(own);
    const field = setup(() => own, host);
    expect(field.isFieldControl()).toBe(true);
    expect(field.showError()).toBe(true);
    expect(field.labelledBy()).toBe('field-label');
    expect(field.describedBy()).toBe('field-hint');
    expect(field.errorMessage()).toBe('field-error');
    expect(field.required()).toBe(true);
    expect(field.disabled()).toBe(true);
    expect(field.readonly()).toBe(true);

    host.showError.set(false);
    host.describedBy.set('');
    host.required.set(false);
    host.disabled.set(false);
    host.readonly.set(false);
    expect(field.showError()).toBe(false);
    expect(field.errorMessage()).toBeNull();
    expect(field.describedBy()).toBeNull();
    expect(field.required()).toBe(false);
    expect(field.disabled()).toBe(false);
    expect(field.readonly()).toBe(false);
  });

  it('follows the field when it discovers this control later', () => {
    const own = {};
    const host = makeHost(undefined);
    const field = setup(() => own, host);
    expect(field.isFieldControl()).toBe(false);
    host.control.set(own);
    expect(field.isFieldControl()).toBe(true);
    expect(field.describedBy()).toBe('field-hint');
  });

  it('does not call the control thunk while the field has discovered no control', () => {
    const own = {};
    const lookup = vi.fn(() => own);
    const host = makeHost(undefined);
    const field = setup(lookup, host);
    expect(field.isFieldControl()).toBe(false);
    expect(field.describedBy()).toBeNull();
    expect(lookup).not.toHaveBeenCalled();

    host.control.set(own);
    expect(field.isFieldControl()).toBe(true);
    expect(lookup).toHaveBeenCalled();
  });
});
