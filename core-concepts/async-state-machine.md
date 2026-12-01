<!-- @aiGenerated Claude -->

# Async State Machine

<aside class="cc-tldr">

UX state, not data state. Six statuses, one signal bundle. Components consume `CngxAsyncState`; producers and bridges keep the graph closed.

</aside>

`CngxAsyncState<T>` (`@cngx/core/utils`) is the lifecycle contract for asynchronous UI operations: HTTP fetches, WebSocket streams, user commits, and remote autocompletes. Every field on the interface is a `Signal<...>`, so consumers subscribe only to the exact derived flags they read.

`CngxAsyncState<T>` models what the UI surface should render right now (skeletons, refresh indicators, empty states, inline alerts, `aria-busy`), not entity caching. Data stores such as NgRx SignalStore, TanStack Query, or `httpResource` own the cache; see [Store Bridges & Async Observability](async-state-machine/store-bridges-&-async-observability.html).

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

- **Read path:** `idle` -> `loading` -> `success` | `error`.
- **Re-fetch path:** `refreshing` while prior `data()` stays mounted on screen.
- **Write path:** `pending` -> `success` | `error` for optimistic or pessimistic mutations.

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

Query producers retain the last successful `data()` value across `refreshing` and subsequent `error` states so stale data remains visible alongside inline error feedback. `isFirstLoad` distinguishes "never succeeded" from "retrying with prior data". `data()` is `undefined` before the first load, on `reset()`, on resource parameter changes, or when an Observable completes without emitting.

<aside class="cc-note">

**Note.** Never wrap `CngxAsyncState<T>` in another `Signal`. The interface is already a signal bundle (`inject(CNGX_STATEFUL).state.status()`).

</aside>

## Producers

`buildAsyncStateView` and `createAggregateAsyncState` live in `@cngx/core/utils`; application-level producers live in `@cngx/common/data`.

|Producer|Entry|When to use|
|-|-|-|
|`buildAsyncStateView<T>(sources)`|`@cngx/core/utils`|Assemble existing `status`/`data`/`error` signals into a `CngxAsyncState<T>` (`CngxActionStatusBrain`, select core).|
|`createAggregateAsyncState<T>(sources)`|`@cngx/core/utils`|Combine N `CngxAsyncState` instances into one derived state (see [Aggregating multiple states](#aggregating-multiple-states)).|
|`createManualState<T>()`|`@cngx/common/data`|Imperative state transitions (`set`, `setSuccess`, `setError`, `setIdle`, `setProgress`, `reset`). No injection context required.|
|`createAsyncState<T>()`|`@cngx/common/data`|User-triggered mutations (`POST`/`PUT`/`DELETE`). Exposes `execute(fn)`, cancels superseded runs, transitions `pending` -> `success` | `error`. Requires injection context.|
|`injectAsyncState<T>(fn, options?)`|`@cngx/common/data`|Auto-loading reactive query (50 ms default debounce). First run sets `loading`; subsequent runs set `refreshing`. Exposes `refresh()`. Requires injection context.|
|`fromResource<T>(resource)`|`@cngx/common/data`|Adapts Angular `Resource<T>` (`idle`/`loading`/`reloading`/`resolved`/`local`/`error`) with a per-request `isFirstLoad` latch. Requires injection context.|
|`fromHttpResource<T>(resource)`|`@cngx/common/data`|Same as `fromResource` plus clamped `0-100` upload/download `progress`. Typed structurally against `HttpResourceLike<T>` (no `@angular/common/http` import).|
|`tapAsyncState`, `tapAsyncProgress`, `tapHttpAsyncState`|`@cngx/common/data`|RxJS operators driving a `ManualAsyncState` sink. `tapAsyncState` sets `loading` or `refreshing` on subscribe, `setSuccess` on next, `setError` on error (re-throws). `tapHttpAsyncState` tracks HTTP progress and emits the response body.|

### Empty completion

Observables completing without emitting settle `success` with `undefined` data across `createAsyncState`, `injectAsyncState`, `tapAsyncState`, `cngxAsyncClick`, and `createRetry` (`createOptimistic` confirms the optimistic value). Type void mutations as `createAsyncState<void>()`. `tapHttpAsyncState` is the sole exception: an HTTP event stream completing without a `HttpResponse` resets the sink to `idle`.

### Resource request identity

`fromResource` and `fromHttpResource` scope `isFirstLoad` per request identity. A failed `reload()` preserves the last good value; a parameter change or `idle` resets it:

|Resource step|`isFirstLoad()`|`data()`|Resolved view|
|-|-|-|-|
|`reloading`, then `error`|false|last good value|`content+error`|
|`loading` (new params), then `error`|true|none|`skeleton`, then `error`|
|first load failed, then `reload()`|true|none|`skeleton`, then `error`|
|`idle` (params gone)|true|none|`none`|
|`resolved` / `local`|false|current value|`content` or `empty`|

## Consumers

`[state]` takes precedence over individual boolean inputs (`[loading]`, `[hasError]`, `[empty]`):

- **Loading scaffolds:** `cngx-skeleton` (shown while `isFirstLoad()` is `true`), `cngx-loading-overlay`, `cngx-loading-indicator`, `cngx-progress`, `cngx-empty-state` (hidden while `isLoading() || !isEmpty()`).
- **Containers:** `cngx-async-container`, `*cngxAsync`, `cngx-card-grid`.
- **Feedback & overlays:** `cngx-alert`, `cngx-popover-panel`, `dialog[cngxDialog]`.
- **Data & forms:** `cngx-treetable`, `injectRecycler({ state })`, all nine `@cngx/forms/select` controls, and `cngx-select-shell`.

## resolveAsyncView()

`resolveAsyncView` (`@cngx/common/data`) maps `(status, firstLoad, empty)` to the active view branch:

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

`idle` on first load resolves to `'none'`. Once a load succeeds, `isFirstLoad` latches `false` and subsequent failures resolve to `'content+error'` (stale data plus inline alert) instead of replacing the screen with `'error'`. Structural `*cngxAsync` collapses `'content+error'` to `'content'`; pair it with `[cngxAlertOn]` or `[cngxBannerOn]` to surface refresh errors.

## Aggregating multiple states

`createAggregateAsyncState<T>(sources)` (`@cngx/core/utils`) folds N independent `CngxAsyncState` instances into a single `CngxAsyncState` backed by `buildAsyncStateView`.

|Priority|Condition|Combined status|
|-|-|-|
|1|any source `error`|`error`|
|2|any source `loading` / `pending`|`loading`|
|3|any source `refreshing`|`refreshing`|
|4|every source `success`|`success`|
|5|otherwise (empty list, or any remaining `idle`)|`idle`|

`data()` returns per-source `data()` values in input order (`T | undefined` per slot). Because an N-tuple array is never length `0`, the aggregate defines `isEmpty` as *at least one source registered and every source empty*.

### Wiring with `CngxAsyncBoundary`

`CngxAsyncBoundary` (`[cngxAsyncBoundary]`, `@cngx/common/data`) builds the aggregate from a keyed source list, provides `CNGX_STATEFUL`, and exposes both `state` and keyed `failures()`:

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

`b.state.error()` exposes the first error in input order for `CNGX_STATEFUL` bridges; `b.failures()` exposes per-source attribution.

## Loading timing

`createVisibilityGate` (`@cngx/core/utils`) suppresses skeleton flashes on fast responses (`showDelay`) and prevents sub-frame flicker once shown (`minDwell`):

```typescript
function createVisibilityGate(
  isActive: Signal<boolean>,
  delay: Signal<number>,    // showDelay - suppress the flash on fast ops
  minDwell: Signal<number>, // keep visible at least this long once shown
): Signal<boolean>;
```

### The CNGX_LOADING_CONFIG cascade

```typescript
interface CngxLoadingConfig {
  showDelay: number; // default 120
  minDwell: number; // default 400
  spinnerVsSkeletonCutoff: number; // default 800
}
```

Resolution order (nearest field wins):

1. Per-instance input (`[delay]` / `[minDwell]` on `cngx-loading-indicator` and `cngx-loading-overlay`; `[showDelay]` / `[minDwell]` on `cngxAsyncClick`).
2. `provideLoadingConfigAt(...)` in component `viewProviders` (merges onto ancestor scopes).
3. `provideLoadingConfig(...)` at application bootstrap (`withShowDelay`, `withMinDwell`, `withSpinnerVsSkeletonCutoff`).
4. `CNGX_LOADING_DEFAULTS` (`120` / `400` / `800` ms).

### Gated surfaces

The gate separates **pending** (operation in flight) from **busy visual** (pending past `showDelay` and held through `minDwell`):

- **Held by the gate:** `cngx-skeleton`, `cngx-loading-indicator`, `cngx-loading-overlay`, `cngx-async-container` skeleton/refresh bar, `injectRecycler` skeleton (configure via `provideLoadingConfigAt` in `viewProviders`), `.cngx-async--pending`, button spinners, action-button pending cells, and popover confirm `cngxPending` slots.
- **`data-busy` (`'true' | null`):** Set after `showDelay`, cleared when `minDwell` releases.
- **`aria-busy`, `aria-disabled`, and click guard:** Set immediately on click and held until the busy visual releases, blocking double-submission under a visible spinner without setting native `disabled` (which would drop focus).
- **Immediate (ungated):** `data-pending` (`'true' | null` from click to settle), status transitions (`pending` -> `success` / `error`), and screen-reader announcements. Settle tint `feedbackDuration` starts counting when the busy visual releases, never cutting short under `minDwell`.
- **Mid-run input edits:** Timings are sampled untracked at activation; mid-run `[showDelay]` or `[minDwell]` changes apply on the next run.
- **Testing:** Advance fake timers by `showDelay + minDwell + 1` (see [Loading timings](testing.html#loading-timings)), or bind `[showDelay]="0"`.

### Measured latency: `createLatencyProbe`

`createLatencyProbe` (`@cngx/core/utils`) samples the wall-clock duration of the previous busy window via an injectable monotonic clock (`performance.now()`), letting an app shell choose between a spinner and a skeleton before the next load renders:

```typescript
const probe = createLatencyProbe(() => registry.isAnythingLoading());
// probe.lastDuration(): ms of the last completed busy window, or undefined
// probe.isBusy():       mirrors the source

const showSkeleton = computed(() => {
  const last = probe.lastDuration();
  return last !== undefined && last > injectLoadingConfig().spinnerVsSkeletonCutoff;
});
```

`injectLatencyProbe()` (`@cngx/common/data`) wires `CngxAsyncRegistry.isAnythingLoading` into a probe automatically (returning an idle probe when no registry is provided).

## Settle events

`status()` is state (coalesced across synchronous flushes); `(settled)` on `cngxAsyncClick` is a per-run event emitted synchronously on every `success` or `error` completion:

```typescript
interface CngxAsyncSettle {
  readonly generation: number; // 1, 2, ... per directive instance
  readonly status: 'success' | 'error';
  readonly error: unknown; // the rejection value, undefined on success
}
```

Cancelled runs, `reset()`, and post-destroy completions never emit `(settled)`. `CngxActionButton` re-exports `(settled)` and drives `CngxActionToast` from it; `CngxStepperComplete` emits `(completed)` on finish; `CngxPopoverAction` re-arms close-on-success per settle. Live-region announcements in `cngxAsyncClick` also write per settle rather than from a copy-tracking `effect()`, so runtime language switches never re-voice past settlements.

### Run lifetime and cancellation

`AsyncAction` receives `(signal?: AbortSignal) => Promise<unknown> | Observable<unknown>`. `cngxAsyncClick` aborts that signal when destroyed:

- Destroying the host stops state writes, `(settled)` emissions, announcements, and feedback timers, and aborts the `AbortSignal`. Forward the signal to `fetch` or `HttpClient` to cancel network work.
- `createRetry` forwards the signal to each attempt, unsubscribes active Observables, clears backoff timers, and settles at `idle` (retaining `lastError`) on abort.
- Superseded, reset, or aborted runs resolve `CNGX_ASYNC_CANCELLED` rather than rejecting, mapping to `idle` without throwing in `await` callers.

```typescript
const [save, retryState] = createRetry((signal) => fetch('/api/save', { method: 'POST', signal }), {
  maxAttempts: 3,
});
// <button [cngxAsyncClick]="save">Save</button>
// Destroying the button aborts the signal: the fetch is cancelled and no retry starts.
```

## Transition bridges

`[cngxToastOn]`, `[cngxAlertOn]`, and `[cngxBannerOn]` (`@cngx/ui/feedback`) track `effectiveState()?.status() ?? 'idle'` via `createTransitionTracker` and trigger out-of-band notifications inside `untracked()`:

- `[cngxToastOn]` - calls `CngxToaster.show(...)` on `success` or `error` (`toastSuccess`, `toastError`, `toastErrorDetail`, `toastSuccessDuration`, `toastErrorDuration`).
- `[cngxAlertOn]` - pushes into the nearest `CngxAlertStack` (`alertScope`) on `success` and/or `error`.
- `[cngxBannerOn]` - calls `CngxBanner.show(...)` keyed by `bannerId` on `error`, and dismisses `bannerId` on `success` or `idle`.

### State binding and `CNGX_STATEFUL`

```html
<button [cngxToastOn]="saveState" toastSuccess="Saved" toastError="Save failed">Save</button>

<!-- Bare attribute resolves CNGX_STATEFUL from the host or ancestor injector -->
<cngx-select [commitAction]="save" [options]="options" cngxToastOn />
```

`CNGX_STATEFUL` (`@cngx/core/utils`) exposes `{ readonly state: CngxAsyncState<T> }`. It is provided by all `@cngx/forms/select` controls, `CngxStepperPresenter`, `CngxTabGroupPresenter`, `CngxChipInput`, `CngxTimeline`, and `CngxAsyncBoundary`.

<aside class="cc-note">

**Note.** `CngxActionButton` (`btn.state`) and `dialog[cngxDialog]` (`dlg.submitState`) do not provide `CNGX_STATEFUL`; bind `[cngxToastOn]="btn.state"` explicitly.

</aside>

Bridge inputs must remain optional with an empty-string transform so bare HTML attributes fall back to `CNGX_STATEFUL`:

```typescript
readonly state = input<
  CngxAsyncState<unknown> | undefined,        // ReadT - what the directive sees
  CngxAsyncState<unknown> | '' | undefined    // WriteT - what templates may bind
>(undefined, {
  alias: 'cngxToastOn',
  transform: (v) => (typeof v === 'string' ? undefined : v),
});
```

### Refused commits stay `idle`

When a stepper or tab `[commitAction]` returns `false`, the transition was declined intentionally rather than failing. Commit status returns to `idle` (recorded on `presenter.lastOutcome()` as `kind: 'refused'`), so error bridges stay silent and `[cngxBannerOn]` clears stale error banners. To toast a refusal, call `toaster.show(...)` before returning `false`:

```typescript
protected readonly commitAction: CngxTabsCommitAction = () => {
  if (this.form.dirty()) {
    this.toaster.show({ message: 'Save the profile first.', severity: 'warning' });
    return false;
  }
  return true;
};
```

### `untracked()` in bridge effects

Feedback services (`CngxToaster`, `CngxBanner`, `CngxAlerter`) read internal signals when called. Bridge effects track only `tracker.current()` and `tracker.previous()`, wrapping all message reads and service calls inside `untracked()` and never writing Angular signals inside the effect body:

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

## Bootstrap: `provideFeedback()`

Feedback services are not `providedIn: 'root'`. Enable the surfaces your app uses at bootstrap:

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

## Producer + consumer + bridge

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
