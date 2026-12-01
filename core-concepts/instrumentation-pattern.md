<!-- @aiGenerated Claude -->

# Instrumentation Pattern

<aside class="cc-tldr">

Attach a headless cngx presenter to an existing Angular Material component via a single attribute directive. No wrapper tags, no broken `ContentChildren`, no template rewrite.

</aside>

Wrapping Angular Material components inside custom `<my-mat-*>` shells breaks Material's `ContentChildren` queries and DI hierarchy. cngx avoids wrappers by splitting the headless presenter (`@cngx/common`) from the Material host (`@angular/material`) and linking them through a Level-4 attribute directive (`@cngx/ui/mat-*`).

## Presenter, host, and bridge

|Layer|Responsibility|Sheriff Level|Package|
|-|-|-|-|
|Presenter (Brain)|Headless directive owning signals, commit state, and ARIA derivations.|2|`@cngx/common/<feature>`|
|Host|Existing third-party component rendering DOM and styles (`MatStepper`, `MatTabGroup`).|-|`@angular/material`|
|Bridge|Attribute directive attaching the presenter via `hostDirectives` and syncing state.|4|`@cngx/ui/mat-*`|

## Contract vs. factory tokens

Bridges rely on two distinct DI token families:

- **Contract tokens (`CNGX_*_HOST`, `CNGX_FORM_FIELD_CONTROL`, `CNGX_STATEFUL`):** Provided on a presenter or organism via `useExisting` so children and bridges inject an interface rather than a concrete class (see [Brain & Skin Architecture](brain-&-skin-architecture.html#contract-tokens)). Bridges inject contract tokens; they do not override them.
- **Factory-override tokens (`CNGX_*_FACTORY`):** Provided at bootstrap or component scope to swap default controllers without subclassing (`CNGX_SELECTION_CONTROLLER_FACTORY`, `CNGX_SELECT_COMMIT_CONTROLLER_FACTORY`, `CNGX_MAT_STEP_HANDLE_FACTORY`, `CNGX_MAT_TAB_HANDLE_FACTORY`).

## Reference implementation: `[cngxMatStepper]`

### 1. Headless presenter (`@cngx/common/stepper`)

`CngxStepperPresenter` owns `activeStepIndex` (`model`), `linear`, `orientation`, step registration, and the `commitAction` lifecycle with zero `@angular/material` imports:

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

Providing `CNGX_STATEFUL` lets descendant `[cngxToastOn]`, `[cngxBannerOn]`, and `[cngxAlertOn]` bridges bind automatically.

### 2. Material bridge (`@cngx/ui/mat-stepper`)

`CngxMatStepperBridge` (`[cngxMatStepper]`) instruments `<mat-stepper>` in place; its sibling `<cngx-mat-stepper>` wrapper component shares the exact same presenter via `hostDirectives`:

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

`createMaterialBidirectionalSync` (`@cngx/common/data`, shared with `[cngxMatTabs]`) wires three paths:

1. **Presenter -> Material:** `effect()` tracking `presenterIndex`, writing `selectedIndex` inside `untracked()` behind a read-equality guard.
2. **Material -> presenter:** `selectionChange` subscription (`takeUntilDestroyed`) calling `presenter.select(idx)`, guarded against `presenterIndex()` to drop re-entrant emissions.
3. **Eager-advance reconciliation:** Material's MDC click handler mutates `selectedIndex` synchronously before `selectionChange` emits. When a pessimistic `commitAction` holds the step (or refuses by returning `false` / failing), the bridge reads `presenter.lastOutcome()` and snaps `MatStepper.selectedIndex` back to the authoritative presenter index.

### 3. Consumer usage

Add `[cngxMatStepper]` directly to existing `<mat-stepper>` markup:

```html
<!-- Native Material markup remains. cngx adds Signal power and async gating. -->
<mat-stepper cngxMatStepper [commitAction]="saveStep">
  <mat-step label="Customer Data">...</mat-step>
  <mat-step label="Payment">...</mat-step>
</mat-stepper>
```

Transition bridges wire against the commit state to surface failures (`saveStep` returning `false` is a deliberate refusal and stays at `idle`; emit a warning toast from `saveStep` itself if needed):

```html
<mat-stepper cngxMatStepper [commitAction]="saveStep">...</mat-stepper>
<div [cngxToastOn]="saveState" toastSuccess="Saved."></div>
<div [cngxBannerOn]="saveState" bannerError="Save failed."></div>
```

## Shipped Material bridges

|Aspect|Wrapper component|Attribute bridge (`[cngxMat*]`)|
|-|-|-|
|Template diff|Rename tags, re-project children|Add one attribute|
|`ContentChildren` queries|Breaks across wrapper boundary|Preserved (same DOM host)|
|State & ARIA brain|Often forked|Shared Level-2 presenter|
|Material upgrade risk|Coupled to internal DOM|Uses public Material class API|

Four bridges ship in `@cngx/ui`:

- `@cngx/ui/mat-accordion`: `[cngxMatAccordion]`
- `@cngx/ui/mat-stepper`: `[cngxMatStepper]` and `<cngx-mat-stepper>`
- `@cngx/ui/mat-tabs`: `[cngxMatTabs]` and `<cngx-mat-tabs>`
- `@cngx/ui/mat-paginator`: `[cngxMatPaginator]` (`CngxMatPaginator`) and `<cngx-mat-paginator>` (`CngxMatPaginatorWrapper`)

## Authoring rules for bridges

1. **Self-inject the host, token-inject the presenter.** Use `inject(MatTarget, { self: true })` for the Material host and `inject(CNGX_*_HOST)` for the presenter.
2. **Zero Material imports in `@cngx/common`.** All Material property mapping stays in Level-4 `@cngx/ui/mat-*`.
3. **Wrap Material writes in `untracked()`.** Angular Material v21+ reads signals internally; writing Material properties inside an `effect()` without `untracked()` creates an infinite loop.
4. **Guard both sync directions for equality.** Suppress redundant presenter -> Material writes and Material -> presenter forwards so emissions settle in one turn.
5. **Forward identical APIs.** Re-expose presenter `inputs` and `outputs` via `hostDirectives` so `<cngx-stepper>`, `<cngx-mat-stepper>`, and `[cngxMatStepper]` share one binding contract.
6. **Keep pessimistic gating in the presenter.** Never block Material writes with a bridge-local pending flag (which breaks optimistic mode); let the presenter hold `activeStepIndex` and reconcile eager Material mutations back to it.
