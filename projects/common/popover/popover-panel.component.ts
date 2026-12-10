import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  untracked,
  ViewEncapsulation,
} from '@angular/core';
import { CngxCloseButton } from '@cngx/common/button';
import { type AsyncView, resolveAsyncView } from '@cngx/common/data';
import { createLanguageSection } from '@cngx/core/i18n';
import type { CngxAsyncState } from '@cngx/core/utils';
import { createOverrideMerge, nextUid } from '@cngx/core/utils';

import { CNGX_POPOVER_ARROW_BOUNDS, type CngxPopoverArrowBounds } from './popover-arrow-bounds';
import { CNGX_POPOVER_LANGUAGE_EN } from './i18n/popover-language-section';
import { CNGX_POPOVER_PANEL_CONFIG } from './popover-panel.config';
import {
  CngxPopoverArrow,
  type CngxPopoverArrowContext,
  CngxPopoverClose,
  CngxPopoverEmpty,
  CngxPopoverError,
  CngxPopoverFooter,
  CngxPopoverHeader,
  CngxPopoverLoading,
} from './popover-panel-slots';
import { CngxPopover } from './popover.directive';
import type { PopoverPanelRole } from './popover.types';

/**
 * @internal The popover section of the active language pack over the English
 * copy, shared app-wide so every panel merges `config.labels` over the same
 * signal - and `createOverrideMerge` then shares one merge per config object.
 */
const injectPopoverPanelLanguage = createLanguageSection('popover', CNGX_POPOVER_LANGUAGE_EN);

/**
 * Rich popover panel molecule with header/body/footer slots, variant
 * styling, arrow, close button, and content state templates.
 *
 * Composes `CngxPopover` via `hostDirectives` - all popover inputs
 * (`placement`, `positionTryFallbacks`, `offset`, `closeOnEscape`,
 * `closeOnOutsideClick`, `mode`, `exclusive`, `cngxPopoverOpen`) are
 * forwarded.
 *
 * ### Focus return
 * On by default: when the panel closes and focus would otherwise be lost
 * (on `body`, on `<html>` or inside the panel), its `CngxPopoverTrigger`
 * returns focus to the element focused before open. Opt out with
 * `[restoreFocus]="false"` on the trigger. A close that moves focus to
 * another control leaves it there.
 *
 * The `variant` input is a free-form string mapped to a CSS class
 * (`cngx-popover-panel--{variant}`). Five variants are pre-themed
 * in `popover-panel-theme.scss`: `default`, `info`, `warning`,
 * `danger`, `success`. Add custom variants via CSS.
 *
 * ### Basic with header/body/footer
 * ```html
 * <button [cngxPopoverTrigger]="panel" (click)="panel.popover.toggle()">Menu</button>
 * <cngx-popover-panel #panel variant="danger" [showClose]="true" [showArrow]="true">
 *   <span cngxPopoverHeader>Delete Item?</span>
 *   <p cngxPopoverBody>This action cannot be undone.</p>
 *   <div cngxPopoverFooter>
 *     <button cngxPopoverDismiss>Cancel</button>
 *     <button cngxPopoverAction="solid" tone="danger" [action]="delete">Delete</button>
 *   </div>
 * </cngx-popover-panel>
 * ```
 *
 * ### With loading state
 * ```html
 * <cngx-popover-panel [loading]="isLoading()" [error]="loadError()">
 *   <p cngxPopoverBody>Loaded content here</p>
 *   <ng-template cngxPopoverLoading>Loading...</ng-template>
 *   <ng-template cngxPopoverError let-err>Failed: {{ err }}</ng-template>
 * </cngx-popover-panel>
 * ```
 *
 * ### State copy
 * The loading, error and empty views never render an empty box. Without a
 * slot template each shows default copy, resolved in this order: the
 * projected `*cngxPopoverLoading` / `*cngxPopoverError` / `*cngxPopoverEmpty`
 * template (replaces the whole node), then `[loadingText]` / `[errorText]` /
 * `[emptyText]`, then `withPopoverPanelLabels(...)`, then the `popover`
 * section of the language pack. The header row (title and close button)
 * stays in every view.
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/popover/popover-panel.component.ts
 * @since 0.3.0
 * @relatedTo CngxPopover, CngxPopoverAction, CngxPopoverDismiss, CngxPopoverHeader, CngxPopoverBody, CngxPopoverFooter
 * @slot cngxPopoverArrow Replaces the pointer that ties the panel to its trigger.
 * @slot cngxPopoverClose Replaces the dismiss control.
 * @slot cngxPopoverLoading Rendered while the panel's content is loading.
 * @slot cngxPopoverEmpty Rendered when the panel has nothing to show.
 * @slot cngxPopoverError Rendered when the panel's content failed to load.
 * <example-url>/#/common/popover/popover-panel/content-states</example-url>
 * <example-url>/#/common/popover/popover-panel/variants</example-url>
 * <example-url>/#/common/popover/popover-panel/with-footer-actions</example-url>
 * @axis level organism
 */
@Component({
  selector: 'cngx-popover-panel',
  standalone: true,
  imports: [NgTemplateOutlet, CngxCloseButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  exportAs: 'cngxPopoverPanel',
  providers: [{ provide: CNGX_POPOVER_ARROW_BOUNDS, useExisting: CngxPopoverPanel }],
  hostDirectives: [
    {
      directive: CngxPopover,
      inputs: [
        'placement',
        'positionTryFallbacks',
        'offset',
        'closeOnEscape',
        'closeOnOutsideClick',
        'mode',
        'exclusive',
        'cngxPopoverOpen',
      ],
      outputs: ['opened', 'closed'],
    },
  ],
  host: {
    '[class]': 'hostClass()',
    '[attr.role]': 'role()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '[attr.aria-describedby]': 'ariaDescribedBy()',
    '[attr.aria-busy]': "view() === 'skeleton' || null",
  },
  template: `
    @if (showArrow()) {
      @if (arrowTpl(); as tpl) {
        <ng-container *ngTemplateOutlet="tpl; context: arrowContext()" />
      } @else {
        <div class="cngx-popover-panel__arrow"></div>
      }
    }

    @if (hasHeader() || showClose()) {
      <div class="cngx-popover-panel__header-row">
        <div class="cngx-popover-panel__header" [id]="headerId">
          <ng-content select="[cngxPopoverHeader]" />
        </div>
        @if (showClose()) {
          @if (closeTpl(); as tpl) {
            <ng-container *ngTemplateOutlet="tpl.templateRef" />
          } @else {
            <button
              cngxCloseButton
              [attr.aria-label]="closeLabel()"
              class="cngx-popover-panel__close"
              (click)="popover.hide()"
            ></button>
          }
        }
      </div>
    }

    @if (view() === 'skeleton') {
      <div class="cngx-popover-panel__loading">
        @if (loadingTpl(); as tpl) {
          <ng-container
            *ngTemplateOutlet="
              tpl.templateRef;
              context: { $implicit: resolvedLoadingText(), text: resolvedLoadingText() }
            "
          />
        } @else {
          {{ resolvedLoadingText() }}
        }
      </div>
    } @else if (view() === 'error' || view() === 'content+error') {
      <div class="cngx-popover-panel__error" [id]="errorId">
        @if (errorTpl(); as tpl) {
          <ng-container
            *ngTemplateOutlet="
              tpl.templateRef;
              context: { $implicit: viewError(), error: viewError(), text: resolvedErrorText() }
            "
          />
        } @else {
          {{ resolvedErrorText() }}
        }
      </div>
    } @else if (view() === 'empty') {
      <div class="cngx-popover-panel__empty" [id]="emptyId">
        @if (emptyTpl(); as tpl) {
          <ng-container
            *ngTemplateOutlet="
              tpl.templateRef;
              context: { $implicit: resolvedEmptyText(), text: resolvedEmptyText() }
            "
          />
        } @else {
          {{ resolvedEmptyText() }}
        }
      </div>
    } @else if (view() === 'content') {
      <div class="cngx-popover-panel__body" [id]="bodyId">
        <ng-content select="[cngxPopoverBody]" />
        <ng-content />
      </div>
      @if (hasFooter()) {
        <div class="cngx-popover-panel__footer">
          <ng-content select="[cngxPopoverFooter]" />
        </div>
      }
    }
  `,
  styleUrls: ['./popover-panel.component.css'],
})
export class CngxPopoverPanel implements CngxPopoverArrowBounds {
  /** The underlying popover state machine. */
  readonly popover = inject(CngxPopover, { self: true });
  private readonly config = inject(CNGX_POPOVER_PANEL_CONFIG);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Cached panel border-radius. Read lazily from the host's computed
   * style on first access so `CngxPopover` can consume it via
   * `CNGX_POPOVER_ARROW_BOUNDS` without forcing a layout flush per
   * resize tick. The custom property is declared on `:scope` so the
   * value is valid from instantiation onward.
   */
  private _cachedBorderRadius: number | null = null;

  /** @internal - implements `CngxPopoverArrowBounds`. */
  get borderRadius(): number {
    if (this._cachedBorderRadius === null) {
      const raw = getComputedStyle(this.hostRef.nativeElement).getPropertyValue(
        '--cngx-popover-panel-border-radius',
      );
      this._cachedBorderRadius = Number.parseFloat(raw) || 12;
    }
    return this._cachedBorderRadius;
  }

  /**
   * Variant string - mapped to CSS class `cngx-popover-panel--{variant}`.
   * Pre-themed: `default`, `info`, `warning`, `danger`, `success`.
   * Add custom variants via CSS.
   */
  readonly variant = input<string | undefined>(undefined);

  /**
   * ARIA role applied to the panel host. Defaults to `'dialog'` because
   * the panel pairs `aria-labelledby` (header) with `aria-describedby`
   * (body) - the standard dialog pattern. Override with `'alertdialog'`
   * for irrecoverable confirmations, `'tooltip'` for passive callouts,
   * or `'menu'` when the panel hosts a menu.
   *
   * The trigger's `aria-haspopup` is hinted to `'dialog'` in tandem via
   * the popover's `haspopup` signal; consumers overriding `role` here
   * should also override `haspopup` on the trigger to match.
   */
  readonly role = input<PopoverPanelRole>('dialog');

  /** Show a close button. Falls back to global config from `providePopoverPanel(withCloseButton())`. */
  readonly showCloseInput = input<boolean | undefined>(undefined, { alias: 'showClose' });

  /** Show an arrow. Falls back to global config from `providePopoverPanel(withArrow())`. */
  readonly showArrowInput = input<boolean | undefined>(undefined, { alias: 'showArrow' });

  /**
   * Panel copy: `config.labels` over the popover section of the active
   * language pack, one shared merge per config object.
   */
  private readonly labels = createOverrideMerge(injectPopoverPanelLanguage(), this.config.labels);

  /** Accessible name of the built-in close button. */
  protected readonly closeLabel = computed(() => this.labels().close);

  /**
   * Copy of the state views: rendered without a slot template, handed to a
   * slot template as its `text` context. Input, then config, then pack.
   * Read tracked on purpose - the panel has no live region, so a language
   * flip only updates the visible text in place.
   */
  protected readonly resolvedLoadingText = computed(
    () => this.loadingText() ?? this.labels().loading,
  );
  protected readonly resolvedErrorText = computed(() => this.errorText() ?? this.labels().error);
  protected readonly resolvedEmptyText = computed(() => this.emptyText() ?? this.labels().empty);

  /** Resolved showClose - input takes precedence over config. */
  readonly showClose = computed(() => this.showCloseInput() ?? this.config.showClose ?? false);

  /** Resolved showArrow - input takes precedence over config. */
  readonly showArrow = computed(() => this.showArrowInput() ?? this.config.showArrow ?? false);

  /**
   * Bind an async state - drives loading, error, and empty slots from a single source.
   * When set, takes precedence over individual `[loading]`, `[error]`, `[empty]` inputs.
   */
  readonly state = input<CngxAsyncState<unknown> | undefined>(undefined);

  /** Whether the panel content is in a loading state. Fallback when `[state]` is not set. */
  readonly loading = input(false);

  /** Error value when content loading failed. Fallback when `[state]` is not set. */
  readonly error = input<unknown>(undefined);

  /** Whether the panel content is empty. Fallback when `[state]` is not set. */
  readonly empty = input(false);

  /**
   * Text shown in the loading view when no `*cngxPopoverLoading` template is
   * projected. Unbound, it falls back to `withPopoverPanelLabels` and the
   * `popover` section of the language pack.
   */
  readonly loadingText = input<string | undefined>(undefined);

  /**
   * Text shown in the error view when no `*cngxPopoverError` template is
   * projected. Unbound, it falls back to `withPopoverPanelLabels` and the
   * `popover` section of the language pack.
   */
  readonly errorText = input<string | undefined>(undefined);

  /**
   * Text shown in the empty view when no `*cngxPopoverEmpty` template is
   * projected. Unbound, it falls back to `withPopoverPanelLabels` and the
   * `popover` section of the language pack.
   */
  readonly emptyText = input<string | undefined>(undefined);

  /**
   * @internal The one view the panel body renders. A bound `[state]` goes
   * through the shared `resolveAsyncView` table (the same derivation the
   * select panel uses), so a first-load error shows the error slot and an
   * idle state renders no body (`'none'`). Without `[state]` the manual
   * inputs resolve in the order loading, error, empty.
   */
  protected readonly view = computed<AsyncView>(() => {
    const s = this.state();
    if (s) {
      return resolveAsyncView(s.status(), s.isFirstLoad(), s.isEmpty());
    }
    if (this.loading()) {
      return 'skeleton';
    }
    if (this.error()) {
      return 'error';
    }
    if (this.empty()) {
      return 'empty';
    }
    return 'content';
  });

  /** @internal The error handed to the `*cngxPopoverError` template. */
  protected readonly viewError = computed<unknown>(() => {
    const s = this.state();
    return s ? s.error() : this.error();
  });

  protected readonly headerSlot = contentChild(CngxPopoverHeader);
  protected readonly footerSlot = contentChild(CngxPopoverFooter);
  protected readonly closeTpl = contentChild(CngxPopoverClose);
  protected readonly loadingTpl = contentChild(CngxPopoverLoading);
  protected readonly emptyTpl = contentChild(CngxPopoverEmpty);
  protected readonly errorTpl = contentChild(CngxPopoverError);
  protected readonly arrowTplDirective = contentChild(CngxPopoverArrow);

  /**
   * Three-stage cascade for the arrow ornament:
   * 1. Per-instance `*cngxPopoverArrow` template (contentChild).
   * 2. App-wide `CNGX_POPOVER_PANEL_CONFIG.templates.arrow`
   *    (via `providePopoverPanel(withArrowTemplate(...))`).
   * 3. `null` -> the panel renders the default rotated-diamond markup.
   */
  protected readonly arrowTpl = computed(
    () => this.arrowTplDirective()?.templateRef ?? this.config.templates?.arrow ?? null,
  );

  /**
   * Context surface for projected `*cngxPopoverArrow` templates.
   * `equal` keeps the reference stable across re-evaluations whose
   * inputs round-trip to the same `{ edge, offsetPx }` - required for
   * any object-returning computed per the Equality discipline rule.
   */
  protected readonly arrowContext = computed<CngxPopoverArrowContext>(
    () => {
      const raw = this.popover.arrowOffset();
      const parsed = raw === null ? null : Number.parseFloat(raw);
      return {
        edge: this.popover.resolvedEdge(),
        offsetPx: parsed !== null && Number.isFinite(parsed) ? parsed : null,
      };
    },
    { equal: (a, b) => a.edge === b.edge && a.offsetPx === b.offsetPx },
  );

  /** Auto-detected from projected `[cngxPopoverHeader]` content. */
  protected readonly hasHeader = computed(() => !!this.headerSlot());

  /** Auto-detected from projected `[cngxPopoverFooter]` content. */
  protected readonly hasFooter = computed(() => !!this.footerSlot());

  private readonly uid = nextUid('cngx-pp');
  protected readonly headerId = `${this.uid}-header`;
  protected readonly bodyId = `${this.uid}-body`;
  protected readonly errorId = `${this.uid}-error`;
  protected readonly emptyId = `${this.uid}-empty`;

  /**
   * Only point to the header when one is projected. The header row renders
   * in every view (loading, error, empty, content), so `hasHeader()` alone is
   * the gate: with a header the reference always resolves, and without one a
   * bare id would leave AT with an empty accessible name.
   */
  protected readonly ariaLabelledBy = computed(() => (this.hasHeader() ? this.headerId : null));

  /**
   * The surface that describes the current view: the body in `content`, the
   * error surface in `error` / `content+error`, the empty surface in `empty`.
   * Loading speaks through `aria-busy` and its visible text, and `none`
   * renders nothing, so both emit no reference. Every emitted id resolves
   * because each surface always renders in its view.
   */
  protected readonly ariaDescribedBy = computed(() => {
    switch (this.view()) {
      case 'content':
        return this.bodyId;
      case 'error':
      case 'content+error':
        return this.errorId;
      case 'empty':
        return this.emptyId;
      default:
        return null;
    }
  });

  protected readonly hostClass = computed(() => {
    const v = this.variant() ?? this.config.defaultVariant ?? 'default';
    let cls = `cngx-popover-panel cngx-popover-panel--${v}`;
    if (this.showArrow()) {
      cls += ' cngx-popover-panel--arrow';
    }
    return cls;
  });

  private autoDismissTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Hint any CngxPopoverTrigger pointing at this popover to default
    // `aria-haspopup="dialog"`. Consumer override on the trigger wins, and a
    // co-composer's later claim (a menu trigger) wins while it lives.
    this.popover.claimHaspopup(this, 'dialog');
    // Dialog pattern: focus returns to the opener when the panel closes and
    // focus would otherwise be lost. `[restoreFocus]="false"` on the trigger
    // opts out, and a menu trigger inside claims `false` (its focus stack
    // restores).
    this.popover.claimRestoreFocus(this, true);

    effect(() => {
      const isVisible = this.popover.isVisible();
      const v = this.variant() ?? untracked(() => this.config.defaultVariant) ?? 'default';
      const timing = untracked(() => this.config.autoDismiss);

      if (this.autoDismissTimer) {
        clearTimeout(this.autoDismissTimer);
        this.autoDismissTimer = null;
      }
      if (isVisible && timing?.[v]) {
        this.autoDismissTimer = setTimeout(() => this.popover.hide(), timing[v]);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.popover.releaseHaspopup(this);
      this.popover.releaseRestoreFocus(this);
      if (this.autoDismissTimer) {
        clearTimeout(this.autoDismissTimer);
      }
    });
  }
}
