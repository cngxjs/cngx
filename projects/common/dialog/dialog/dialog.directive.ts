import { DOCUMENT } from '@angular/common';
import {
  computed,
  contentChild,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  Renderer2,
  signal,
  type Signal,
  untracked,
} from '@angular/core';

import { buildAsyncStateView, type AsyncStatus, type CngxAsyncState } from '@cngx/core/utils';
import {
  coerceSignal,
  hasTransition,
  nextUid,
  onTransitionDone,
  type TransitionDoneHandle,
} from '@cngx/core/utils';
import {
  CNGX_HOTKEY_SCOPE,
  createHotkeyScope,
  type CngxHotkeyScopeNode,
} from '@cngx/common/interactive';
import { CNGX_FOCUSABLE_SELECTOR } from '@cngx/common/a11y';
import { createScrollLock } from '@cngx/common/layout';
import { cngxDevWarn } from '@cngx/utils';
import { firstValueFrom, isObservable, type Observable } from 'rxjs';

import { injectDialogConfig } from '../config/dialog-config';
import { DIALOG_REF, type DialogRef, type DialogState } from './dialog-ref';
import {
  CNGX_DIALOG_ARIA_REGISTRY,
  type CngxDialogAriaRegistry,
  type DialogLabelHandle,
} from './dialog-aria-registry';
import { CngxDialogStack } from './dialog-stack';
import { CngxDialogTitle } from './dialog-title.directive';
import { CngxDialogDescription } from './dialog-description.directive';
import { applySrOnly } from './sr-only';

/**
 * The registry is single-slot per kind, so a second live registration
 * silently wins - surface the authoring error instead of letting the
 * two open paths resolve different labelling. A module function, not a
 * method: a class keeps its methods in the bundle, and an emptied method
 * still pulls `cngxDevWarn` into the production build.
 */
function warnDoubleRegistration(
  id: string,
  kind: 'title' | 'description',
  current: DialogLabelHandle | null,
  next: DialogLabelHandle,
): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  if (current === null || current === next) {
    return;
  }
  cngxDevWarn(
    'CNGX1014',
    `[cngxDialog] dialog "${id}" has a second ${kind} registered while another ` +
      `is live. The dialog references one ${kind} id, and both elements render it; a ` +
      `template-declared ${kind} wins over a registered one. Remove the extra ` +
      `cngxDialog${kind === 'title' ? 'Title' : 'Description'} element.`,
  );
}

/**
 * A non-modal dialog keeps focus on the page, so the only announcement is
 * the title text the dialog writes into its own live region on open. Warn
 * when there is no title text to announce. A module function for the same
 * reason as `warnDoubleRegistration`.
 */
function warnNonModalA11y(id: string, titleText: string): void {
  if (!(typeof ngDevMode !== 'undefined' && ngDevMode)) {
    return;
  }
  if (titleText === '') {
    cngxDevWarn(
      'CNGX1015',
      `[cngxDialog] non-modal dialog "${id}" opened without a title. ` +
        'A non-modal dialog leaves focus on the page and is announced only by ' +
        'reading its title into its live region; with no title text, screen reader ' +
        'users are not told it appeared. Add a [cngxDialogTitle] element with text.',
    );
  }
}

/**
 * Signal-driven state machine for native `<dialog>`.
 *
 * Wraps the browser's `<dialog>` element with reactive state, typed results,
 * deterministic focus management, and full ARIA communication. Supports both
 * modal and non-modal modes, CSS transition-aware open/close lifecycle, and
 * ref-counted scroll locking for stacked modals.
 *
 * The directive implements `DialogRef<T>` and provides itself via `DIALOG_REF`,
 * so child directives (`CngxDialogTitle`, `CngxDialogClose`, etc.) can inject
 * the reference without explicit wiring.
 *
 * State lifecycle: `closed` -> `opening` -> `open` -> `closing` -> `closed`.
 * CSS classes `cngx-dialog--opening`, `cngx-dialog--open`, and
 * `cngx-dialog--closing` are applied to the host for transition hooks.
 *
 * ### Declarative (template-driven)
 * ```html
 * <dialog cngxDialog #dlg="cngxDialog">
 *   <h2 cngxDialogTitle>Delete item?</h2>
 *   <p cngxDialogDescription>This cannot be undone.</p>
 *   <button [cngxDialogClose]="false">Cancel</button>
 *   <button [cngxDialogClose]="true">Delete</button>
 * </dialog>
 * <button (click)="dlg.open()">Delete</button>
 *
 * @if (dlg.lifecycle() === 'closed' && dlg.result() === true) {
 *   <p>Item deleted.</p>
 * }
 * ```
 *
 * ### Programmatic (via CngxDialogOpener)
 * ```typescript
 * const ref = this.dialogService.open<boolean>(ConfirmDialog, {
 *   data: { message: 'Delete item?' },
 * });
 *
 * ref.afterClosed().subscribe(result => {
 *   if (result === true) this.delete();
 * });
 * ```
 *
 * ### Non-modal dialog
 * ```html
 * <dialog cngxDialog [modal]="false" #tooltip="cngxDialog">
 *   <p>Inline tooltip content</p>
 * </dialog>
 * ```
 *
 * ### Custom focus target
 * ```html
 * <dialog cngxDialog [autoFocus]="'#name-input'">
 *   <input id="name-input" />
 * </dialog>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/dialog/dialog/dialog.directive.ts
 * @since 0.3.0
 * @relatedTo CngxBottomSheet, CngxDialogOpener, CngxDialogTitle, CngxDialogClose, CngxDialogDraggable
 * <example-url>/#/common/dialog/alert-dialog</example-url>
 * <example-url>/#/common/dialog/bottom-sheet</example-url>
 * <example-url>/#/common/dialog/cngxdialogopener-programmatic</example-url>
 * <example-url>/#/common/dialog/draggable-dialog</example-url>
 * <example-url>/#/common/dialog/fully-declarative</example-url>
 * <example-url>/#/common/dialog/grid-snap-live-vs-release</example-url>
 * <example-url>/#/common/dialog/nested-dialogs-cngxdialogstack</example-url>
 * <example-url>/#/common/dialog/non-modal-panel</example-url>
 * <example-url>/#/common/dialog/programmatic-control</example-url>
 * <example-url>/#/common/dialog/template-directives</example-url>
 * @axis level organism
 */
@Directive({
  selector: 'dialog[cngxDialog]',
  exportAs: 'cngxDialog',
  standalone: true,
  providers: [
    { provide: DIALOG_REF, useExisting: CngxDialog },
    { provide: CNGX_DIALOG_ARIA_REGISTRY, useExisting: CngxDialog },
    { provide: CNGX_HOTKEY_SCOPE, useFactory: () => inject(CngxDialog).hotkeyScope },
  ],
  host: {
    '[class.cngx-dialog--opening]': 'isOpening()',
    '[class.cngx-dialog--open]': 'isOpen()',
    '[class.cngx-dialog--closing]': 'isClosing()',
    '[class.cngx-dialog--modal]': 'modal()',
    '[attr.aria-modal]': 'ariaModal()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-describedby]': 'ariaDescribedBy()',
    '[class.cngx-dialog--pending]': 'isPending()',
    '[attr.aria-busy]': 'ariaBusy()',
    '[class.cngx-dialog--error]': 'effectiveError()',
    '[style.--cngx-dialog-backdrop-opacity]': 'backdropOpacity()',
    '(cancel)': 'handleCancel($event)',
    '(pointerdown)': 'handlePointerDown($event)',
    '(click)': 'handleClick($event)',
  },
})
export class CngxDialog<T = unknown> implements DialogRef<T>, CngxDialogAriaRegistry {
  private readonly elRef = inject<ElementRef<HTMLDialogElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly renderer = inject(Renderer2);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogStack = inject(CngxDialogStack);
  private readonly labels = coerceSignal(injectDialogConfig().labels);

  // Armed while a close transition runs; cancelled on destroy so the
  // transitionend listener and fallback timer never outlive the directive.
  private pendingClose: TransitionDoneHandle | null = null;

  private readonly titleDirective = contentChild(CngxDialogTitle);
  private readonly descriptionDirective = contentChild(CngxDialogDescription);

  // Push-registered counterparts of the content queries above. Programmatic
  // content lives in a dynamically created view the queries cannot see, so
  // sources register through CNGX_DIALOG_ARIA_REGISTRY instead.
  private readonly registeredTitle = signal<DialogLabelHandle | null>(null);
  private readonly registeredDescription = signal<DialogLabelHandle | null>(null);
  private readonly supplementalDescribedByIds = signal<readonly (string | Signal<string>)[]>([]);

  /**
   * Whether the dialog opens as modal (`showModal()`) or non-modal (`show()`).
   *
   * Modal dialogs block interaction with the rest of the page, acquire a
   * scroll lock, and participate in the `CngxDialogStack` for backdrop
   * management. Non-modal dialogs do not.
   *
   * @defaultValue `true`
   */
  readonly modal = input(true);

  /**
   * Whether clicking the backdrop dismisses the dialog.
   *
   * Only applies to modal dialogs. When `true`, a click on the
   * `::backdrop` pseudo-element calls `dismiss()`.
   *
   * @defaultValue `true`
   */
  readonly closeOnBackdropClick = input(true);

  /**
   * Whether pressing Escape dismisses the dialog.
   *
   * Only applies to modal dialogs. The native `cancel` event is always
   * prevented; this input controls whether `dismiss()` is called in response.
   *
   * @defaultValue `true`
   */
  readonly closeOnEscape = input(true);

  /**
   * Focus strategy applied after the dialog transitions to `'open'`.
   *
   * Only applies to modal dialogs.
   *
   * - `'first-focusable'` -- focus the first `[autofocus]` element, or the
   *   first element in DOM order matching `CNGX_FOCUSABLE_SELECTOR` (default)
   * - `'none'` -- do not move focus
   * - Any CSS selector string -- focus the first element matching the selector
   *
   * @defaultValue `'first-focusable'`
   */
  readonly autoFocus = input<'first-focusable' | 'none' | (string & {})>('first-focusable');

  /**
   * Fallback element to focus when the original trigger element has been
   * removed from the DOM by the time the dialog closes.
   *
   * When not set and the trigger is gone, no focus return occurs.
   */
  readonly focusFallback = input<HTMLElement | undefined>(undefined);

  /**
   * Bind an async state - drives pending (aria-busy, prevents close) and
   * error from a single source. When set, takes precedence over the
   * `[error]` boolean input and `[submitAction]`.
   *
   * When `state.status()` is `'pending'`, the dialog prevents close/dismiss
   * and applies `aria-busy`. When `state.status()` is `'error'`, the dialog
   * applies `cngx-dialog--error` and announces the error via the SR live region.
   */
  readonly state = input<CngxAsyncState<unknown> | undefined>(undefined);

  /**
   * Async action to execute when `close(value)` is called.
   *
   * Receives the close value as parameter. On success, the dialog auto-closes.
   * On error, the dialog stays open with `cngx-dialog--error` and the error
   * is announced to screen readers.
   *
   * When set, `close(value)` no longer closes immediately - it enters a
   * `submitting` phase (`isPending() = true`, `aria-busy`, close blocked).
   *
   * The submit lifecycle is exposed via `submitState: CngxAsyncState<unknown>`.
   * Ignored when `[state]` input is also set (external state takes precedence).
   */
  readonly submitAction = input<((value: T) => Promise<unknown> | Observable<unknown>) | undefined>(
    undefined,
  );

  /**
   * Whether the dialog is in an error state. Fallback when neither `[state]`
   * nor `[submitAction]` is set.
   *
   * When `true`, applies the `cngx-dialog--error` CSS class on the host.
   * Use this to communicate form submission failures or other error
   * conditions visually.
   *
   * Pair with `cngx-form-errors` (`role="alert"`) inside the dialog for
   * WCAG-compliant error announcements.
   *
   * @defaultValue `false`
   */
  readonly error = input(false);

  private readonly lifecycleSignal = signal<DialogState>('closed');
  private readonly resultSignal = signal<T | 'dismissed' | undefined>(undefined);
  private readonly idSignal = signal(nextUid('cngx-dialog'));
  private readonly triggerElement = signal<HTMLElement | null>(null);

  /**
   * Current lifecycle state of the dialog.
   *
   * Possible values: `'closed'`, `'opening'`, `'open'`, `'closing'`.
   */
  readonly lifecycle = this.lifecycleSignal.asReadonly();

  /**
   * The typed result of the dialog.
   *
   * - `undefined` before close (reset on each `open()` call)
   * - `'dismissed'` when dismissed via Escape or backdrop click
   * - `T` when closed with an explicit value via `close(value)`
   */
  readonly result = this.resultSignal.asReadonly();

  /** Unique auto-generated ID for this dialog instance. Used for ARIA and stack tracking. */
  readonly id = this.idSignal.asReadonly();

  private readonly submitStatusState = signal<AsyncStatus>('idle');
  private readonly submitErrorState = signal<unknown>(undefined);

  /**
   * Async state of the submit channel.
   *
   * Populated when `[submitAction]` is set. Tracks `idle` -> `pending` ->
   * `success`/`error`. When `submitAction` is not set, remains at `'idle'`.
   *
   * Bind to any state consumer: `<cngx-alert [state]="dlg.submitState" />`.
   */
  readonly submitState: CngxAsyncState<unknown> = buildAsyncStateView<unknown>({
    status: this.submitStatusState.asReadonly(),
    data: computed(() => undefined),
    error: this.submitErrorState.asReadonly(),
  });

  /**
   * `true` when any async operation is pending. Blocks close/dismiss and sets `aria-busy`.
   *
   * External `[state]` short-circuits - when set, `submitAction` is ignored by the
   * `close()` guard (`action && !this.state()`), so `submitStatusState` stays `'idle'`.
   */
  readonly isPending = computed(() => {
    const ext = this.state();
    if (ext) {
      return ext.isPending();
    }
    return this.submitStatusState() === 'pending';
  });
  // One read of `isPending` per host block: the pending class re-reads it
  // after other reads, which walks its producer list.
  protected readonly ariaBusy = computed<true | null>(() => this.isPending() || null);

  /**
   * Resolved error - external `[state]` takes precedence over submit state,
   * which takes precedence over the boolean `[error]` input.
   */
  protected readonly effectiveError = computed(() => {
    const ext = this.state();
    if (ext) {
      return !!ext.error();
    }
    // Use !== undefined to catch falsy error values (0, '', false)
    if (this.submitErrorState() !== undefined) {
      return true;
    }
    return this.error();
  });

  protected readonly isOpening = computed(() => this.lifecycleSignal() === 'opening');
  protected readonly isOpen = computed(() => this.lifecycleSignal() === 'open');
  protected readonly isClosing = computed(() => this.lifecycleSignal() === 'closing');

  protected readonly ariaModal = computed(() =>
    this.openedAsModal() && this.lifecycleSignal() !== 'closed' ? 'true' : null,
  );

  protected readonly ariaLabelledBy = computed(
    () => (this.titleDirective() ?? this.registeredTitle())?.id() ?? null,
  );

  protected readonly ariaDescribedBy = computed(() => {
    const ids: string[] = [];

    const descriptionId = (this.descriptionDirective() ?? this.registeredDescription())?.id();
    if (descriptionId) {
      ids.push(descriptionId);
    }
    for (const id of this.supplementalDescribedByIds()) {
      ids.push(typeof id === 'string' ? id : id());
    }

    return ids.length > 0 ? ids.join(' ') : null;
  });

  protected readonly backdropOpacity = computed(() =>
    this.dialogStack.topmost() === this.idSignal() ? '1' : '0',
  );

  private liveRegion: HTMLSpanElement | null = null;

  /** The title text the open announcement reads; `''` when there is none. */
  private currentTitleText(): string {
    return (this.titleDirective() ?? this.registeredTitle())?.textContent?.() ?? '';
  }

  /**
   * The modal mode latched at `open()`. Everything that depends on how the
   * dialog actually opened derives from this - scroll-lock release, stack
   * pop, Escape/backdrop dismissal, focus strategy, and `aria-modal` -
   * so toggling `[modal]` while open can neither unbalance the ref count
   * nor strand a rendered backdrop without its dismissal surface.
   */
  private readonly openedAsModal = signal(false);

  /**
   * @internal Hotkey scope of the dialog subtree: modal while opened as a
   * modal, so app bindings outside stay quiet while focus is inside, and
   * inactive while closed, so bindings inside never fire from a hidden dialog.
   */
  readonly hotkeyScope: CngxHotkeyScopeNode = createHotkeyScope({
    element: this.elRef.nativeElement,
    modal: this.openedAsModal.asReadonly(),
    active: computed(() => this.lifecycleSignal() !== 'closed'),
    parent: inject(CNGX_HOTKEY_SCOPE, { optional: true, skipSelf: true }),
    destroyRef: this.destroyRef,
  });

  constructor() {
    this.createLiveRegion();

    effect(() => {
      if (this.lifecycleSignal() === 'open') {
        const titleText = untracked(() => this.currentTitleText());
        // Checked where the announcement reads the title: an opener-created
        // dialog's title only exists once its content view has rendered.
        if (typeof ngDevMode !== 'undefined' && ngDevMode && !untracked(this.openedAsModal)) {
          warnNonModalA11y(untracked(this.idSignal), titleText);
        }
        if (titleText && this.liveRegion) {
          this.liveRegion.textContent = titleText;
          // Clear after one frame so subsequent opens re-announce
          requestAnimationFrame(() => {
            if (this.liveRegion) {
              this.liveRegion.textContent = '';
            }
          });
        }
      }
    });

    effect(() => {
      // The error VALUE is the announce trigger and stays tracked: the
      // boolean effectiveError() alone is equal-cut on true -> false -> true,
      // so a retried identical failure would never re-fire this effect.
      if (this.effectiveError() && this.liveRegion) {
        const errMsg = this.state()?.error() ?? this.submitErrorState();
        // The fallback copy is read untracked: a language switch must not
        // re-fire the announcement; the next error speaks the new language.
        this.liveRegion.textContent =
          typeof errMsg === 'string' ? errMsg : untracked(() => this.labels().errorFallback);
        // Clear after one frame (same pattern as the title announce) so a
        // repeated identical error is a fresh mutation the SR re-announces.
        requestAnimationFrame(() => {
          if (this.liveRegion) {
            this.liveRegion.textContent = '';
          }
        });
      }
    });

    this.destroyRef.onDestroy(() => {
      // finalize() disarms pendingClose; a 'closed' lifecycle means it
      // already ran and the handle is gone.
      if (this.lifecycleSignal() !== 'closed') {
        this.finalize();
      }
    });
  }

  /**
   * Register the labelling source for `aria-labelledby` and the open announce.
   *
   * A present content-queried title wins over the registered handle (same
   * directive in the declarative case - identical id either way).
   *
   * @internal CNGX_DIALOG_ARIA_REGISTRY implementation - not public API.
   */
  registerTitle(handle: DialogLabelHandle): () => void {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      warnDoubleRegistration(
        untracked(this.idSignal),
        'title',
        untracked(this.registeredTitle),
        handle,
      );
    }
    this.registeredTitle.set(handle);
    return () =>
      this.registeredTitle.update((current) => (current === handle ? null : current));
  }

  /**
   * Register the primary description source for `aria-describedby`.
   *
   * @internal CNGX_DIALOG_ARIA_REGISTRY implementation - not public API.
   */
  registerDescription(handle: DialogLabelHandle): () => void {
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      warnDoubleRegistration(
        untracked(this.idSignal),
        'description',
        untracked(this.registeredDescription),
        handle,
      );
    }
    this.registeredDescription.set(handle);
    return () =>
      this.registeredDescription.update((current) => (current === handle ? null : current));
  }

  /**
   * Register a supplemental `aria-describedby` id, merged after the
   * description id in registration order.
   *
   * @internal CNGX_DIALOG_ARIA_REGISTRY implementation - not public API.
   */
  registerDescribedBy(id: string | Signal<string>): () => void {
    this.supplementalDescribedByIds.update((ids) => [...ids, id]);
    return () => this.supplementalDescribedByIds.update((ids) => ids.filter((x) => x !== id));
  }

  /**
   * Open the dialog.
   *
   * Resets the result from any previous open/close cycle, stores the
   * currently focused element for focus return, and calls the native
   * `showModal()` or `show()` depending on the `modal` input.
   *
   * No-op if the dialog is already open or in a transition state.
   */
  open(): void {
    if (this.lifecycleSignal() !== 'closed') {
      return;
    }

    const dialog = this.dialogElement;

    this.resultSignal.set(undefined);
    this.submitStatusState.set('idle');
    this.submitErrorState.set(undefined);

    this.triggerElement.set(this.doc.activeElement as HTMLElement | null);

    this.lifecycleSignal.set('opening');

    this.openedAsModal.set(this.modal());
    if (this.openedAsModal()) {
      dialog.showModal();
      this.acquireScrollLock();
      this.dialogStack.push(this.idSignal());
    } else {
      dialog.show();
    }

    // Transition to open after browser paints the opening class
    requestAnimationFrame(() => {
      if (this.lifecycleSignal() !== 'opening') {
        return;
      }
      this.lifecycleSignal.set('open');
      this.moveFocus();
    });
  }

  /**
   * Close the dialog with a typed result.
   *
   * When `[submitAction]` is set and `[state]` is not set, executes the action
   * with `value` before closing. The dialog enters a submitting phase
   * (`isPending() = true`) - on success it auto-closes, on error it stays open.
   *
   * When `[submitAction]` is not set (or `[state]` overrides), closes immediately.
   *
   * No-op if the dialog is not in the `'open'` or `'opening'` state, or if
   * already pending.
   *
   * @param value - The typed result to deliver to consumers.
   */
  close(value: T): void {
    if (this.lifecycleSignal() !== 'open' && this.lifecycleSignal() !== 'opening') {
      return;
    }
    if (this.isPending()) {
      return;
    }

    const action = this.submitAction();
    if (action && !this.state()) {
      void this.executeSubmit(action, value);
    } else {
      this.resultSignal.set(value);
      this.startClosing();
    }
  }

  /**
   * Dismiss the dialog without a typed result.
   *
   * Sets `result` to `'dismissed'`, then initiates the closing transition.
   * Typically triggered by Escape key or backdrop click, but can be called
   * directly. No-op if the dialog is not in the `'open'` or `'opening'` state.
   */
  dismiss(): void {
    if (this.lifecycleSignal() !== 'open' && this.lifecycleSignal() !== 'opening') {
      return;
    }
    if (this.isPending()) {
      return;
    }
    this.resultSignal.set('dismissed');
    this.startClosing();
  }

  private async executeSubmit(
    action: (value: T) => Promise<unknown> | Observable<unknown>,
    value: T,
  ): Promise<void> {
    this.submitStatusState.set('pending');
    this.submitErrorState.set(undefined);

    try {
      const result$ = action(value);
      const promise = isObservable(result$)
        ? firstValueFrom(result$, { defaultValue: undefined })
        : result$;
      await promise;

      // Guard against post-destroy signal writes
      if (this.lifecycleSignal() === 'closed') {
        return;
      }

      this.submitStatusState.set('success');
      this.resultSignal.set(value);
      this.startClosing();
    } catch (err: unknown) {
      // Guard against post-destroy signal writes
      if (this.lifecycleSignal() === 'closed') {
        return;
      }

      this.submitStatusState.set('error');
      this.submitErrorState.set(err);
    }
  }

  protected handleCancel(event: Event): void {
    event.preventDefault();
    if (this.closeOnEscape() && this.openedAsModal()) {
      this.dismiss();
    }
  }

  /**
   * `true` when the last pointerdown landed on the backdrop (the dialog
   * element itself, outside the content rect). Backdrop dismissal requires
   * the interaction to START there: a text-selection drag that begins inside
   * the content and releases over the backdrop synthesises a click with
   * outside coordinates and must not dismiss.
   */
  private pointerDownOnBackdrop = false;

  protected handlePointerDown(event: PointerEvent): void {
    this.pointerDownOnBackdrop =
      event.target === this.dialogElement && this.isOutsideContentRect(event.clientX, event.clientY);
  }

  protected handleClick(event: MouseEvent): void {
    const startedOnBackdrop = this.pointerDownOnBackdrop;
    this.pointerDownOnBackdrop = false;

    if (!this.openedAsModal() || !this.closeOnBackdropClick()) {
      return;
    }
    if (this.lifecycleSignal() !== 'open') {
      return;
    }
    // Keyboard "clicks" (Enter/Space on a child control) report (0, 0)
    // coordinates - the target guard rejects them because they target the
    // control, never the dialog element itself.
    if (event.target !== this.dialogElement || !startedOnBackdrop) {
      return;
    }
    if (this.isOutsideContentRect(event.clientX, event.clientY)) {
      this.dismiss();
    }
  }

  /** Backdrop test: coordinates outside the dialog's content rect. */
  private isOutsideContentRect(x: number, y: number): boolean {
    const rect = this.dialogElement.getBoundingClientRect();
    return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
  }

  private get dialogElement(): HTMLDialogElement {
    return this.elRef.nativeElement;
  }

  private startClosing(): void {
    if (hasTransition(this.dialogElement)) {
      this.lifecycleSignal.set('closing');
      this.pendingClose = onTransitionDone(this.dialogElement, () => this.finalize());
    } else {
      this.finalize();
    }
  }

  private finalize(): void {
    // Disarm any pending close wait no matter which path got here, so the
    // settled handle never lingers as a stale armed field.
    this.pendingClose?.cancel();
    this.pendingClose = null;

    const dialog = this.dialogElement;

    if (dialog.open) {
      dialog.close();
    }

    if (this.openedAsModal()) {
      this.releaseScrollLock();
      this.dialogStack.pop(this.idSignal());
      this.openedAsModal.set(false);
    }

    this.lifecycleSignal.set('closed');
    this.returnFocus();
  }

  private moveFocus(): void {
    if (!this.openedAsModal()) {
      return;
    }

    const strategy = this.autoFocus();
    const dialog = this.dialogElement;

    if (strategy === 'none') {
      return;
    }

    if (strategy === 'first-focusable') {
      // Native dialog with autofocus attribute works; otherwise focus first focusable
      const autofocusEl = dialog.querySelector<HTMLElement>('[autofocus]');
      if (autofocusEl) {
        autofocusEl.focus();
        return;
      }

      dialog.querySelector<HTMLElement>(CNGX_FOCUSABLE_SELECTOR)?.focus();
    } else {
      const target = dialog.querySelector<HTMLElement>(strategy);
      target?.focus();
    }
  }

  private returnFocus(): void {
    const trigger = this.triggerElement();

    if (trigger?.isConnected) {
      trigger.focus();
    } else {
      const fallback = this.focusFallback();
      fallback?.focus();
    }

    this.triggerElement.set(null);
  }

  private createLiveRegion(): void {
    const span = this.renderer.createElement('span') as HTMLSpanElement;
    span.setAttribute('aria-live', 'polite');
    span.setAttribute('aria-atomic', 'true');
    applySrOnly(span);
    this.renderer.appendChild(this.dialogElement, span);
    this.liveRegion = span;
  }

  /**
   * Release function of the currently held scroll lock, `null` while not
   * locked. The shared `createScrollLock` core (single WeakMap owner in
   * `@cngx/common/layout`) keeps this instance's count in the same registry
   * as `CngxScrollLock`, so interleaved dialog + directive locks restore the
   * saved overflow values correctly.
   */
  private scrollLockRelease: (() => void) | null = null;

  private acquireScrollLock(): void {
    this.scrollLockRelease ??= createScrollLock(this.doc.documentElement);
  }

  private releaseScrollLock(): void {
    this.scrollLockRelease?.();
    this.scrollLockRelease = null;
  }
}
