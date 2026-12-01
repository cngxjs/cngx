import { InjectionToken, type Signal } from '@angular/core';

/**
 * Parent-child contract every `CngxCheckboxGroup` provides via `useExisting`. `CngxCheckbox`
 * injects this token (never the concrete `CngxCheckboxGroup` class), so a consumer that replaces
 * the group keeps the leaf lock by providing the same contract.
 *
 * `isDisabled` is the group's own `disabled` OR the disabled state of the field the group is the
 * control of; the leaf ORs it into its own disabled state. `isReadonly` is true while the group is
 * the control of a readonly field; the leaf keeps focus and skips its value write.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/checkbox-group/checkbox-group.token.ts
 * @since 0.4.0
 */
export interface CngxCheckboxGroupContract {
  readonly isDisabled: Signal<boolean>;
  readonly isReadonly: Signal<boolean>;
}

/**
 * DI token a `CngxCheckbox` leaf injects (optionally) to read the lock state of its parent
 * group. Provided by `CngxCheckboxGroup` via `useExisting`.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/checkbox-group/checkbox-group.token.ts
 * @since 0.4.0
 */
export const CNGX_CHECKBOX_GROUP = new InjectionToken<CngxCheckboxGroupContract>(
  'CngxCheckboxGroup',
);
