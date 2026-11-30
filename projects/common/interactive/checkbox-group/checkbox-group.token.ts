import { InjectionToken, type Signal } from '@angular/core';

/**
 * Lock state a `CngxCheckbox` leaf reads from its `CngxCheckboxGroup`. `isDisabled` is the
 * group's own `disabled` OR the disabled state of the field the group is the control of; the
 * leaf ORs it into its own disabled state. `isReadonly` is true while the group is the control
 * of a readonly field; the leaf keeps focus and skips its value write.
 *
 * @internal
 */
export interface CngxCheckboxGroupLock {
  readonly isDisabled: Signal<boolean>;
  readonly isReadonly: Signal<boolean>;
}

/**
 * DI token a `CngxCheckbox` leaf injects (optionally) to find the lock state of its parent
 * group. Provided by `CngxCheckboxGroup` via `useExisting`, never resolved through the
 * concrete class.
 *
 * @internal
 */
export const CNGX_CHECKBOX_GROUP = new InjectionToken<CngxCheckboxGroupLock>('CngxCheckboxGroup');
