<!-- @aiGenerated Claude -->

# Async State Machine

<aside class="cc-tldr">

UX state, not data state. Six statuses, one signal bundle. Components consume `CngxAsyncState`; producers and bridges keep the graph closed.

</aside>

`CngxAsyncState<T>` is the standard interface for any value that arrives over time - HTTP responses, WebSocket pushes, user commits, server-driven autocompletes.

It is **a bundle of signals**, not a single signal of an object. Every field on the interface is a `Signal<…>`, so consumers read what they care about and the reactive graph tracks only that field.

The interface lives in `@cngx/core/utils` (file: `projects/core/utils/async-state.ts`) and underpins the entire feedback layer: toasts, banners, alerts, skeletons, empty states, loading indicators, refresh bars, commit errors.

**UX state, not data state.** `CngxAsyncState<T>` answers "what should the user see right now?" - not "what is the data?".

It drives skeleton, loading bar, toast, empty state, ARIA, focus. It does **not** replace SignalStore, NgRx, or any data store; it composes with them.

A store still owns the canonical entity cache; `CngxAsyncState<T>` is the lifecycle view that a single UI surface reads. For TanStack Query and NgRx SignalStore adapters plus app-shell observability, see [Store Bridges & Async Observability](async-state-machine/store-bridges-&-async-observability.html).

---

## The status enum

```typescript
type AsyncStatus =
  | 'idle' // never loaded, no data, no error
  | 'loading' // first load in flight, no data yet
  | 'pending' // commit/mutation in flight (write path)
  | 'refreshing' // re-fetch in flight, prior data still valid
  | 'success' // data is current
  | 'error'; // last operation failed
```

Six values, three concerns:

- **Read path** - `idle`, `loading`, `success`, `error`.
- **Re-fetch path** - `refreshing` (with prior `success` data still in `state.data()`).
- **Write path** - `pending`, `success`, `error` (intentional commit, optimistic or pessimistic).

The shape (every field is a `Signal<…>`):

```typescript
interface CngxAsyncState<T> {
  readonly status: Signal<AsyncStatus>;
  readonly data: Signal<T | undefined>;
  readonly error: Signal<unknown>;
  readonly progress: Signal<number | undefined>;

  // Derived booleans - every consumer can read these directly.
  readonly isLoading: Signal<boolean>; // loading | pending | refreshing
  readonly isPending: Signal<boolean>; // pending only
  readonly isRefreshing: Signal<boolean>; // refreshing only
  readonly isBusy: Signal<boolean>; // aria-busy alias for isLoading
  readonly isFirstLoad: Signal<boolean>; // no successful load has completed
  readonly isEmpty: Signal<boolean>; // data is empty / undefined
  readonly hasData: Signal<boolean>; // data is present and non-empty
  readonly isSettled: Signal<boolean>; // success | error

  readonly lastUpdated: Signal<Date | undefined>;
}
```

`data()` holds the last successful result. A query producer keeps it through `refreshing` and a later `error` - this is what enables stale-data + inline-error UX patterns.

`data()` is also `undefined` outside `idle` and `loading`: a mutation is `pending` with no data before its first success, an Observable that completes without a value settles `success` with `undefined` data, `reset()` clears it, and the resource bridges drop it on a params change.

The `isFirstLoad` flag separates "never loaded" from "have data, just retrying".

<aside class="cc-note">

**Note.** Consumers never wrap `CngxAsyncState` in another `Signal`. The interface **is** the signal bundle - `inject(CNGX_STATEFUL).state.status()` works directly.

</aside>

---

## Producers

A producer is anything that returns a `CngxAsyncState<T>`.

The interface and the low-level `buildAsyncStateView` kernel live in `@cngx/core/utils`. The application-level producers live in `@cngx/common/data` (re-exported from the root entry; they physically sit under `projects/common/data/async-state/`).

|Producer|Lives in|Use when|
|-|-|-|
|`buildAsyncStateView<T>(sources)`|`@cngx/core/utils`|You already have separate `status`/`data`/`error` signals and want to assemble them into the standard interface. Used by `CngxActionStatusBrain` (behind `CngxActionButton`), the select family, and other bespoke organisms.|
|`createAggregateAsyncState<T>(sources)`|`@cngx/core/utils`|You have N independent `CngxAsyncState`s and want one derived state: loading while any loads, errored on the first failure, empty only when all are empty, success only when all succeed. Pure `computed()` over the `data()` of each source; the result is itself a `CngxAsyncState`. Wire the keyed list through `CngxAsyncBoundary` (see [Aggregating multiple states](#aggregating-multiple-states)).|
|`createManualState<T>()`|`@cngx/common/data`|You drive status transitions imperatively (typical inside a commit controller or a Web Worker pipeline). No injection context required. Returns `ManualAsyncState<T>` with `set` / `setSuccess` / `setError` / `setIdle` / `setProgress` / `reset`.|
|`createAsyncState<T>()`|`@cngx/common/data`|Explicit user-triggered mutation (POST/PUT/DELETE). Returns `MutableAsyncState<T>` with an `execute(fn)` method that runs the action, cancels a superseded run (an Observable is unsubscribed, a Promise result is dropped), and transitions through `pending` -> `success`/`error`. Requires an injection context.|
|`injectAsyncState<T>(fn, options?)`|`@cngx/common/data`|Auto-loading reactive query. Re-runs `fn` when any signal it reads changes, debounced (default 50 ms). First call -> `loading`, subsequent calls -> `refreshing`. Returns `ReactiveAsyncState<T>` with a `refresh()` method. Requires an injection context.|
|`fromResource<T>(resource)`|`@cngx/common/data`|Projects an Angular `Resource<T>` onto the cngx shape. Maps `idle`/`loading`/`reloading`/`resolved`/`local`/`error` -> cngx statuses; tracks `isFirstLoad` with a `linkedSignal` latch per request identity. Requires an injection context: a read-only `effect()` keeps the latch observed.|
|`fromHttpResource<T>(resource)`|`@cngx/common/data`|Same as `fromResource` plus the HTTP progress signal mapped to `progress` (0-100, clamped, rounded). Declared structurally against `HttpResourceLike<T>` so the entry point does not import `@angular/common/http`.|
|`tapAsyncState`, `tapAsyncProgress`, `tapHttpAsyncState`|`@cngx/common/data`|RxJS operators that update a `ManualAsyncState` alongside an existing pipeline. `tapAsyncState` sets `loading` on subscribe, or `refreshing` when the sink's `isFirstLoad()` is `false` (override via `{ status }`), `setSuccess` on next, `setError` on error (re-throws, does not swallow). `tapHttpAsyncState` adds progress and filters down to the response body.|

Pick by intent:

- `injectAsyncState` for reactive HTTP fetches.
- `createAsyncState` for explicit mutations.
- `createManualState` for choreographed pipelines.
- `fromHttpResource` for anything already using Angular `httpResource`.

### Empty completion

An Observable that completes without a value is a success with `undefined` data in every producer that runs one: `createAsyncState`, `injectAsyncState`, `tapAsyncState`, `cngxAsyncClick` and `createRetry`. `createOptimistic` confirms the applied value instead. For an action that returns nothing, type the state `createAsyncState<void>()` and do not read `data()`.

`tapHttpAsyncState` is the one exception: an event stream that completes without a response event leaves the sink at `idle`.

### Resource request identity

`fromResource` and `fromHttpResource` count "first load" per request: a failed reload of the same request keeps the last good value, a params change or `idle` starts over.

|Resource step|`isFirstLoad()`|`data()`|View|
|-|-|-|-|
|`reloading`, then `error`|false|last good value|`content+error`|
|`loading` (new params), then `error`|true|none|`skeleton`, then `error`|
|first load failed, then `reload()`|true|none|`skeleton`, then `error`|
|`idle` (params gone)|true|none|`none`|
|`resolved` / `local`|false|current value|`content` or `empty`|

There is no option to keep the previous request's data across a params change. A step nobody observed clears the last good value, which degrades to the error view and never to stale data.

---

## Consumers

A consumer accepts `[state]` as an input.

The `[state]` input **takes precedence** over equivalent boolean inputs (`[loading]`, `[hasError]`, `[empty]`). Wire state once and the consumer derives all the booleans internally.

### Surfaces that accept `[state]`

- **Loading scaffolds** - `cngx-skeleton`, `cngx-loading-overlay`, `cngx-loading-indicator`, `cngx-progress`, `cngx-empty-state`.
- **Async content containers** - `cngx-async-container`, `*cngxAsync`, `cngx-card-grid`.
- **Inline feedback** - `cngx-alert`.
- **Overlays** - `cngx-popover-panel`, `dialog[cngxDialog]`.
- **Tables** - `cngx-treetable`.
- **Form controls** - `cngx-select`, `cngx-multi-select`, `cngx-combobox`, `cngx-typeahead`, `cngx-tree-select`, `cngx-reorderable-multi-select`, `cngx-action-select`, `cngx-action-multi-select`, plus the shared `cngx-select-shell`.
- **Recycler** - `injectRecycler({ state })`.

### Per-consumer derivation

Each consumer derives its own concern from the bound `state`:

- `cngx-skeleton` shows placeholders when `state.isFirstLoad()` is `true`. The skeleton owns the first-load phase and steps aside on refresh - prior data stays visible while the underlying query re-runs.
- `cngx-empty-state` hides itself when `state.isLoading() || !state.isEmpty()` and shows the empty message otherwise. The skeleton owns the loading phase; empty-state defers to it.
- `*cngxAsync` and `cngx-async-container` switch view based on `resolveAsyncView(...)` (see below). An aggregate is just another `CngxAsyncState`, so `cngx-async-container` renders one unchanged - driven by `CngxAsyncBoundary` over its `state` (see [Aggregating multiple states](#aggregating-multiple-states)).
- The select family routes its panel through `createSelectCore<T,TCommit>` and `resolveAsyncView` for the panel content.
- A `[cngxToastOn]` / `[cngxAlertOn]` / `[cngxBannerOn]` bridge fires a transition handler on `success` / `error` / `idle`.

---

## resolveAsyncView()

`resolveAsyncView` is the function for deciding which UI surface to show.

It is a pure function exported from `@cngx/common/data` (source: `projects/common/data/async-state/resolve-view.ts`) and a sibling to `AsyncView`, the discriminated union it returns.

```typescript
type AsyncView = 'none' | 'skeleton' | 'content' | 'empty' | 'error' | 'content+error';

function resolveAsyncView(status: AsyncStatus, firstLoad: boolean, empty: boolean): AsyncView;
```

### The lookup table

|status|firstLoad|empty|view|
|-|-|-|-|
|`idle`|true|\*|`none`|
|`loading` / `refreshing` / `pending`|true|\*|`skeleton`|
|`error`|true|\*|`error`|
|`success`|\*|true|`empty`|
|`error`|false|\*|`content+error`|
|(all other)|\*|\*|`content`|

No separate `'idle'` view exists. Idle on first load maps to `'none'`, which the consumer renders as a blank slate or a "press the button to load" prompt.

After the first successful load, `isFirstLoad` flips to `false` and the lookup falls through to `content` / `empty` / `content+error`.

Two error variants exist:

- `'content+error'` is the stale-data-plus-inline-error case (`status === 'error'`, prior data still in `data()`).
- `'error'` is the no-data-failed case (first load, no prior data).

Consumers call `resolveAsyncView` from a `computed` and switch on the result.

`*cngxAsync` collapses `content+error` to `content` because a structural directive cannot render two views at once; pair it with `[cngxAlertOn]` or `[cngxBannerOn]` for the inline-error half.

The select family wires the full six-variant switch through `createSelectCore<T,TCommit>` (source: `projects/forms/select/shared/select-core.ts`) into the shared `panel-shell.component.ts`.

---

## Aggregating multiple states

A screen often depends on several independent async sources at once (user + permissions + feature flags, or three parallel resources behind one panel). `createAggregateAsyncState` derives **one** `CngxAsyncState` from N of them, so the whole screen renders through a single consumer instead of hand-rolled nested `@if` blocks.

`createAggregateAsyncState<T>(sources: Signal<readonly CngxAsyncState<unknown>[]>)` is a pure factory in `@cngx/core/utils` (source: `projects/core/utils/aggregate-async-state.ts`). It reuses `buildAsyncStateView`, so every derived flag (`isLoading`, `isSettled`, `hasData`, ...) stays single-source-consistent with every other producer - a consumer cannot tell an aggregate from a leaf state.

### The status rule

Combined `status` follows a fixed priority (first match wins):

|Priority|Condition|Combined status|
|-|-|-|
|1|any source `error`|`error`|
|2|any source `loading` / `pending`|`loading`|
|3|any source `refreshing`|`refreshing`|
|4|every source `success`|`success`|
|5|otherwise (empty list, or any remaining `idle`)|`idle`|

`data` is the per-source `data()` in input order (each element `T | undefined`, since a source carries no data until it reaches `success`). Emptiness cannot be read off the data shape - an N-element array is never length 0 - so the aggregate defines empty as **at least one source and every source itself empty**, and supplies that signal explicitly.

### Wiring it: CngxAsyncBoundary

`CngxAsyncBoundary` (`[cngxAsyncBoundary]`, `@cngx/common/data`) is the headless directive that takes the keyed source list, builds the aggregate, and provides `CNGX_STATEFUL`. It exposes `state` (the aggregate) and `failures` (the errored sources, keyed for attribution).

```html
<div [cngxAsyncBoundary]="sources()" #b="cngxAsyncBoundary" cngxToastOn [toastError]="'Bootstrap failed'">
  <cngx-async-container [state]="b.state">
    <ng-template cngxAsyncContent let-data> ...render the ordered data... </ng-template>
  </cngx-async-container>

  @for (f of b.failures(); track f.key) {
    <cngx-alert severity="error" [title]="f.label ?? f.key">{{ f.error }}</cngx-alert>
  }
</div>
```

Two channels, no conflict:

- The aggregate's own `error` stays the **first** error in input order - the single "something failed" that a nested `cngxToastOn` / `cngxAlertOn` / `cngxBannerOn` bridge picks up via `CNGX_STATEFUL`, with zero `[state]` wiring.
- `failures()` is the persistent per-source breakdown - keyed, so a consumer's `@for` attributes each failure through any feedback component.

Because the aggregate **is** a `CngxAsyncState`, `cngx-async-container` renders it through the same four-slot switch as any leaf state, and every existing consumer and bridge composes unchanged.

---

## Loading timing

`resolveAsyncView` decides *which* surface to show. **Loading timing** decides *when* to show it, so a fast operation never flashes a skeleton and a shown indicator never disappears the instant it appeared.

Every loading surface routes its show/hide through `createVisibilityGate` from `@cngx/core/utils` (source: `projects/core/utils/visibility-gate.ts`):

```typescript
function createVisibilityGate(
  isActive: Signal<boolean>,
  delay: Signal<number>,    // showDelay - suppress the flash on fast ops
  minDwell: Signal<number>, // keep visible at least this long once shown
): Signal<boolean>;
```

Two rules, one derived signal:

- **`showDelay`** - the source must stay busy this long before the surface appears. An operation that finishes inside the delay never shows anything.
- **`minDwell`** - once shown, the surface stays for at least this long, so it never flickers out on a load that resolves a frame later.

### The CNGX_LOADING_CONFIG cascade

The two timings, plus the spinner-vs-skeleton cutoff, come from one config token defaulted in `@cngx/core/utils` (source: `projects/core/utils/loading-config.ts`):

```typescript
interface CngxLoadingConfig {
  showDelay: number; // default 120
  minDwell: number; // default 400
  spinnerVsSkeletonCutoff: number; // default 800
}
```

Standard cascade shape:

- `provideLoadingConfig(withShowDelay(200), withMinDwell(600))` - app-wide, in `bootstrapApplication` providers.
- `provideLoadingConfigAt(withShowDelay(0))` - component scope, in `viewProviders`. It merges onto the ancestor scope: under an app-wide `provideLoadingConfig(withMinDwell(600))` it yields `{ showDelay: 0, minDwell: 600 }`, and nested scopes cascade the same way. Restate a feature to override an inherited field.
- `injectLoadingConfig()` - read the resolved config in an injection context.
- Features: `withShowDelay(ms)`, `withMinDwell(ms)`, `withSpinnerVsSkeletonCutoff(ms)`.

Resolution priority for any one surface:

1. Per-instance input (`[delay]` / `[minDwell]` on `cngx-loading-indicator` / `cngx-loading-overlay`; `[showDelay]` / `[minDwell]` on `cngxAsyncClick`; `skeletonDelay` / `skeletonMinDwell` on the recycler).
2. `provideLoadingConfigAt(...)` in a component's `viewProviders`, per field: the nearest scope that names a feature wins, the fields it leaves out come from the ancestor scopes.
3. `provideLoadingConfig(...)` at the app root.
4. `CNGX_LOADING_DEFAULTS` (120 / 400 / 800).

Surfaces that gate through it: `cngx-skeleton`, `cngx-loading-indicator`, `cngx-loading-overlay`, the `cngx-async-container` skeleton view and refresh bar, the recycler skeleton (`injectRecycler`), and the busy visual of `cngxAsyncClick` (`cngx-async--pending` and the button-family spinner). See **Gated surfaces** below for exactly what the gate holds and what stays immediate.

### Gated surfaces

The gate keys two things off a run: a **pending** phase (the operation is in flight) and a **busy visual** (the pending phase has lasted past `showDelay` and is now painted). They are separate on purpose, and different surfaces read different ones.

What the gate holds:

- The **recycler skeleton** (`injectRecycler`) uses the gate defaults 120 / 400 ms. Its old `skeletonDelay` / `skeletonMinDwell` select-virtualization inputs are gone; set its timing with `provideLoadingConfigAt(withShowDelay(...), withMinDwell(...))` in the recycler's `viewProviders` instead.
- The busy visual - `.cngx-async--pending`, the button-family spinner, the action-button pending cell, the popover confirm `cngxPending` template - appears only after `showDelay` and is held for `minDwell` past the run. A run that settles before the delay shows no busy visual at all.
- `data-busy` (`'true' | null`) tracks that painted busy visual: set after the delay, cleared when the dwell releases. Skins paint the shown-busy state off it.
- `aria-busy`, `aria-disabled` and the click guard are set at the click and held until the busy visual releases, so for the whole dwell the host reads busy and refuses a second run. On a host that paints busy, a click inside the dwell is swallowed - a finish or submit action cannot double-submit under its own spinner. The refusal is `aria-disabled` plus the guard only, never the native `disabled` attribute, so the host keeps focus.

What stays immediate (never behind a timer):

- `data-pending` (`'true' | null`) is set at the click from `pending()` and cleared at settle. Skins paint the pre-delay window off it.
- The status transition (`pending` -> `success` / `error`) and the SR announcement fire at settle. Assistive tech hears the result at once; the tint stays painted for the sighted user.
- The settle **feedback window**: the success / error tint is shown for `feedbackDuration` counted from when the busy visual *releases*, not from settle, so the tint is always painted for its full duration even when `feedbackDuration` is shorter than the remaining dwell.

Changing `[showDelay]` or `[minDwell]` mid-run: only `isActive` is tracked, so the gate reads the timings once per activation (untracked). A change applies to the next activation and never restarts or cuts short a running delay or dwell.

Testing it: advance the fake clock by `showDelay + minDwell + 1` to pass both timers (see [Loading timings](testing.html#loading-timings)). Do not `vi.waitFor` the real 120 ms gate; bind `[showDelay]="0"` or use fake timers.

The internal `CngxButtonCore.busyVisible` member (`@internal`, `projects/common/button/button-core.ts`) is the signal every button host reads for its gated `data-busy` / spinner; it is not part of the public API.

### Measured latency: createLatencyProbe

`showDelay` and `minDwell` shape a single load. **Latency awareness** looks one step further: it measures how long the *previous* busy window lasted, so an app-shell indicator can pick a spinner (last load was fast) or a skeleton (last load was slow) before the next load even renders.

`createLatencyProbe` (source: `projects/core/utils/latency-probe.ts`) measures the busy-envelope of a boolean-busy source:

```typescript
const probe = createLatencyProbe(() => registry.isAnythingLoading());
// probe.lastDuration(): ms of the last completed busy window, or undefined
// probe.isBusy():       mirrors the source

const showSkeleton = computed(() => {
  const last = probe.lastDuration();
  return last !== undefined && last > injectLoadingConfig().spinnerVsSkeletonCutoff;
});
```

The duration is a wall-clock sample taken at the busy edge through an injectable monotonic clock (default `performance.now()`), so it is a **measurement side effect**, not derived state. The probe writes `lastDuration` from an `effect` that tracks only the busy source, reads the clock in `untracked()`, and never reads its own output back.

In `@cngx/common/data`, `injectLatencyProbe()` bridges the app-wide `CngxAsyncRegistry.isAnythingLoading` signal into a probe, so the whole app's busy-envelope drives the choice. When no registry is provided it returns a probe that is simply never busy. The selection stays a two-line consumer `@if`: cngx ships the primitive, the bridge, and the cutoff; the consumer composes the indicator.

---

## Settle events

Status is state. A settle is an event. The two differ when two runs settle before change detection: an effect that reads `status()` sees only the final value of the flush, so it fires once for two runs. That is correct for state consumers (a skeleton, an alert that shows the current outcome) and wrong for side effects that must happen per run: a toast, a completion output, a close-on-success, a live-region write.

`cngxAsyncClick` therefore emits `(settled)` once per success or error settle, synchronously from the settle path, with a `CngxAsyncSettle` payload:

```typescript
interface CngxAsyncSettle {
  readonly generation: number; // 1, 2, ... per directive instance
  readonly status: 'success' | 'error';
  readonly error: unknown; // the rejection value, undefined on success
}
```

It never emits on a cancelled run, on reset or after destroy. The hosts that run their side effects on it:

- `CngxActionButton` re-exports `(settled)`; its co-hosted `CngxActionToast` shows one toast per own settle. A bound `[externalState]` stays state: one toast and one announcement per observed edge.
- `CngxStepperComplete` emits `(completed)` once per successful finish run.
- `CngxPopoverAction` (`button[cngxPopoverAction]`) re-arms close-on-success per settle; its result is spoken through the co-hosted `cngxAsyncClick` region via `CNGX_HOST_INTERACTION_STATE.announcement`.

The `cngxAsyncClick` live region follows the same rule: one write per settle, cleared at the settle and written after the next render (so a host can read the content the settle rendered). Two runs that settle before change detection produce two writes in the same render pass; whether a screen reader voices both depends on the assistive technology. No effect reads the copy, so a language switch never re-voices it. `announce(message)` speaks a settle the host reflects but the directive did not run.

Keep `status()` / `state` for everything that shows the current outcome; put per-run side effects on `(settled)`. The consumer-placed bridges below (`[cngxToastOn]`, `[cngxAlertOn]`, `[cngxBannerOn]`) bind state and fire per observed transition.

### Run lifetime and cancellation

`AsyncAction` is `(signal?: AbortSignal) => Promise<unknown> | Observable<unknown>`. `cngxAsyncClick` passes a signal that aborts when the directive is destroyed:

- The library never aborts the in-flight run. On destroy it stops listening: no state write, no `(settled)`, no announcement, the feedback timer cleared, and the signal aborts. The bare runner keeps an Observable action subscribed after the abort until it emits or completes.
- An action that wants cancellation owns it: pass the signal on to `fetch` or end an `HttpClient` call on its abort event.
- `createRetry` forwards the signal to every attempt and stops on it: an Observable attempt is unsubscribed, the backoff timer is cleared, no further attempt starts and an aborted run settles the retry state idle (`lastError` kept). It stays a pure factory (no injection context); a direct call without a signal has no destroy binding.
- A run that ends without an outcome (superseded, `reset()`, aborted) resolves `CNGX_ASYNC_CANCELLED` instead of `undefined`. It is resolved, not rejected, so an `await` caller gets no surprise throw. `cngxAsyncClick` maps it to `idle`: no announcement, no `(settled)`.

```typescript
const [save, retryState] = createRetry((signal) => fetch('/api/save', { method: 'POST', signal }), {
  maxAttempts: 3,
});
// <button [cngxAsyncClick]="save">Save</button>
// Destroying the button aborts the signal: the fetch is cancelled and no retry starts.
```

---

## Transition bridges

A **transition bridge** reacts to a status transition (`idle -> success`, `loading -> error`, `refreshing -> error`) and triggers an out-of-band notification.

All three are implemented on top of `createTransitionTracker(() => effectiveState()?.status() ?? 'idle')`, guard `current() === previous()` to skip non-transitions, and run their side effects inside `untracked()`.

cngx ships three, all as **attribute directives** (live in `@cngx/ui/feedback`):

- `[cngxToastOn]` - fires a `CngxToaster.show(...)` on transition to `success` or `error`. Inputs: `toastSuccess`, `toastError`, `toastErrorDetail`, `toastSuccessDuration`, `toastErrorDuration` (unbound, `CngxToaster` resolves both: `withToasts({ defaultDuration })` for success, `'persistent'` for errors).
- `[cngxAlertOn]` - pushes an alert into the nearest `CngxAlertStack` (scoped via the `alertScope` input). Fires on `success` and/or `error` depending on which message inputs are set.
- `[cngxBannerOn]` - calls `CngxBanner.show(...)` with a required `bannerId` dedup key on transition to `error`; dismisses the same `bannerId` on transition to `success` or `idle`.

### State binding

The state binding is the directive's primary input (aliased to the directive name itself):

```html
<button [cngxToastOn]="saveState" toastSuccess="Saved" toastError="Save failed">Save</button>
```

The state input is **optional**. When omitted (bare attribute `cngxToastOn`), the bridge falls back to `inject(CNGX_STATEFUL, { optional: true })?.state` from the host or any ancestor providing `CNGX_STATEFUL`.

The select family (all eight controls + the shared `select-shell`), the tabs presenter, the stepper presenter, and `cngxChipInput` provide `CNGX_STATEFUL` directly, which means:

```html
<!-- cngx-select provides CNGX_STATEFUL - bridge auto-discovers state. -->
<cngx-select [commitAction]="save" [options]="options" cngxToastOn />
```

Resolution order: state input -> `CNGX_STATEFUL` from DI -> `afterNextRender` dev-mode error if neither resolves.

### A refused commit is not a status

The stepper and the tab group gate a step or tab change through `[commitAction]`, and an action can end in three ways. `true` lands the change (`success`). A throw, a rejected `Promise` or an erroring Observable is a failure (`error`, with the error stored). Answering `false` is a refusal: the action declined on purpose and nothing failed, so the commit state goes back to `idle`, clears any stale error and keeps its data, `lastUpdated` and `isFirstLoad()`. There is no `refused` value in `AsyncStatus`; the refusal is visible only where it arises, on the presenter's `lastOutcome()` (`kind: 'refused' | 'failed'`), its announcement and its rejection marker. It is the router's model: a guard answering `false` cancels a navigation, only a throw is a `NavigationError`.

So the bridges stay silent on a refusal: a `pending -> idle` edge raises no toast and no alert, and `[cngxBannerOn]` dismisses a stale error banner. An app that wants a toast for a refusal shows it from its own action before it answers `false`, with the warning severity:

```typescript
protected readonly commitAction: CngxTabsCommitAction = () => {
  if (this.form.dirty()) {
    this.toaster.show({ message: 'Save the profile first.', severity: 'warning' });
    return false;
  }
  return true;
};
```

<aside class="cc-note">

**Note.** `CngxActionButton` exposes `state` and accepts `[externalState]`; `dialog[cngxDialog]` exposes `submitState` and accepts `[state]`. Neither provides `CNGX_STATEFUL`. Bind explicitly: `[cngxToastOn]="btn.state"` / `[cngxToastOn]="dlg.submitState"`.

</aside>

A bare attribute (`cngxToastOn` with no value, or `[cngxToastOn]=""`) is treated as "no input bound" via the input's empty-string transform and triggers the fallback.

The directive shape:

```typescript
readonly state = input<
  CngxAsyncState<unknown> | undefined,        // ReadT - what the directive sees
  CngxAsyncState<unknown> | '' | undefined    // WriteT - what templates may bind
>(undefined, {
  alias: 'cngxToastOn',
  transform: (v) => (typeof v === 'string' ? undefined : v),
});
```

The `| ''` in WriteT is mandatory. HTML attributes without a value bind the empty string, and signal inputs are stricter about that than legacy `@Input()`.

The transform maps the empty string back to `undefined`, which the `effectiveState` `computed` then resolves to the `CNGX_STATEFUL` fallback.

<aside class="cc-warning">

**Warning.** Never use `input.required` on a directive that supports DI fallback. Required inputs contradict the "works with OR without an input" contract.

</aside>

### The untracked rule for bridges

Transition bridges install an `effect()` that calls a service method (`toaster.show()`, `banner.show()`, `alerter.show()`). The service methods read signals internally.

<aside class="cc-danger">

**Warning.** Without `untracked()`, those reads register as effect dependencies and the bridge re-fires infinitely.

</aside>

Every bridge implementation reads only the tracker pair as tracked dependencies and wraps everything else - including the message/duration inputs and the service call itself - inside `untracked()`:

```typescript
const tracker = createTransitionTracker(() => this.effectiveState()?.status() ?? 'idle');

effect(() => {
  const status = tracker.current();
  const previous = tracker.previous();
  if (status === previous) {
    return;
  }
  untracked(() => {
    if (status === 'success') {
      this.toaster.show({ message: this.toastSuccess() ?? '' });
    }
  });
});
```

A second trap: don't call `.set()` on any signal from inside a bridge effect that reads a transition tracker.

The three feedback bridges are safe because they call external service methods (`toaster.show()`, etc.), not signal writes.

The async-container is the documented exception. It writes an `announcement` signal from its tracker effect.

This only stays loop-free because the tracker's `equal` short-circuits identical-status re-runs (`linkedSignal` with `equal: (a, b) => a.current === b.current && a.previous === b.previous`).

<aside class="cc-warning">

**Warning.** When you add `createTransitionTracker` to new code, check that the effect body does not write any Angular signal.

</aside>

---

## CNGX_STATEFUL

`CNGX_STATEFUL` is the DI token that exposes a host component's state surface to descendant bridges and consumers.

The token and its interface live in `projects/core/utils/stateful.ts`:

```typescript
interface CngxStateful<T = unknown> {
  readonly state: CngxAsyncState<T>;
}

const CNGX_STATEFUL = new InjectionToken<CngxStateful>('CNGX_STATEFUL');
```

<aside class="cc-note">

**Note.** `state` is a `CngxAsyncState<T>`, **not** a `Signal<CngxAsyncState<T>>`. The interface is the signal bundle - wrapping it is redundant.

</aside>

Components that own an async state surface provide the token:

```typescript
@Component({
  selector: 'cngx-select',
  providers: [{ provide: CNGX_STATEFUL, useExisting: CngxSelect }],
  ...
})
export class CngxSelect<T> implements CngxStateful<unknown> {
  readonly state = ...; // a CngxAsyncState<unknown>
}
```

This lets descendant bridges (`[cngxToastOn]`, `[cngxBannerOn]`, `[cngxAlertOn]`) and any custom consumer reach the state without an explicit binding.

Current providers:

- The select family - `CngxSelect`, `CngxMultiSelect`, `CngxCombobox`, `CngxTypeahead`, `CngxTreeSelect`, `CngxReorderableMultiSelect`, `CngxActionSelect`, `CngxActionMultiSelect`, and the shared `CngxSelectShell`.
- The tabs presenter.
- The stepper presenter.
- `CngxChipInput`.
- `CngxTimeline` - republishes the state bound to its input.
- `CngxAsyncBoundary` - provides the aggregate over its keyed source list, so a bridge nested in the boundary fires on the combined status with no `[state]` binding.

<aside class="cc-note">

**Note.** `CngxActionButton` and `dialog[cngxDialog]` are stateful too but do not provide the token. Bind `btn.state` / `dlg.submitState` explicitly when wiring a bridge.

</aside>

---

## Producer-consumer composition

The common pattern: a producer creates a state, a consumer renders it, a bridge handles notifications. They are wired by composition, not by configuration.

```typescript
// Producer (component code)
readonly users = injectAsyncState(() => this.api.listUsers());

// Consumer + bridge (template)
<cngx-async-container [state]="users" [cngxToastOn]="users" toastError="Could not load users.">
  <ng-template cngxAsyncContent let-data>
    @for (u of data; track u.id) { <user-row [user]="u" /> }
  </ng-template>
</cngx-async-container>
```

The producer emits transitions, the container picks the right view via `resolveAsyncView`, the bridge fires the toast on `error` - all from one `state` reference, with no subscriptions or manual flag wiring.

---

## Bootstrap: provideFeedback()

The bridges depend on services (`CngxToaster`, `CngxBanner`, `CngxAlerter`) that are **not** `providedIn: 'root'`.

Wire them once at the application root with `provideFeedback` from `@cngx/ui/feedback`:

```typescript
bootstrapApplication(AppComponent, {
  providers: [
    provideFeedback(
      withToasts({ defaultDuration: 3000, dedupWindow: 500 }),
      withAlerts({ maxVisible: 3 }),
      withBanners(),
      withSpinnerTemplate(MySpinner),
      withAlertIcons({ success: SuccessIcon, error: ErrorIcon }),
      withCloseIcon(MyCloseIcon),
    ),
  ],
});
```

Each feature is opt-in.

Forgetting `withToasts()` while using `[cngxToastOn]` throws a constructor error with the fix in the message: *"CngxToaster not found. Add withToasts() to provideFeedback() or call provideToasts() in your providers."*

---

## What NOT to do

- Do not roll your own ad-hoc state shape (`isLoading$`, `errorMsg`, `data`) when `CngxAsyncState<T>` already covers it.

    The bundled `isLoading` / `isPending` / `isRefreshing` / `isFirstLoad` / `isSettled` signals are part of the interface.
- Do not bind `[loading]="state.isLoading()"` when `[state]="state"` works. The consumer derives loading/empty/error from `state` internally and selects the right view.
- Do not wrap a `CngxAsyncState` in another `Signal`. The interface IS the signal bundle - `Signal<CngxAsyncState<T>>` is one indirection too many.
- Do not forget `untracked()` inside a bridge effect or any effect that calls a service. The service reads signals internally and the missing `untracked` produces an infinite loop.
- Do not invent a new producer when `createManualState` or `injectAsyncState` covers the case. `createManualState` is the commit-controller default.
