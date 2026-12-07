import { computed, Directive, ElementRef, inject, input, signal, untracked } from '@angular/core';
import {
  outputFromObservable,
  outputToObservable,
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { CngxActiveDescendant } from '@cngx/common/a11y';
import { coerceSignal, nextUid } from '@cngx/core/utils';
import { cngxDevWarn } from '@cngx/utils';

import { CNGX_MENU_ANNOUNCER_FACTORY } from './menu-announcer';
import { injectMenuConfig } from './menu-config';
import { CNGX_MENU_HOST, type CngxMenuHost } from './menu-host.token';
import type { CngxMenuSubmenuLike } from './menu-submenu.token';

/** Shallow identity/length equality for the submenu registry signal. */
function sameSubmenuItems(
  a: readonly CngxMenuSubmenuLike[],
  b: readonly CngxMenuSubmenuLike[],
): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

const warnedFocusHosts = new WeakSet<HTMLElement>();

/**
 * Navigable menu container with WAI-ARIA `role="menu"` semantics.
 *
 * Uses `CngxActiveDescendant` as a `hostDirective` so items rendered with
 * `CngxMenuItem` (or its sub-roles) are tracked automatically. No selection
 * state - menus fire actions through the `itemActivated` output.
 * Typeahead timing is the forwarded `[typeaheadDebounce]` input (default `300`).
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/menu.directive.ts
 * @since 0.3.0
 * @relatedTo CngxMenuTrigger, CngxMenuItem, CngxMenuGroup, CngxContextMenuTrigger, CngxActiveDescendant
 * <example-url>/#/common/interactive/context-menu/right-click-target-zone</example-url>
 * <example-url>/#/common/interactive/menu/submenu/two-level-submenu</example-url>
 * <example-url>/#/common/interactive/menu/trigger/dropdown-menu</example-url>
 * <example-url>/#/common/interactive/menu/base/action-menu-with-separator</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxMenu]',
  exportAs: 'cngxMenu',
  standalone: true,
  hostDirectives: [
    {
      directive: CngxActiveDescendant,
      inputs: ['orientation', 'loop', 'typeahead', 'typeaheadDebounce', 'autoHighlightFirst'],
    },
  ],
  providers: [{ provide: CNGX_MENU_HOST, useExisting: CngxMenu }],
  host: {
    role: 'menu',
    tabindex: '0',
    '[attr.aria-label]': 'label()',
    '[attr.id]': 'id()',
  },
})
export class CngxMenu implements CngxMenuHost {
  /** Accessible label. */
  readonly label = input.required<string>();

  /**
   * Element id of the menu; defaults to a generated `cngx-menu-*` id. Read
   * by a menu trigger for `aria-controls`.
   */
  readonly idInput = input<string | null>(null, { alias: 'id' });

  private readonly autoId = nextUid('cngx-menu');

  /** Resolved element id: the bound `id`, else (unset or empty) the generated one. */
  readonly id = computed(() => {
    const bound = this.idInput();
    return bound === null || bound === '' ? this.autoId : bound;
  });

  /** Underlying `CngxActiveDescendant` - exposed for trigger composition. */
  readonly ad = inject(CngxActiveDescendant, { self: true, host: true });

  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly announcer = inject(CNGX_MENU_ANNOUNCER_FACTORY)();
  private readonly ariaLabels = coerceSignal(injectMenuConfig().ariaLabels);

  /** Internal registry backing {@link submenuItems}. */
  private readonly _submenuItems = signal<readonly CngxMenuSubmenuLike[]>([], {
    equal: sameSubmenuItems,
  });

  /**
   * Submenu directives registered against this menu via DI. Empty when the
   * menu has no submenus. Drives the trigger's focus-stack arrow-right /
   * arrow-left semantics. Registration (not a content query) so a
   * `[cngxMenuItemSubmenu]` declared inside a wrapper component's template
   * is still discovered - see {@link registerSubmenuItem}.
   */
  readonly submenuItems = this._submenuItems.asReadonly();

  /**
   * Register a submenu companion (a {@link CngxMenuSubmenuLike}) and return
   * its deregister callback. Called from `CngxMenuItemSubmenu`'s constructor;
   * the companion invokes the returned callback on destroy.
   */
  registerSubmenuItem(item: CngxMenuSubmenuLike): () => void {
    this._submenuItems.update((items) => [...items, item]);
    return () => {
      this._submenuItems.update((items) => items.filter((i) => i !== item));
    };
  }

  // A submenu parent's activation opens its submenu; it is no item action,
  // so neither the output nor the announcement reports it.
  private readonly leafActivated$ = outputToObservable(this.ad.activated).pipe(
    filter(() => !this.isSubmenuParentActive()),
    takeUntilDestroyed(),
  );

  /**
   * Emits the activated item's value on Enter/Space/click. A submenu parent
   * does not emit: its activation opens the submenu.
   */
  readonly itemActivated = outputFromObservable(this.leafActivated$);

  constructor() {
    this.leafActivated$.subscribe(() => {
      untracked(() => {
        this.announcer.announce(this.ariaLabels().itemActivated);
      });
    });
  }

  // `inner !== null`: the context-menu organism puts an inert submenu brain
  // on every item, leaves included.
  private isSubmenuParentActive(): boolean {
    return untracked(() => {
      const activeId = this.ad.activeId();
      return this.submenuItems().some((s) => s.id === activeId && s.inner !== null);
    });
  }

  /** `true` when `node` is the menu container or one of its descendants. */
  contains(node: Node | null): boolean {
    return node !== null && this.elementRef.nativeElement.contains(node);
  }

  /**
   * Move DOM focus to the menu container so its host
   * `CngxActiveDescendant` receives keyboard input. Both menu triggers
   * (`CngxMenuTrigger`, `CngxContextMenuTrigger`) call this after open to
   * transfer focus into the menu. The host element MUST carry a
   * non-negative `tabindex` for focus to land - the menu's stories use
   * `tabindex="0"` and consumers should mirror that.
   *
   * `preventScroll: true` keeps the popover anchored when focusing into
   * a menu that lives outside the visual viewport edge.
   */
  focus(): void {
    const el = this.elementRef.nativeElement;
    if (
      typeof ngDevMode !== 'undefined' &&
      ngDevMode &&
      el.tabIndex < 0 &&
      !warnedFocusHosts.has(el)
    ) {
      warnedFocusHosts.add(el);
      cngxDevWarn(
        'CNGX1027',
        '[cngxMenu] focus(): host element has tabindex < 0; with tabindex="-1" focus() still lands ' +
          'but the menu drops out of the Tab sequence, without a tabindex focus() does nothing. ' +
          'Add tabindex="0" to the cngxMenu host so the menu container receives keyboard focus.',
      );
    }
    el.focus({ preventScroll: true });
  }
}
