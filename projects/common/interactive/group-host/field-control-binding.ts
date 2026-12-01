import { computed, inject, type Signal } from '@angular/core';
import { CNGX_FORM_FIELD_HOST, type CngxFormFieldHostContract } from '@cngx/core/tokens';

/**
 * What a form-control atom takes from a surrounding `cngx-form-field`.
 * Every channel is gated on {@link CngxFieldControlBinding.isFieldControl}.
 * @internal
 */
export interface CngxFieldControlBinding {
  /** The injected field host, or `null` outside any `cngx-form-field`. */
  readonly host: CngxFormFieldHostContract | null;
  /** `true` while the field discovered this atom as its control. */
  readonly isFieldControl: Signal<boolean>;
  /** The field's `showError()` while this atom is its control, else `false`. */
  readonly showError: Signal<boolean>;
  /** The field's label id while this atom is its control, else `null`. */
  readonly labelledBy: Signal<string | null>;
  /** The field's `aria-describedby` ids while this atom is its control, else `null`. */
  readonly describedBy: Signal<string | null>;
  /** The field's error id while this atom is its control and errors show, else `null`. */
  readonly errorMessage: Signal<string | null>;
  /** Whether this atom is the control of a required field. */
  readonly required: Signal<boolean>;
  /** Whether this atom is the control of a disabled field. */
  readonly disabled: Signal<boolean>;
  /** Whether this atom is the control of a readonly field. */
  readonly readonly: Signal<boolean>;
}

/**
 * The one "is this atom the control the surrounding field discovered?"
 * check, plus the field channels derived from it. Field ARIA applies only
 * while the field discovered this control; never to an affix or a group
 * member that merely sits inside the field.
 *
 * `control` returns the object the atom provides as
 * `CNGX_FORM_FIELD_CONTROL`. It is called only after `host.control()`
 * yields a value, so a caller may resolve it lazily (the slider track is
 * injected by its own bridge; resolving during construction is a cycle).
 *
 * Must run in an injection context.
 * @internal
 */
export function injectFieldControlBinding(
  control: () => object | null | undefined,
): CngxFieldControlBinding {
  const host = inject(CNGX_FORM_FIELD_HOST, { optional: true });

  const isFieldControl = computed<boolean>(() => {
    const discovered = host?.control?.();
    return discovered ? discovered === control() : false;
  });
  const showError = computed<boolean>(() => isFieldControl() && host!.showError());

  return {
    host,
    isFieldControl,
    showError,
    labelledBy: computed(() => (isFieldControl() ? (host?.labelId?.() ?? null) : null)),
    describedBy: computed(() => {
      const ids = isFieldControl() ? (host?.describedBy?.() ?? '') : '';
      return ids === '' ? null : ids;
    }),
    errorMessage: computed(() => (showError() ? (host?.errorId?.() ?? null) : null)),
    required: computed(() => isFieldControl() && host?.required?.() === true),
    disabled: computed(() => isFieldControl() && host?.disabled?.() === true),
    readonly: computed(() => isFieldControl() && host?.readonly?.() === true),
  };
}
