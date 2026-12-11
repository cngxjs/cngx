import { Directive, computed, inject, input } from '@angular/core';
import { CNGX_ROVING_ANCHOR, CngxRovingItem, type CngxRovingAnchor } from '@cngx/common/a11y';
import { injectActivationGuard } from '@cngx/core/utils';
import { CNGX_ICON_CHECK, CngxRuntimeError } from '@cngx/utils';

import { injectCheckedIndicator } from '../checked-indicator/checked-indicator';

import {
  CNGX_BUTTON_MULTI_TOGGLE_GROUP,
  type CngxButtonMultiToggleGroupContract,
} from './button-multi-toggle-group.token';
import {
  CNGX_BUTTON_TOGGLE_GROUP,
  type CngxButtonToggleGroupContract,
} from './button-toggle-group.token';

/** @internal */
interface SingleResolution<T> {
  readonly mode: 'single';
  readonly group: CngxButtonToggleGroupContract<T>;
}

/** @internal */
interface MultiResolution<T> {
  readonly mode: 'multi';
  readonly group: CngxButtonMultiToggleGroupContract<T>;
}

type ParentResolution<T> = SingleResolution<T> | MultiResolution<T>;

/**
 * One option in a button toggle group, on a `<button>`. The group above it sets the mode: a radio
 * with `aria-checked` in `CngxButtonToggleGroup`, a native button with `aria-pressed` in
 * `CngxButtonMultiToggleGroup`. Throws [`CNGX1053`](/error-codes/cngx1053.md) outside both
 * groups and [`CNGX1052`](/error-codes/cngx1052.md) under both.
 *
 * Disabled by its own `disabled` or the group's, the toggle renders `aria-disabled` only and
 * stays focusable; `injectActivationGuard` swallows the click, Space and Enter change nothing.
 * Only its own `disabled` reaches the host `CngxRovingItem`, so arrow keys skip that toggle but
 * still reach one disabled by the group, whose `[cngxDescribedBy]` reason is then announced.
 *
 * A checked toggle gets an `aria-hidden` check as its first child, a selection cue besides the
 * fill; `aria-checked` / `aria-pressed` carry the state, so the name stays the label.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/button-toggle/button-toggle.directive.ts
 * @selector button[cngxButtonToggle]
 * @since 0.3.0
 * @relatedTo CngxButtonToggleGroup, CngxButtonMultiToggleGroup, CngxRadio, CngxRovingItem, CngxCheckbox, CngxToggle
 * <example-url>/#/common/interactive/button-toggle/multi-group/basic-multi-filter-toolbar</example-url>
 * <example-url>/#/common/interactive/button-toggle/multi-group/disabled-group-cascade-vs-per-toggle</example-url>
 * <example-url>/#/common/interactive/button-toggle/group/basic-view-switcher</example-url>
 * <example-url>/#/common/interactive/button-toggle/group/disabled-group-cascade-vs-per-toggle</example-url>
 * <example-url>/#/common/interactive/button-toggle/group/vertical-orientation</example-url>
 * @axis level molecule
 */
@Directive({
  selector: 'button[cngxButtonToggle]',
  exportAs: 'cngxButtonToggle',
  standalone: true,
  hostDirectives: [
    {
      directive: CngxRovingItem,
      inputs: ['cngxRovingItemDisabled: disabled'],
    },
  ],
  providers: [{ provide: CNGX_ROVING_ANCHOR, useExisting: CngxButtonToggle }],
  host: {
    class: 'cngx-button-toggle',
    type: 'button',
    '[attr.role]': 'hostRole()',
    '[attr.aria-checked]': 'ariaChecked()',
    '[attr.aria-pressed]': 'ariaPressed()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-describedby]': 'describedBy()',
    '[class.cngx-button-toggle--checked]': 'toggleChecked()',
    '[class.cngx-button-toggle--disabled]': 'toggleDisabled()',
    '(focus)': 'handleFocus()',
    '(click)': 'handleSelect()',
  },
})
export class CngxButtonToggle<T = unknown> implements CngxRovingAnchor {
  private readonly resolved: ParentResolution<T> = resolveParent<T>();

  /** Matched with `===` in a single group, by `keyFn` key in a multi group. */
  readonly value = input.required<T>();
  /** Disables this toggle; arrow keys skip it (see the class description). */
  readonly disabled = input<boolean>(false);
  /** Id of an element you render that explains the toggle, for example why it is disabled. */
  readonly describedBy = input<string | null>(null, {
    alias: 'cngxDescribedBy',
  });

  protected readonly toggleChecked = computed(() => {
    if (this.resolved.mode === 'single') {
      return this.resolved.group.value() === this.value();
    }
    return this.resolved.group.isSelected(this.value())();
  });

  /** @internal Implements CngxRovingAnchor for the composed CngxRovingItem. */
  readonly rovingAnchor = computed(() => this.resolved.mode === 'single' && this.toggleChecked());

  protected readonly toggleDisabled = computed(
    () => this.resolved.group.isDisabled() || this.disabled(),
  );
  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `toggleDisabled` walks its producer list.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.toggleDisabled() ? 'true' : null,
  );

  /** Disabled, or the group is the control of a readonly field: no value write, focus stays. */
  private readonly interactionLocked = computed(
    () => this.toggleDisabled() || this.resolved.group.isReadonly(),
  );

  constructor() {
    injectActivationGuard(() => this.toggleDisabled());
    injectCheckedIndicator(this.toggleChecked, CNGX_ICON_CHECK, {
      className: 'cngx-button-toggle__indicator',
      svgClassName: 'cngx-button-toggle__indicator-svg',
    });
  }

  // Single leaves are radios in a radiogroup (aria-checked is valid there);
  // multi leaves stay native buttons (implicit role="button" carries
  // aria-pressed). aria-checked is undefined for role="button".
  protected readonly hostRole = computed(() =>
    this.resolved.mode === 'single' ? 'radio' : null,
  );

  protected readonly ariaChecked = computed(() =>
    this.resolved.mode === 'single' ? (this.toggleChecked() ? 'true' : 'false') : null,
  );

  protected readonly ariaPressed = computed(() =>
    this.resolved.mode === 'multi' ? (this.toggleChecked() ? 'true' : 'false') : null,
  );

  // A disabled toggle is focusable, so it still consumes the roving flag; the group refuses the
  // selection. Returning early here would leave the flag set for the next, unrelated focus.
  protected handleFocus(): void {
    if (this.resolved.mode === 'single') {
      this.resolved.group.consumePendingArrowSelect(this.value(), this.toggleDisabled());
    }
  }

  // Space and Enter reach this through the click the native button synthesizes. The activation
  // guard stops every click on a disabled toggle before the host (click) listener runs; the
  // readonly lock still has to be checked here.
  protected handleSelect(): void {
    if (this.interactionLocked()) {
      return;
    }
    if (this.resolved.mode === 'single') {
      this.resolved.group.value.set(this.value());
      return;
    }
    this.resolved.group.toggle(this.value());
  }
}

function resolveParent<T>(): ParentResolution<T> {
  const single = inject<CngxButtonToggleGroupContract<T>>(CNGX_BUTTON_TOGGLE_GROUP, {
    optional: true,
  });
  const multi = inject<CngxButtonMultiToggleGroupContract<T>>(CNGX_BUTTON_MULTI_TOGGLE_GROUP, {
    optional: true,
  });
  if (single && multi) {
    throw new CngxRuntimeError(
      'CNGX1052',
      typeof ngDevMode !== 'undefined' &&
        ngDevMode &&
        '[cngxButtonToggle] both a single and a multi toggle group are present in the ' +
          'injector tree. Exactly one is required - single + multi semantics are ' +
          'incompatible.',
    );
  }
  if (single) {
    return { mode: 'single', group: single };
  }
  if (multi) {
    return { mode: 'multi', group: multi };
  }
  throw new CngxRuntimeError(
    'CNGX1053',
    typeof ngDevMode !== 'undefined' &&
      ngDevMode &&
      '[cngxButtonToggle] must be placed inside <cngx-button-toggle-group> or ' +
        '<cngx-button-multi-toggle-group>.',
  );
}
