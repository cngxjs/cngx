<!-- @aiGenerated Claude -->

# Async State Machine

<aside class="cc-tldr">

UX state, not data state. Six statuses, one signal bundle. Components consume `CngxAsyncState`; producers and bridges keep the graph closed.

</aside>

`CngxAsyncState<T>` (`@cngx/core/utils`) models the view lifecycle of asynchronous operations (skeletons, refresh bars, empty states, inline alerts, `aria-busy`). Every field is a `Signal<...>`, so consumers track only the exact flags they read. Entity caching stays in your store (`httpResource`, NgRx SignalStore, TanStack Query); see [Store Bridges & Async Observability](async-state-machine/store-bridges-&-async-observability.html).

## Status & shape

```typescript
type AsyncStatus =
  | 'idle' // never loaded, no data, no error
  | 'loading' // first load in flight, no data yet
  | 'pending' // commit/mutation in flight (write path)
  | 'refreshing' // re-fetch in flight, prior data still valid
  | 'success' // data is current
  | 'error'; // last operation failed
```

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

Query producers preserve the last successful `data()` across `refreshing` and subsequent `error` states so stale data stays mounted beside inline error feedback. `isFirstLoad` separates initial loads from retries.

<aside class="cc-note">

**Note.** Never wrap `CngxAsyncState<T>` in another `Signal`; the interface is already a signal bundle (`inject(CNGX_STATEFUL).state.status()`).

</aside>

## Producers

|Producer|Entry|Purpose|
|-|-|-|
|`buildAsyncStateView<T>(sources)`|`@cngx/core/utils`|Assemble existing `status`/`data`/`error` signals into `CngxAsyncState<T>`.|
|`createAggregateAsyncState<T>(sources)`|`@cngx/core/utils`|Combine N `CngxAsyncState` instances into one derived state.|
|`createManualState<T>()`|`@cngx/common/data`|Imperative sink (`set`, `setSuccess`, `setError`, `setIdle`, `setProgress`, `reset`).|
|`createAsyncState<T>()`|`@cngx/common/data`|Mutation runner (`execute(fn)`), cancelling superseded runs (`pending -> success \| error`).|
|`injectAsyncState<T>(fn, opts?)`|`@cngx/common/data`|Debounced reactive query (`loading` first, `refreshing` on re-runs; exposes `refresh()`).|
|`fromResource<T>(resource)`|`@cngx/common/data`|Adapts Angular `Resource<T>` with a per-request `isFirstLoad` latch.|
|`fromHttpResource<T>(resource)`|`@cngx/common/data`|`fromResource` plus clamped `0-100` HTTP progress.|
|`tapAsyncState` / `tapHttpAsyncState`|`@cngx/common/data`|RxJS operators driving a `ManualAsyncState` sink (re-throws errors; HTTP variant tracks progress).|

- **Empty completion:** Observables completing without emitting settle `success` with `undefined` data (type void mutations `createAsyncState<void>()`). Exception: `tapHttpAsyncState` resets to `idle` if no `HttpResponse` arrived.
- **Resource identity:** In `fromResource` / `fromHttpResource`, a failed `reload()` keeps prior `data()` (`content+error`), whereas a parameter change resets `isFirstLoad` to `true` (`skeleton -> error`).

## Consumers & `resolveAsyncView()`

`[state]` overrides boolean `[loading]` / `[hasError]` / `[empty]` inputs across `cngx-skeleton`, `cngx-empty-state`, `cngx-loading-overlay`, `cngx-loading-indicator`, `cngx-progress`, `cngx-async-container`, `*cngxAsync`, `cngx-card-grid`, `cngx-alert`, `cngx-popover-panel`, `dialog[cngxDialog]`, `cngx-treetable`, `injectRecycler`, and all `@cngx/forms/select` controls.

```typescript
type AsyncView = 'none' | 'skeleton' | 'content' | 'empty' | 'error' | 'content+error';

function resolveAsyncView(status: AsyncStatus, firstLoad: boolean, empty: boolean): AsyncView;
```

|status|firstLoad|empty|view|
|-|-|-|-|
|`idle`|true|\*|`none`|
|`loading` / `refreshing` / `pending`|true|\*|`skeleton`|
|`error`|true|\*|`error`|
|`success`|\*|true|`empty`|
|`error`|false|\*|`content+error`|
|(all other)|\*|\*|`content`|

`*cngxAsync` collapses `'content+error'` to `'content'`; pair it with `[cngxAlertOn]` or `[cngxBannerOn]` to surface refresh errors.

## Aggregating multiple states

`createAggregateAsyncState<T>(sources)` (`@cngx/core/utils`) folds N states by priority: `error` > `loading`/`pending` > `refreshing` > all `success` > `idle` (`isEmpty` is true only when at least one source exists and all are empty). `CngxAsyncBoundary` (`[cngxAsyncBoundary]`, `@cngx/common/data`) provides `CNGX_STATEFUL` and exposes keyed `failures()`:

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

## Loading timing

`createVisibilityGate` (`@cngx/core/utils`) suppresses flashes on fast calls (`showDelay`, default `120` ms) and holds shown indicators (`minDwell`, default `400` ms). Configure via per-instance inputs -> `provideLoadingConfigAt(...)` in `viewProviders` -> `provideLoadingConfig(...)` at root -> `CNGX_LOADING_DEFAULTS` (`120` / `400` / `800` ms). Both providers take the features `withShowDelay(ms)`, `withMinDwell(ms)` and `withSpinnerVsSkeletonCutoff(ms)`, e.g. `provideLoadingConfig(withShowDelay(200), withMinDwell(600))`; a nested `provideLoadingConfigAt` overrides only the fields it names.

```typescript
function createVisibilityGate(
  isActive: Signal<boolean>,
  delay: Signal<number>,    // showDelay - suppress the flash on fast ops
  minDwell: Signal<number>, // keep visible at least this long once shown
): Signal<boolean>;
```

### Gated surfaces

- **Held by the gate:** `data-busy`, `cngx-skeleton`, `cngx-loading-indicator`, `cngx-loading-overlay`, `cngx-async-container` skeleton/refresh bar, `injectRecycler` skeleton, `.cngx-async--pending`, button spinners, and popover confirm `cngxPending` slots.
- **Immediate on click:** `data-pending` (`'true' | null`), `aria-busy`, `aria-disabled`, and the double-submit click guard (held until `minDwell` releases without setting native `disabled`, preserving focus).
- **Immediate on settle:** Status transitions and live-region announcements fire at settle; visual `feedbackDuration` counts from when `minDwell` releases. In tests, advance fake timers by `showDelay + minDwell + 1` (see [Loading timings](testing.html#loading-timings)).

Not gated: `createLatencyProbe` (`@cngx/core/utils`) and `injectLatencyProbe()` (`@cngx/common/data`) pick spinner or skeleton by comparing the previous busy duration against `spinnerVsSkeletonCutoff` (`800` ms).

## Settle events & cancellation

`status()` coalesces across synchronous flushes; `(settled)` on `cngxAsyncClick` fires synchronously once per `success` or `error` run (re-exported by `CngxActionButton`; never emitted on cancel, `reset()`, or destroy).

`AsyncAction` receives `(signal?: AbortSignal) => Promise<unknown> | Observable<unknown>`. Destroying `cngxAsyncClick` aborts the signal; `createRetry` forwards it to each attempt and clears backoff timers (cancelled runs resolve `CNGX_ASYNC_CANCELLED` -> `idle`):

```typescript
const [save, retryState] = createRetry((signal) => fetch('/api/save', { method: 'POST', signal }), {
  maxAttempts: 3,
});
// <button [cngxAsyncClick]="save">Save</button>
```

## Transition bridges & `provideFeedback()`

`[cngxToastOn]`, `[cngxAlertOn]`, and `[cngxBannerOn]` (`@cngx/ui/feedback`) track status edges via `createTransitionTracker` and call feedback services inside `untracked()`. `[cngxBannerOn]` requires a `bannerId` dedup key: it shows that banner on `error` and dismisses it on `success` or `idle`.

```html
<!-- Explicit binding or automatic CNGX_STATEFUL discovery -->
<button [cngxToastOn]="saveState" toastSuccess="Saved" toastError="Save failed">Save</button>
<cngx-select [commitAction]="save" [options]="options" cngxToastOn />
```

`CNGX_STATEFUL` is provided by all `@cngx/forms/select` controls, `CngxStepperPresenter`, `CngxTabGroupPresenter`, `CngxChipInput`, `CngxTimeline`, and `CngxAsyncBoundary` (`CngxActionButton` `btn.state` and `dialog[cngxDialog]` `dlg.submitState` bind explicitly). A stepper/tab `[commitAction]` returning `false` is an intentional refusal and returns to `idle` without firing error bridges.

Enable the required root services at bootstrap:

```typescript
bootstrapApplication(AppComponent, {
  providers: [
    provideFeedback(
      withToasts({ defaultDuration: 3000, dedupWindow: 500 }),
      withAlerts({ maxVisible: 3 }),
      withBanners(),
      withSpinnerTemplate(MySpinner), // replaces the built-in spinner
      withAlertIcons({ error: MyErrorIcon }), // per-severity alert icons
      withCloseIcon(MyCloseIcon), // close/dismiss button icon
    ),
  ],
});
```

Each feature is opt-in. Using `[cngxToastOn]` without `withToasts()` throws [`CNGX3016`](error-codes/cngx3016.html) ("CngxToaster not found. Add withToasts() to provideFeedback() or call provideToasts() in your providers.").
