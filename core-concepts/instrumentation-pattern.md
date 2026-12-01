<!-- @aiGenerated Claude -->

# Instrumentation Pattern

<aside class="cc-tldr">

Take a Material organism, attach a cngx presenter via host directive, and the brain becomes signal-native without rewriting the visual chrome.

</aside>

This document defines the **Instrumentation Pattern**, the primary strategy used by cngx to enhance, synchronize, and "infect" third-party components (specifically Angular Material) with Signal-native logic.

The goal is to do this without breaking their internal templates or incurring heavy migration costs.

cngx does not attempt to replace Angular Material; it **instruments** it.

Most libraries fail by trying to wrap Material components in "Thin Shells."

This breaks Material's internal `ContentChildren` queries, interferes with DI hierarchies, and creates a "Transclusion Deadlock" where the library and the consumer fight over the same DOM space.

cngx solves this by separating the **Logic (Presenter)** from the **Rendering (Host)** and connecting them via an **Attribute Directive (the Bridge)**.

---

## The Core Concept: Presenter vs. Host

The pattern relies on three distinct layers:

|Piece|Role|Sheriff Level|Location|
|-|-|-|-|
|**Presenter (Brain)**|A headless directive owning all signals, state machines, and a11y derivations.|2|`@cngx/common/<feature>`|
|**Host (Hardware)**|The third-party component providing the DOM and styles (`MatStepper`, `MatTabGroup`).|-|`@angular/material`|
|**Bridge (Instrument)**|An attribute directive that attaches the presenter to the host and bidirectionally syncs them.|4|`@cngx/ui/mat-*`|

---

## Two Token Families, One Pattern

The Bridge wires presenter and host together through two distinct kinds of DI tokens. Conflating them is a common source of confusion.

- **Contract tokens** describe a shape a component *provides* for its children to consume.

    They are non-optional handshakes inside a single composition tree. Examples: `CNGX_STEPPER_HOST` (the presenter exposes itself), `CNGX_TAB_GROUP_HOST`, `CNGX_FORM_FIELD_CONTROL`, `CNGX_STATEFUL`. The Bridge does not override these - it injects them.

- **Instrumentation tokens** are factories the consumer *overrides* application-wide to swap a default strategy.

    They are how the Bridge (and every other organism) stays open for extension without inheritance. Examples: `CNGX_SELECTION_CONTROLLER_FACTORY`, `CNGX_TREE_CONTROLLER_FACTORY`, `CNGX_SELECT_COMMIT_CONTROLLER_FACTORY`, `CNGX_COMMIT_ERROR_ANNOUNCER_FACTORY`, `CNGX_HIERARCHICAL_NAV_STRATEGY`, `CNGX_MAT_STEP_HANDLE_FACTORY`. Override at `bootstrapApplication` via `{ provide: <TOKEN>, useValue: <impl> }`.

The Bridge itself reads contract tokens (`CNGX_STEPPER_HOST`) and depends on instrumentation tokens (`CNGX_MAT_STEP_HANDLE_FACTORY`).

The presenter `provides` the contract token via `useExisting`.

---

## Reference Implementation: `[cngxMatStepper]`

The Material Stepper is a "closed society" (hard inheritance, strict child queries). Wrapping it in a cngx-component would be brittle.

Instead, we use a Bridge directive that sits on the same element as `<mat-stepper>`.

### 1. The Headless Presenter (`@cngx/common/stepper`)

`CngxStepperPresenter` owns `activeStepIndex` (model), `linear`, `orientation`, the step registry, and the `commitAction` async-commit lifecycle. It has zero dependency on `@angular/material`.

It provides itself under two contract tokens so children compose without explicit wiring:

```typescript
@Directive({
  selector: '[cngxStepper]',
  exportAs: 'cngxStepper',
  standalone: true,
  providers: [
    { provide: CNGX_STEPPER_HOST, useExisting: CngxStepperPresenter },
    { provide: CNGX_STATEFUL,     useExisting: CngxStepperPresenter },
  ],
})
export class CngxStepperPresenter implements CngxStepperHost { ... }
```

`CNGX_STATEFUL` is what lets `[cngxToastOn]`, `[cngxBannerOn]`, and `[cngxAlertOn]` compose as children without an explicit `[state]` binding.

### 2. The Bridge (`@cngx/ui/mat-stepper`)

`CngxMatStepperBridge` (selector `[cngxMatStepper]`) attaches to existing Material markup.

The class name is **Bridge**, not "Stepper". `CngxMatStepper` is the sibling-additive *wrapper component* (`<cngx-mat-stepper>`) that authors fresh Material markup. Both share the same presenter via `hostDirectives`.

```typescript
@Directive({
  selector: '[cngxMatStepper]',
  exportAs: 'cngxMatStepperDirective',
  standalone: true,
  hostDirectives: [
    {
      directive: CngxStepperPresenter,
      inputs:  ['activeStepIndex', 'linear', 'orientation', 'commitAction', 'commitMode'],
      outputs: ['activeStepIndexChange'],
    },
  ],
})
export class CngxMatStepperBridge {
  private readonly matStepper = inject(MatStepper, { self: true });
  // Inject the contract token, NOT the concrete class. Lets the
  // wrapper component swap presenter implementations later.
  private readonly presenter  = inject(CNGX_STEPPER_HOST);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector   = inject(Injector);

  private readonly matSteps     = contentChildren(MatStep, { descendants: true });
  private readonly setupsByStep = new Map<MatStep, CngxMatStepHandleSetup>();
  // Consumer-overridable handle factory.
  private readonly createHandle = inject(CNGX_MAT_STEP_HANDLE_FACTORY);

  constructor() {
    // Track only `matSteps()`; all writes run under untracked().
    effect(() => {
      const steps = this.matSteps();
      untracked(() => this.syncHandles(steps));
    });

    // Bidirectional presenter <-> MatStepper.selectedIndex sync via
    // the shared Level-2 helper in @cngx/common/data.
    createMatStepperBidirectionalSync({
      matStepper: this.matStepper,
      presenter:  this.presenter,
      injector:   this.injector,
      destroyRef: this.destroyRef,
    });
  }
}
```

The bidirectional sync lives in `@cngx/common/data` (`createMaterialBidirectionalSync`) and is reused by `[cngxMatTabs]`. It installs:

1. A presenter -> Material `effect()` that tracks `presenterIndex` and writes `selectedIndex` under `untracked()`, with a read-equality guard that suppresses redundant writes.
2. A Material -> presenter `selectionChange$` subscription (via `takeUntilDestroyed`) that forwards into `presenter.select(idx)`, equality-guarded against `presenterIndex()` so a re-entrant emission drops.
3. A Material-eager-advance reconciliation: Material's MDC click handler advances `selectedIndex` *synchronously* before the subscription fires.

    When the presenter holds its index (a pessimistic commit that was refused or failed, or any future contract that refuses a select), the post-callback divergence is detected and Material is force-written back to the presenter's authoritative index. The bridge keys this on the presenter's `lastOutcome()`, not on the `error` status: a `commitAction` answering `false` is a refusal and leaves the commit state at `idle`.

### 3. The Consumer Story: "The Trojan Horse"

The developer does not rewrite their template. They upgrade existing Material markup by adding **exactly one attribute**:

```html
<!-- Native Material markup remains. cngx adds Signal power and async gating. -->
<mat-stepper cngxMatStepper [commitAction]="saveStep">
  <mat-step label="Customer Data">...</mat-step>
  <mat-step label="Payment">...</mat-step>
</mat-stepper>
```

Because the presenter provides `CNGX_STATEFUL`, transition bridges compose as siblings of `<mat-stepper>` without an explicit `[state]` binding. They report a failed commit; a refused one (`saveStep` answered `false`) is not an `AsyncStatus` and stays out of them, so an app that wants a toast for it shows a warning toast from `saveStep` before it answers `false`:

```html
<mat-stepper cngxMatStepper [commitAction]="saveStep">...</mat-stepper>
<div [cngxToastOn]="saveState" toastSuccess="Saved."></div>
<div [cngxBannerOn]="saveState" bannerError="Save failed."></div>
```

---

## Why Instrumentation Wins over Wrapping

|Feature|Wrapping (`<cngx-mat-tabs>`)|Instrumentation (`[cngxMatTabs]`)|
|-|-|-|
|**Migration Tax**|High (rename tags, move content)|**Zero (add one attribute)**|
|**Shadow DOM**|Risk of breaking `ContentChildren`|**None (Bridge sits on the same node)**|
|**Logic Source**|Divergent / forked|**Unified (same presenter as the headless twin)**|
|**Maintenance**|Brittle (breaks on Material HTML changes)|**Robust (relies on Material public API)**|

Four Material organisms ship instrumented bridges under `@cngx/ui`:

- Accordion: `[cngxMatAccordion]` (`@cngx/ui/mat-accordion`)
- Stepper: `<cngx-mat-stepper>` for fresh markup, `[cngxMatStepper]` for in-place adoption (`@cngx/ui/mat-stepper`)
- Tabs: `<cngx-mat-tabs>` for fresh markup, `[cngxMatTabs]` for in-place adoption (`@cngx/ui/mat-tabs`)
- Paginator: `CngxMatPaginatorWrapper` (`<cngx-mat-paginator>`) for fresh markup, `CngxMatPaginator` (`[cngxMatPaginator]`) for in-place adoption (`@cngx/ui/mat-paginator`)

They share the brain, so a migration from one shape to the other is mechanical.

---

## The Decompose Contract

The Instrumentation Pattern is the ultimate expression of the **Atomic Decompose** strategy. Because the logic is entirely encapsulated in the Level-2 presenter, the "Skin" (Material) is irrelevant to the brain.

- **For cngx-native components:** `ng decompose` ejects the HTML/CSS so the consumer owns the skin.
- **For Material components:** The consumer **already owns the skin** (the Material tags in their HTML). They simply use the cngx Bridge directive as a "software update" for their existing UI hardware.

---

## Operational Rules

1.  **Strict self-injection:** Bridge directives inject the Material host with `inject(Target, { self: true })`. The presenter is reached via its contract token (`inject(CNGX_STEPPER_HOST)`), not the concrete class - this keeps the Bridge swappable.
2.  **No Material in the presenter:** Level-2 presenters must never import from `@angular/material`. All Signal -> Material property mapping happens inside the Level-4 Bridge.
3.  **The `untracked()` rule:** Every write to a Material component property inside an `effect()` must be wrapped in `untracked()`.

    Material components read signals internally (especially in v21+); a bare write creates an infinite presenter <-> Material loop. The same rule applies to transition bridges that call services (`untracked(() => toaster.open(...))`).
4.  **Read-equality guards:** Bidirectional sync wraps both the presenter -> Material write and the Material -> presenter forward in an equality guard against the *other* side. Without them, every emission re-enters and the loop never settles.
5.  **Hardware-agnostic API:** The Bridge re-exposes presenter inputs/outputs via `hostDirectives` `inputs` / `outputs` forwarding.

    The list is identical between `<cngx-stepper>`, `<cngx-mat-stepper>`, and `[cngxMatStepper]` - one API across native, native-Material, and Material-adoption shapes.
6.  **Pessimistic gating belongs to the presenter:** The Bridge does not gate Material writes by commit status.

    The presenter holds `activeStepIndex` at the origin during a pessimistic-pending commit, so the equality guard alone suppresses Material's eager advance. The reconciliation step (rule 4) snaps Material back to the held index.

<aside class="cc-note">

**Note.** An explicit "pending gate" was tried and dropped - it broke optimistic-mode UX.

</aside>

---

## Factory vs. Contract Tokens Across cngx

The same split between **instrumentation (factory-override) tokens** and **contract (handshake) tokens** runs across all decompose-ready organisms:

- **Factory-override tokens (`CNGX_*_FACTORY`):** Overridable via `providers` or `viewProviders` to swap policies without subclassing (for example `CNGX_MAT_STEP_HANDLE_FACTORY`, `CNGX_MAT_TAB_HANDLE_FACTORY`, `CNGX_TAB_OVERFLOW_DOM_ADAPTER_FACTORY`, `CNGX_SELECTION_CONTROLLER_FACTORY`, and the 18 override tokens in `@cngx/forms/select`).
- **Contract tokens (`CNGX_*_HOST` / `CNGX_FORM_FIELD_CONTROL` / `CNGX_STATEFUL`):** Provided by a presenter or shell via `useExisting` so children and bridges talk to an interface rather than a concrete parent class. See [Atomic Decompose](atomic-decompose.html#the-contract-token).

---

## Summary

Instrumentation adds a Signal-native control layer to existing Material markup via one attribute directive.

The presenter stays headless and reusable, the Material host keeps its template, the consumer changes one attribute on the tag they already had, and the entire surface stays open for extension through factory-override tokens.
