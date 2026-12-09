import {
  afterNextRender,
  type AfterRenderRef,
  computed,
  Directive,
  effect,
  ElementRef,
  HostAttributeToken,
  inject,
  Injector,
  input,
  output,
  type OutputRef,
  type Signal,
  untracked,
} from '@angular/core';
import { CNGX_NESTED_INTERACTIVE_SELECTOR, isComposingKeydown } from '@cngx/core/utils';

import { CngxSearch } from '../keyboard/search.directive';
import { injectHostInteractionBlocked } from '../trigger-guard/host-interaction-blocked';
import { onPopoverClosed } from '../trigger-guard/on-popover-closed';

import type { CngxListbox } from './listbox.directive';
import { CngxListboxSearch } from './listbox-search.directive';

/**
 * Minimum popover contract this trigger expects. Matches `CngxPopover` from
 * `@cngx/common/popover`, but declared structurally here to avoid an
 * entry-point circular dependency (popover imports from interactive, for
 * `CngxSwipeDismiss` and the listbox among others).
 */
interface PopoverController {
  readonly isVisible: () => boolean;
  /**
   * Lifecycle state of the popover (`CngxPopover.state`). When present, a
   * deferred key runs only while it is neither `closing` nor `closed`.
   */
  readonly state?: () => 'closed' | 'opening' | 'open' | 'closing';
  show(): void;
  hide(): void;
  /**
   * Escape policy of the popover (`CngxPopover.escapeEnabled`), read at
   * keydown time. When it reports `false` the trigger leaves Escape alone.
   */
  readonly escapeEnabled: () => boolean;
  /**
   * Close event of the popover (`CngxPopover.closed`). When present, every
   * close resets the highlight, also one the trigger did not start.
   */
  readonly closed?: OutputRef<void>;
  /**
   * Open event of the popover (`CngxPopover.opened`). When present, a
   * button-led trigger opens on the selected option.
   */
  readonly opened?: OutputRef<void>;
}

/**
 * Trigger atom for listbox dropdowns.
 *
 * Pairs a focusable element (button) with a `CngxListbox` and a `CngxPopover`
 * through explicit template references - no ancestor injection, consistent
 * with the `CngxSortHeader` / `CngxSortRef` orthogonal composition pattern.
 *
 * Implements the WAI-ARIA combobox-less listbox trigger keyboard model:
 *
 * | State | Key | Action |
 * |-|-|-|
 * | closed | Enter / Space / ArrowDown | open + highlight the selected option on a button host, else the first enabled |
 * | closed | ArrowUp | open + highlight the selected option on a button host, else the last enabled |
 * | closed | Alt+ArrowDown | open without moving the highlight |
 * | open | ArrowDown / ArrowUp / Home / End | delegate to AD primitives |
 * | open | Enter / Space | activate the highlighted option |
 * | open | Alt+ArrowUp | close |
 * | any | Escape | close and restore focus to trigger |
 *
 * A button-led trigger (no co-hosted `CngxListboxSearch`) opens on the first
 * selected option in list order that is enabled and not hidden, by key or by
 * click, as long as the popover reports `opened`. An input-led trigger opens on
 * the first option. A listbox whose active descendant reads a bound `[items]`
 * source owns its open highlight itself (the select family does), so the
 * trigger leaves it alone. A panel that renders its options only while open
 * opens without a highlight when the selected value never renders as an
 * enabled option: the selected-value intent replaces the key's first / last
 * one before any row exists.
 *
 * While `closeOnSelect()` holds, any pick closes the panel: a pointer or
 * touch pick as well as Enter and Space. Focus moves back to the trigger
 * first. A pick on a disabled or readonly listbox writes nothing and keeps
 * the panel open.
 *
 * On an `<input>` host with a co-located `CngxListboxSearch` (a combobox),
 * Space, Home and End are text-editing keys: they reach the input, open or
 * closed. While open, Enter still activates and the arrows still navigate;
 * while closed, only ArrowDown, ArrowUp and Alt+ArrowDown open, and Enter
 * is left to the form (implicit submit).
 *
 * Keys from an interactive descendant of the host (a chip remove button)
 * are left to that element.
 *
 * ### Blocked host
 *
 * A blocked host opens on no key: native `disabled`, `aria-disabled="true"`,
 * or a co-hosted cngx button reporting `disabled` (a disabled `cngxButton`
 * stays focusable, so keydown still arrives). When a cngx button becomes
 * disabled while the panel is open, the panel closes, and a blocked
 * combobox input emits no `backspaceOnEmpty`. The trigger guards only the
 * keys it handles: a `(click)="pop.toggle()"` on a plain button is the
 * consumer's and must check the blocked state itself; a `cngxButton` host
 * swallows that click on its own.
 *
 * Pair it with `CngxPopoverTrigger` on the same element: that directive is
 * the one writer of `aria-haspopup`, `aria-expanded` and `aria-controls`.
 * This trigger writes none of them.
 *
 * The trigger keeps DOM focus. On a host with a static `role="combobox"`
 * it carries `aria-activedescendant`: the listbox's active option id while
 * the popover is open, no attribute while closed (ARIA 1.2 combobox, the APG
 * select-only and editable combobox patterns). ARIA 1.2 allows the attribute
 * on a combobox but not on a button, so a host without that role (a plain
 * `<button>`) never carries it, and the trigger writes no role itself. Only
 * the static attribute counts: a bound `[attr.role]` is not seen. The
 * listbox keeps its own `aria-activedescendant` for focus-in-listbox setups.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/listbox/listbox-trigger.directive.ts
 * @since 0.3.0
 * @relatedTo CngxListbox, CngxListboxSearch, CngxPopoverTrigger, CngxActiveDescendant
 * <example-url>/#/common/interactive/listbox/trigger/select-dropdown</example-url>
 * @axis level molecule
 */
@Directive({
  selector: '[cngxListboxTrigger]',
  exportAs: 'cngxListboxTrigger',
  standalone: true,
  host: {
    '[attr.aria-activedescendant]': 'activeDescendant()',
    '(keydown)': 'handleKeydown($event)',
    '(blur)': 'handleBlur()',
  },
})
export class CngxListboxTrigger<T = unknown> {
  /** Listbox controlled by this trigger. */
  readonly listbox = input.required<CngxListbox<T>>({ alias: 'cngxListboxTrigger' });
  /** Popover that wraps the listbox panel. */
  readonly popover = input.required<PopoverController>();
  /**
   * Whether a pick closes the popover, by pointer or by key. Focus moves back
   * to the trigger before the close. Bind `false` when the host closes the
   * panel itself after a pick.
   */
  readonly closeOnSelect = input<boolean>(true);
  /**
   * The buffer of a typeahead the host runs itself while the panel is closed.
   * While it holds a term, a closed Space is no open key: the trigger leaves it
   * to the host, so "new y" reaches "New York". Bind the signal itself, not its
   * value; the trigger reads it at keydown time, so a key typed before the next
   * change detection pass still sees the current buffer.
   */
  readonly typeaheadBuffer = input<Signal<string> | undefined>(undefined);

  /** Mirrors `CngxPopover.isVisible()` for external read. */
  readonly isOpen = computed<boolean>(() => this.popover().isVisible());

  /**
   * Whether the host carries a static `role="combobox"`, the one role of a
   * focus-keeping trigger that allows `aria-activedescendant`. The first token
   * of the attribute counts (ARIA role fallback list), case-insensitive.
   */
  private readonly isCombobox =
    inject(new HostAttributeToken('role'), { optional: true })
      ?.trim()
      .split(/\s+/)[0]
      ?.toLowerCase() === 'combobox';

  /** Active option id while open on a combobox host, `null` otherwise. */
  protected readonly activeDescendant = computed<string | null>(() =>
    this.isCombobox && this.isOpen() ? this.listbox().ad.activeId() : null,
  );

  /**
   * Fires when the user presses Backspace on an empty input. Only
   * emitted when the host element is an `<input>` with a co-located
   * `CngxListboxSearch` - the tag-input convention "Backspace on empty
   * deletes the trailing chip" lives at the trigger, so consumers only
   * wire one subscription to own the delete path. On non-input hosts
   * (classic button triggers) the event never fires.
   */
  readonly backspaceOnEmpty = output<void>();

  /**
   * When a `CngxListboxSearch` is attached to the same host element, we
   * suppress the printable-character typeahead forwarding: the keystroke
   * must reach the native `<input>` value so the search directive's
   * debounced term picks it up. Without this guard every printable char
   * would be `preventDefault()`'d and the input would never receive text.
   *
   * Injected as optional + self so only co-located search declarations
   * flip the behaviour. Combobox-style triggers (where the focusable
   * element IS an `<input cngxListboxSearch cngxListboxTrigger>`) opt in
   * automatically; classic button triggers keep native-`<select>` parity.
   */
  private readonly search = inject(CngxListboxSearch, { optional: true, self: true });
  /** The co-located debounce owner, present whenever `search` is. Used to settle a pending term. */
  private readonly searchCtrl = inject(CngxSearch, { optional: true, self: true });
  private readonly injector = inject(Injector);
  /** `true` while an Alt+ArrowDown opens the panel: that open keeps the highlight where it is. */
  private altOpen = false;
  /** Keys deferred behind a settling search term, waiting for their render. */
  private readonly deferredKeys = new Set<AfterRenderRef>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  /** A disabled `cngxButton` stays focusable, so keydown still reaches the trigger. */
  private readonly hostGuard = injectHostInteractionBlocked({
    isOpen: () => this.isOpen(),
    close: () => this.popover().hide(),
  });

  /** Descendants that own Enter / Space; `CNGX_NESTED_INTERACTIVE_SELECTOR`. */
  private readonly nestedInteractive = inject(CNGX_NESTED_INTERACTIVE_SELECTOR);

  constructor() {
    // An outside click or a light dismiss closes the panel past closePanel();
    // the close event resets the highlight for those as well.
    onPopoverClosed(
      () => this.popover(),
      () => {
        this.cancelDeferredKeys();
        this.listbox().ad.resetHighlight();
      },
    );

    // One close path for every pick: pointer, touch and key activations all
    // reach the active descendant's `activated` output.
    effect((onCleanup) => {
      const sub = this.listbox().ad.activated.subscribe(() =>
        untracked(() => this.handleActivated()),
      );
      onCleanup(() => sub.unsubscribe());
    });

    // `opened` emits at the end of show(), in the caller's task: after the key
    // path's first / last highlight, which the selected option then replaces.
    effect((onCleanup) => {
      const opened = this.popover().opened;
      if (!opened) {
        return;
      }
      const sub = opened.subscribe(() => untracked(() => this.handleOpened()));
      onCleanup(() => sub.unsubscribe());
    });
  }

  /**
   * Highlights the first selected option on a button-led open. Reads the
   * selection from the listbox, not from `CngxOption.isSelected()`, which an
   * effect pushes and which is stale after a value write and a show() in one
   * task. With no option rendered yet the active descendant keeps the value as
   * a pending intent until the rows arrive.
   */
  private handleOpened(): void {
    const listbox = this.listbox();
    if (this.search || this.altOpen || listbox.ad.items() !== undefined) {
      return;
    }
    const options = listbox.options();
    if (options.length === 0) {
      const [first] = listbox.selected();
      if (first !== undefined) {
        listbox.ad.highlightByValue(first);
      }
      return;
    }
    const match = options.find(
      (opt) => !opt.disabled() && !opt.hidden() && listbox.isSelected(opt.value() as T),
    );
    if (match) {
      listbox.ad.highlightByValue(match.value());
    }
  }

  /**
   * Closes after a pick while `closeOnSelect()` holds. `activated` also fires
   * on a closed panel (a programmatic `activateCurrent`) and on a disabled or
   * readonly listbox, which writes nothing; neither closes.
   */
  private handleActivated(): void {
    if (!this.closeOnSelect() || !this.isOpenNotClosing() || this.listbox().writeBlocked()) {
      return;
    }
    // The popover blurs focus inside the panel on hide; a pointer pick may
    // have moved it there.
    const host = this.el.nativeElement;
    if (!host.contains(host.ownerDocument.activeElement)) {
      host.focus();
    }
    this.closePanel();
  }

  protected handleKeydown(event: KeyboardEvent): void {
    // ARIA combobox Alt shortcuts: Alt+ArrowDown opens the panel without moving
    // the highlight, Alt+ArrowUp closes it. Every other Ctrl/Meta/Alt combo is a
    // browser or app shortcut and passes through untouched - the same guard the
    // nav strategies apply.
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      if (event.key === 'ArrowDown' && !this.isOpen() && !this.hostGuard.isBlockedNow()) {
        event.preventDefault();
        this.altOpen = true;
        try {
          this.popover().show();
        } finally {
          this.altOpen = false;
        }
        return;
      }
      if (event.key === 'ArrowUp' && this.isOpen()) {
        event.preventDefault();
        this.closePanel();
        return;
      }
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    // Keys pressed during an IME composition belong to the IME: the Enter that
    // confirms a candidate must not pick an option, and the arrows move
    // through the candidate list.
    if (isComposingKeydown(event)) {
      return;
    }

    // Keys from an interactive descendant (a chip remove button, a clear
    // button) belong to that element. No preventDefault, so Enter / Space
    // still run the native button activation instead of opening the panel.
    const host = this.el.nativeElement;
    const target = event.target as Element | null;
    const interactive = target?.closest(this.nestedInteractive);
    if (interactive && interactive !== host && host.contains(interactive)) {
      return;
    }

    const key = event.key;

    // Tag-input convention: Backspace on an empty co-located search input
    // emits backspaceOnEmpty for the parent composite (CngxCombobox, …)
    // to delete the trailing chip. Consolidated here so the trigger owns
    // the only keydown handler on the element. Non-input triggers skip
    // this path via the co-located-search guard.
    // A held key repeats: only the first press may strip a chip. A blocked
    // host strips none.
    if (key === 'Backspace' && this.search && !event.repeat && !this.hostGuard.isBlockedNow()) {
      if (host instanceof HTMLInputElement && host.value === '') {
        this.backspaceOnEmpty.emit();
        // No preventDefault - the consumer's chip-remove path owns DOM impact.
      }
    }

    // A combobox input keeps its text-editing keys: Space types a space,
    // Home / End move the caret.
    const editingKey = this.search !== null && (key === ' ' || key === 'Home' || key === 'End');
    if (editingKey) {
      return;
    }

    if (!this.isOpen()) {
      if (this.hostGuard.isBlockedNow()) {
        return;
      }
      // An editable combobox (co-located search) leaves a closed Enter to the
      // form: the native implicit submit must run, opening belongs to
      // Alt+ArrowDown. Space already reached the input as an editing key above.
      // The highlight goes first, so a handler of the popover's `opened`
      // output (this trigger's own on a button host, or a host opening on its
      // selected option) can replace it in the same task. A deferred-render panel holds no rows yet; the active
      // descendant keeps the gesture until they render.
      const buffer = this.typeaheadBuffer();
      const termRunning = key === ' ' && buffer !== undefined && buffer() !== '';
      const openKeys =
        key === 'ArrowDown' || (!this.search && (key === 'Enter' || (key === ' ' && !termRunning)));
      if (openKeys) {
        event.preventDefault();
        this.listbox().ad.highlightFirst();
        this.popover().show();
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        this.listbox().ad.highlightLast();
        this.popover().show();
        return;
      }
      return;
    }

    // A combobox input with a debounced term still pending settles it before a
    // navigation or activation key, then runs the key after the next render so
    // the listbox reflects the filtered options - the stale-filter rule the
    // declarative search already applies. A button trigger has no co-located
    // search, so this never fires for it. A panel closed before that render
    // (Escape inside the debounce window) gets no deferred key. A later key
    // pressed before that render finds no pending term but still joins the
    // deferral, so it runs after the first key (afterNextRender keeps
    // registration order) instead of overtaking it on the stale rows.
    // A deferred Enter is prevented at once, so a consumer's Enter handler on
    // the same element sees `defaultPrevented` and has to wait for the run,
    // and an Enter that ends up with no active option still loses the form's
    // implicit submit. PageUp and PageDown do not join: the input hosts
    // handle them in their own keydown, outside this trigger.
    if (this.searchCtrl && this.isNavOrActivate(key)) {
      const settled = this.searchCtrl.flush();
      if (settled || this.deferredKeys.size > 0) {
        event.preventDefault();
        this.deferKey(key);
        return;
      }
    }
    this.runOpenKey(key, event);
  }

  /** Runs a navigation or activation key after the next render, while the panel is still open. */
  private deferKey(key: string): void {
    const ref = afterNextRender(
      () => {
        this.deferredKeys.delete(ref);
        if (this.isOpenNotClosing()) {
          this.runOpenKey(key, null);
        }
      },
      { injector: this.injector },
    );
    this.deferredKeys.add(ref);
  }

  /** Drops every deferred key; a closed panel runs none of them. */
  private cancelDeferredKeys(): void {
    for (const ref of this.deferredKeys) {
      ref.destroy();
    }
    this.deferredKeys.clear();
  }

  /**
   * Open and not on its way out. `opening` counts as open: the popover stays
   * there until its first frame, and a key typed right after the open lands
   * in it.
   */
  private isOpenNotClosing(): boolean {
    const state = this.popover().state?.();
    if (state === undefined) {
      return this.isOpen();
    }
    return state === 'open' || state === 'opening';
  }

  /** Whether `key` navigates or activates the open listbox. */
  private isNavOrActivate(key: string): boolean {
    return (
      key === 'ArrowDown' ||
      key === 'ArrowUp' ||
      key === 'Home' ||
      key === 'End' ||
      key === 'Enter' ||
      key === ' '
    );
  }

  /** Flush a pending debounced term when focus leaves the trigger. */
  protected handleBlur(): void {
    this.searchCtrl?.flush();
  }

  /**
   * Close the panel and reset the active-descendant highlight, so the closed
   * listbox element carries no stale `aria-activedescendant` and a reopen
   * starts fresh (ARIA 1.2 combobox, I10). The listbox is popover-free and
   * cannot observe the close itself, so the trigger owns the reset.
   */
  private closePanel(): void {
    this.cancelDeferredKeys();
    this.popover().hide();
    this.listbox().ad.resetHighlight();
  }

  /** The open-panel key actions. `event` is `null` when run deferred after a flush. */
  private runOpenKey(key: string, event: KeyboardEvent | null): void {
    const ad = this.listbox().ad;
    // A space inside a running typeahead term is part of the term, not an
    // activation. A co-located search input types its own spaces.
    if (key === ' ' && !this.search && ad.typeaheadActive()) {
      event?.preventDefault();
      ad.typeaheadChar(key);
      return;
    }
    switch (key) {
      case 'Escape':
        if (!this.popover().escapeEnabled()) {
          return;
        }
        event?.preventDefault();
        this.closePanel();
        return;
      case 'ArrowDown':
        event?.preventDefault();
        ad.highlightNext();
        return;
      case 'ArrowUp':
        event?.preventDefault();
        ad.highlightPrev();
        return;
      case 'Home':
        event?.preventDefault();
        ad.highlightFirst();
        return;
      case 'End':
        event?.preventDefault();
        ad.highlightLast();
        return;
      case 'Enter':
      case ' ':
        if (!ad.activeItem()) {
          // Space on a button trigger scrolls the page by default; with the
          // panel open it belongs to the listbox even when nothing is active.
          // Enter stays untouched so a consumer's own Enter handler still runs.
          if (key === ' ') {
            event?.preventDefault();
          }
          return;
        }
        event?.preventDefault();
        ad.activateCurrent();
        return;
    }

    if (this.search) {
      // Let the keystroke reach the <input> for CngxListboxSearch debounce.
      return;
    }
    if (key.length === 1 && /\S/.exec(key) !== null) {
      // Native <select> parity: printable chars drive AD typeahead while
      // focus stays on the trigger.
      event?.preventDefault();
      ad.typeaheadChar(key);
    }
  }
}
