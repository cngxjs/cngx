import {
  afterEveryRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';

import { CNGX_FOCUSABLE_SELECTOR } from '@cngx/common/a11y';
import { isUnclaimedFocus } from '@cngx/core/utils';
import {
  CNGX_STEPPER_HOST,
  createStepperHostProxy,
  type CngxStepperHost,
} from '@cngx/common/stepper';

const REGIONS =
  '.cngx-stepper-footer__start, .cngx-stepper-footer__center, .cngx-stepper-footer__end';

/**
 * Navigation action-bar molecule for the stepper family. \
 * Lays out three regions - **start** (Back), **center** (progress hint), **end** (Continue / Finish). \
 * Wires the {@link CNGX_STEPPER_HOST} for any nav atoms a consumer drops inside.
 *
 * **Resolves its host like `CngxStepperCount`:** \
 * An explicit `[host]` input for placement outside the stepper tree, falling back to the ambient
 * host injected from an ancestor `<cngx-stepper>` / `<cngx-mat-stepper>`
 * (`skipSelf`, so the footer reads the real presenter rather than its own
 * re-provided proxy). \
 * It then re-provides `CNGX_STEPPER_HOST` as a live
 * {@link createStepperHostProxy} over the resolved host, so child
 * `[cngxStepperPrevious]` / `[cngxStepperNext]` atoms resolve it
 * ambiently whether the footer is nested or used standalone with
 * `[host]`. \
 * `providers` (not `viewProviders`) carries the proxy to the
 * consumer-projected button content. With no host at all, the proxy's
 * neutral set renders the nav buttons disabled.
 *
 * **Keeps focus in a region when its control is replaced:** \
 * When the focused control of a region leaves the DOM (Continue swapped
 * for Finish by an `@if`) and focus fell to `body` or `<html>`, the footer
 * focuses the first focusable control of the same region after that render. Focus
 * the user had already moved out of the footer stays where it is.
 *
 * ```html
 * <cngx-stepper #s="cngxStepper"> … </cngx-stepper>
 * <cngx-stepper-footer [host]="s.presenter">
 *   <button cngxStepperFooterStart cngxStepperPrevious>Back</button>
 *   <cngx-stepper-count cngxStepperFooterCenter />
 *   <button cngxStepperFooterEnd cngxStepperNext>Continue</button>
 * </cngx-stepper-footer>
 * ```
 *
 * @wcag AA
 * @github https://github.com/cngxjs/cngx/blob/main/projects/ui/stepper/footer/stepper-footer.component.ts
 * @since 0.3.0
 * @relatedTo CngxStepper, CngxStepperPrevious, CngxStepperNext, CngxStepperComplete, CngxStepperCount
 * <example-url>/#/ui/stepper/stepper-footer/back-continue</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/save-draft-extra-button</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/footer-with-progress-center</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/percent-complete-center</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/segmented-progress-center</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/complete-finish-button</example-url>
 * <example-url>/#/ui/stepper/stepper-footer/async-commit-status</example-url>
 * @axis level molecule
 */
@Component({
  selector: 'cngx-stepper-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  exportAs: 'cngxStepperFooter',
  host: {
    class: 'cngx-stepper-footer',
    '(focusin)': 'trackFocus($event)',
    '(focusout)': 'forgetFocus($event)',
  },
  providers: [
    {
      provide: CNGX_STEPPER_HOST,
      useFactory: (footer: CngxStepperFooter) =>
        createStepperHostProxy(() => footer.resolvedHost()),
      deps: [CngxStepperFooter],
    },
  ],
  template: `
    <div class="cngx-stepper-footer__start">
      <ng-content select="[cngxStepperFooterStart]" />
    </div>
    <div class="cngx-stepper-footer__center">
      <ng-content select="[cngxStepperFooterCenter]" />
    </div>
    <div class="cngx-stepper-footer__end">
      <ng-content select="[cngxStepperFooterEnd]" />
    </div>
  `,
  styleUrl: './stepper-footer.css',
})
export class CngxStepperFooter {
  /**
   * Explicit stepper-host reference for placement *outside* the stepper
   * tree (`[host]="s.presenter"`). When unset, the ambient
   * {@link CNGX_STEPPER_HOST} from an ancestor stepper is used.
   */
  readonly host = input<CngxStepperHost | null>(null);

  // `skipSelf` so this never resolves the proxy this component itself
  // provides - it reads the ancestor stepper's presenter.
  private readonly injectedHost = inject(CNGX_STEPPER_HOST, { optional: true, skipSelf: true });

  /** Resolved host: explicit input wins, else the ambient ancestor host. */
  readonly resolvedHost = computed<CngxStepperHost | null>(() => this.host() ?? this.injectedHost);

  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  // Firefox, WebKit and jsdom fire no focusout when a focused node is
  // removed, so the last focused control is tracked on focusin and checked
  // after each render instead.
  private lastFocus: { readonly control: HTMLElement; readonly region: HTMLElement } | null = null;

  constructor() {
    afterEveryRender(() => this.restoreFocus());
  }

  /** @internal */
  protected trackFocus(event: FocusEvent): void {
    this.lastFocus = null;
    const control = event.target;
    if (!(control instanceof HTMLElement)) {
      return;
    }
    const region = control.closest<HTMLElement>(REGIONS);
    if (region?.parentElement === this.hostEl) {
      this.lastFocus = { control, region };
    }
  }

  /** @internal */
  protected forgetFocus(event: FocusEvent): void {
    const last = this.lastFocus;
    if (event.target !== last?.control || !last) {
      return;
    }
    // Chromium also fires focusout when the focused control is removed; the
    // render hook restores that case in the same tick, before this check. A
    // control still rendered here means the user moved focus out.
    queueMicrotask(() => {
      if (this.lastFocus === last && last.control.isConnected) {
        this.lastFocus = null;
      }
    });
  }

  private restoreFocus(): void {
    const last = this.lastFocus;
    if (!last || last.control.isConnected) {
      return;
    }
    this.lastFocus = null;
    if (!isUnclaimedFocus(this.document.activeElement, this.document)) {
      return;
    }
    last.region.querySelector<HTMLElement>(CNGX_FOCUSABLE_SELECTOR)?.focus();
  }
}
