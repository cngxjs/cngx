import {
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  type Signal,
} from '@angular/core';
import { CNGX_ROVING_ANCHOR, CngxRovingItem, type CngxRovingAnchor } from '@cngx/common/a11y';
import { CNGX_CHIP_LEAF, CngxChip, type CngxChipLeaf } from '@cngx/common/display';
import { cngxDevWarn } from '@cngx/utils';

import { injectChipGroupHost } from '../chip-group/chip-group-host.token';
import { createActivationKeyHandler } from '../keyboard/activation-key';

/**
 * In-group chip leaf - applies onto `<cngx-chip>` from
 * `@cngx/common/display` and wires `role="option"` semantics that
 * defer all selection mutations to the surrounding chip-group via
 * `CNGX_CHIP_GROUP_HOST`. Required parent (NOT optional): a
 * `[cngxChipInGroup]` outside any group throws [`CNGX1068`](/error-codes/cngx1068.md)
 * at construction. Standalone interactive chips use
 * `[cngxChipInteraction]` instead.
 *
 * **No local model.** `selected` is a `computed()` reading
 * `parent.isSelected(value())`; the chip never holds its own
 * selection state. There is one source of selection: the parent's
 * selection controller is canonical, the leaf is a pure projection
 * of it.
 *
 * **Activation.** Click, Space and Enter call `parent.toggle(value())`.
 * Space and Enter go through `createActivationKeyHandler`: the key's
 * default is cancelled also while the chip is disabled, a held key
 * toggles once, and a key from a focused descendant is left to that
 * descendant. On a native `<button cngxChipInGroup>` the browser's click
 * is the only activation. Delete and Backspace call
 * `parent.remove(value())`, only when the chip itself has focus.
 *
 * **Roving composition.** Composes `CngxRovingItem` as a host
 * directive with `disabled` forwarding so arrow-key navigation in
 * the parent (driven by `CngxRovingTabindex` on `<cngx-chip-group>`
 * / `<cngx-multi-chip-group>`) skips per-chip-disabled leaves
 * automatically. Same pattern as `CngxRadio` and `CngxButtonToggle`.
 * The selected chip is the group's tab-stop anchor (`CNGX_ROVING_ANCHOR`),
 * so Tab enters the group on it; in a multi group on the first selected
 * chip (WAI-ARIA APG listbox).
 *
 * **Limit: a disabled group does not skip its chips in roving.** The
 * group-level `[disabled]` cascade short-circuits `handleSelect` /
 * `handleRemove` (see `chipDisabled` computed), but does NOT
 * propagate into `CngxRovingItem.disabled` - Angular forbids
 * re-binding a host-directive's read-only `InputSignal`. Arrow keys
 * still move focus through the chips of a disabled group; selection
 * and removal stay blocked. Behaviour mirrors `CngxRadio` and
 * `CngxButtonToggle`.
 *
 * **Disabled "why".** No internal sr-only span - the directive
 * applies onto a projected `<cngx-chip>` and has no template.
 * Consumers wanting a reason announcement render the description
 * element themselves and pass its id via `[cngxDescribedBy]`. Same
 * pattern as `CngxButtonToggle` / `CngxChipInteraction`.
 *
 * ```html
 * <cngx-chip-group [(selected)]="size" label="Size">
 *   <cngx-chip cngxChipInGroup [value]="'sm'">Small</cngx-chip>
 *   <cngx-chip cngxChipInGroup [value]="'md'">Medium</cngx-chip>
 *   <cngx-chip cngxChipInGroup [value]="'lg'">Large</cngx-chip>
 * </cngx-chip-group>
 *
 * <cngx-multi-chip-group [(selectedValues)]="tags" label="Tags">
 *   @for (tag of allTags(); track tag) {
 *     <cngx-chip cngxChipInGroup [value]="tag">{{ tag }}</cngx-chip>
 *   }
 * </cngx-multi-chip-group>
 * ```
 *
 * Removal is collection editing, not selection: a chip in a group has no
 * remove button, and `[removable]` on it warns
 * [`CNGX1087`](/error-codes/cngx1087.md) in development.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/chip-in-group/chip-in-group.directive.ts
 * @since 0.3.0
 * @relatedTo CngxChipGroup, CngxMultiChipGroup, CngxChipInteraction
 * <example-url>/#/common/interactive/chip/group/basic-pick-exactly-one-size</example-url>
 * <example-url>/#/common/interactive/chip/multi-group/multi-select-chips-with-selection-count</example-url>
 * <example-url>/#/forms/field/form-primitives/reactive-forms-same-atom-just-bind-formcontrol</example-url>
 * <example-url>/#/forms/field/form-primitives/signal-forms-drop-the-atom-into-cngx-form-field</example-url>
 * @axis level atom
 */
@Directive({
  selector: '[cngxChipInGroup]',
  exportAs: 'cngxChipInGroup',
  standalone: true,
  hostDirectives: [
    {
      directive: CngxRovingItem,
      inputs: ['cngxRovingItemDisabled: disabled'],
    },
  ],
  host: {
    class: 'cngx-chip-in-group',
    role: 'option',
    '[attr.aria-selected]': 'ariaSelectedAttr()',
    '[attr.aria-disabled]': 'ariaDisabledAttr()',
    '[attr.aria-describedby]': 'describedBy()',
    '[class.cngx-chip-in-group--selected]': 'selected()',
    '[class.cngx-chip-in-group--disabled]': 'chipDisabled()',
    '(click)': 'handleClick($event)',
    '(keydown.space)': 'handleActivationKey($event)',
    '(keydown.enter)': 'handleActivationKey($event)',
    '(keydown.delete)': 'handleRemove($event)',
    '(keydown.backspace)': 'handleRemove($event)',
  },
  providers: [
    { provide: CNGX_CHIP_LEAF, useExisting: CngxChipInGroup },
    { provide: CNGX_ROVING_ANCHOR, useExisting: CngxChipInGroup },
  ],
})
export class CngxChipInGroup<T = unknown> implements CngxChipLeaf, CngxRovingAnchor {
  protected readonly parent = injectChipGroupHost<T>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /**
   * The payload this chip stands for, required. It is passed to the
   * parent group's `isSelected`, `toggle` and `remove`, which decide
   * whether the chip is selected (`aria-selected`).
   */
  readonly value = input.required<T>();
  /**
   * Disables this chip. Default `false`. The chip is also disabled while
   * the parent group is; either one sets `aria-disabled="true"` and
   * stops click, Space, Enter, Delete and Backspace from reaching the
   * group. The flag is forwarded to the roving tabindex item, so arrow
   * navigation skips the chip.
   */
  readonly disabled = input<boolean>(false);
  /**
   * Id of an external description element, bound as
   * `[cngxDescribedBy]`. Written to `aria-describedby` on the host;
   * default `null` omits the attribute.
   */
  readonly describedBy = input<string | null>(null, {
    alias: 'cngxDescribedBy',
  });

  protected readonly selected = computed(() => this.parent.isSelected(this.value()));

  /** @internal Implements CngxRovingAnchor for the composed CngxRovingItem. */
  readonly rovingAnchor: Signal<boolean> = this.selected;

  protected readonly chipDisabled = computed(() => this.parent.isDisabled() || this.disabled());

  // One read per signal per host block: repeated atoms share one consumer, and
  // a second, non-adjacent read of `selected` walks its producer list.
  protected readonly ariaSelectedAttr = computed<'true' | 'false'>(() =>
    this.selected() ? 'true' : 'false',
  );
  // Same reason for `chipDisabled`.
  protected readonly ariaDisabledAttr = computed<'true' | null>(() =>
    this.chipDisabled() ? 'true' : null,
  );

  /** Disabled, or the group is the control of a readonly field: no value write, focus stays. */
  private readonly interactionLocked = computed(
    () => this.chipDisabled() || this.parent.isReadonly(),
  );

  /** @internal - read by `CngxChip` to silence its remove button. */
  readonly removeLocked = this.interactionLocked;

  constructor() {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      // Looked up after the first render: the chip injects this leaf through
      // CNGX_CHIP_LEAF while it is constructed, a constructor inject would cycle.
      const injector = inject(Injector);
      afterNextRender(() => {
        if (injector.get(CngxChip, null, { self: true })?.removable()) {
          cngxDevWarn(
            'CNGX1087',
            '[cngxChipInGroup] does not support [removable]: a chip in a selection group deselects with Delete or Backspace, so the remove button has no meaning there. Drop [removable], or edit the collection with cngxChipInput or the CngxMultiSelect chip strip.',
            this.host,
          );
        }
      });
    }
  }

  protected handleClick(event: MouseEvent): void {
    // CngxChip marks a click on its remove button handled.
    if (event.defaultPrevented) {
      return;
    }
    this.toggleUnlessLocked();
  }

  protected readonly handleActivationKey = createActivationKeyHandler(this.host, () =>
    this.toggleUnlessLocked(),
  );

  protected handleRemove(event: Event): void {
    if (event.target !== null && event.target !== this.host) {
      return;
    }
    if (this.chipDisabled()) {
      return;
    }
    event.preventDefault();
    if (this.interactionLocked()) {
      return;
    }
    this.parent.remove(this.value());
  }

  private toggleUnlessLocked(): void {
    if (this.interactionLocked()) {
      return;
    }
    this.parent.toggle(this.value());
  }
}
