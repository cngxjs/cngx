# Async State System

The canonical system for managing async operation lifecycle across `@cngx`. Data loading, mutations, HTTP requests and Web Worker tasks all run through these factories and the one `CngxAsyncState<T>` interface.

## Import

```typescript
import {
  createManualState,
  createAsyncState,
  injectAsyncState,
  fromResource,
  fromHttpResource,
  tapAsyncState,
  tapAsyncProgress,
  tapHttpAsyncState,
  createForwardedAsyncState,
  resolveAsyncView,
  CngxAsyncBoundary,
  type ManualAsyncState,
  type MutableAsyncState,
  type ReactiveAsyncState,
  type CreateAsyncStateOptions,
  type InjectAsyncStateOptions,
  type AsyncView,
  type AggregateSource,
  type AggregateFailure,
} from '@cngx/common/data';

// The state contract and the keyless aggregation kernel live one layer down:
import { createAggregateAsyncState, type CngxAsyncState } from '@cngx/core/utils';
```

## Core Concepts

**All async state is Signal-first.** The system cannot become inconsistent because every derived value (loading, pending, refreshing, empty, error) is `computed()` from a single source of truth: the `status` signal.

**The state is a bundle of signals, the reaction is the consumer's.** A status transition (loading → success, success → error) changes the signals of the state object. The ARIA attributes, focus moves and announcements that follow it come from the unit that reads the state, such as `CngxAsyncBoundary` or `*cngxAsync`, not from the factory.

**No manual synchronization.** The contract is single-direction: the consumer creates a state factory, reads from it, and (for mutations) calls methods on it. Everything else is derived.

## Factories

### `createManualState<T>(): ManualAsyncState<T>`

Create fully manual async state - no HTTP, no automatic loading. Use for:
- Heavy local computations
- Web Worker operations
- Complex choreography with multiple steps
- Testing without injection context

**Requires:** No injection context.

**Returns:** `ManualAsyncState<T>` with methods `set()`, `setSuccess()`, `setError()`, `setIdle()`, `setProgress()`, `reset()`. `setIdle()` goes back to `idle` and clears error and progress but keeps data, `lastUpdated` and `isFirstLoad()`; `reset()` wipes everything.

```typescript
readonly processState = createManualState<ProcessResult>();

async handleHeavyWork() {
  this.processState.set('loading');
  this.processState.setProgress(0);
  const result = await heavyComputation((percent) => {
    this.processState.setProgress(percent);
  });
  this.processState.setSuccess(result);
}
```

### `createAsyncState<T>(options?): MutableAsyncState<T>`

Create mutation state for explicit user-triggered actions (POST/PUT/DELETE). Sets `pending` before execution, then `success` or `error` on completion. An Observable action settles on its first emission; one that completes without a value settles `success` with `undefined` data. A superseded, reset or destroyed run writes nothing: an Observable action is unsubscribed (an `HttpClient` request is cancelled), a Promise action keeps running and its result is dropped.

**Requires:** Injection context (field initializer or constructor).

**Returns:** `MutableAsyncState<T>` with `execute()` method plus `reportProgress()` and `reset()`. After the injector is destroyed, `execute()` resolves without calling the action.

**Options (`CreateAsyncStateOptions`):**
- `register?: boolean` (default `false`) - register the state in the `CngxAsyncRegistry` provided by `provideAsyncRegistry()`, unregistered on destroy. A no-op without a registry.
- `label?: string` - display label in `CngxAsyncRegistry.activeOperations`. Ignored unless `register` is set.

```typescript
readonly saveResident = createAsyncState<Resident>();

async handleSave() {
  await this.saveResident.execute(
    () => this.http.post('/api/residents', this.form.value)
  );
  // .status() is now 'success' or 'error'
}
```

### `injectAsyncState<T>(fn, options?): ReactiveAsyncState<T>`

Create reactive query state that auto-loads when signal dependencies change. Sets `loading` on first load, `refreshing` on subsequent reloads (data stays visible). Debounces requests by default (50ms configurable).

**Requires:** Injection context. The function `fn` is tracked by Angular's `effect()` - any signal read inside triggers a reload.

**Returns:** `ReactiveAsyncState<T>` with `refresh()` method. `refresh()` does nothing after the injector is destroyed.

A promise-returning `fn` still runs once per dependency change (the call is what tracks its signals), but only the freshest result is consumed. An Observable that completes without a value settles `success` with `undefined` data.

**Options (`InjectAsyncStateOptions`):**
- `debounce?: number` (default 50) - ms delay before executing the query after dependencies change
- `register?: boolean` (default `false`) - register the state in the `CngxAsyncRegistry` provided by `provideAsyncRegistry()`, unregistered on destroy. A no-op without a registry.
- `label?: string` - display label in `CngxAsyncRegistry.activeOperations`. Ignored unless `register` is set.

```typescript
readonly residents = injectAsyncState(
  () => this.api.getResidents(this.filter()),
  { debounce: 100 }
);
// Auto-loads when filter() changes
// Caches last result during refresh
```

### `createForwardedAsyncState<T>(source): CngxAsyncState<T>`

Wraps a changing source (`() => CngxAsyncState<T> | undefined`, typically a state `input()`) in one stable state object whose members read the source on every access. Use it when a component publishes a state it receives through an input as `CNGX_STATEFUL`. With nothing bound the facade reports `idle`, `isFirstLoad()` true and `isEmpty()` true, which `resolveAsyncView` maps to `none`. `buildAsyncStateView` defaults `isFirstLoad` to false when a producer passes none, so the two differ on that flag.

**Requires:** No injection context.

```typescript
readonly state = input<CngxAsyncState<Item[]>>();
readonly asyncState = createForwardedAsyncState(this.state);
```

### `fromResource<T>(ref: Resource<T>): CngxAsyncState<T>`

Bridge an Angular `resource()` onto `CngxAsyncState`. Maps ResourceStatus → AsyncStatus and adds `isFirstLoad()`, which Angular's `Resource` does not have.

**Requires:** Injection context.

**Returns:** Read-only `CngxAsyncState<T>` (no mutations).

```typescript
private readonly res = resource({
  params: () => ({ filter: this.filter() }),
  loader: ({ params, abortSignal }) =>
    fetch(`/api/items?q=${params.filter}`, { signal: abortSignal })
      .then(r => r.json()),
});

readonly items = fromResource(this.res);
// items.status(), items.data(), items.isFirstLoad() - all work
```

#### Request identity

"First load" is per request: a failed reload of the same request keeps the last good value, a params change or `idle` starts over. Each step of the resource, as the bridge maps it:

|Resource step|`isFirstLoad()`|`data()`|View (`resolveAsyncView`)|
|-|-|-|-|
|`resolved` / `local`|false|current value|`content`, or `empty`|
|`reloading` with a value|false|current value|`content`, status `refreshing`|
|`reloading`, then `error`|false, the last good value is carried|last good value|`content+error`|
|`loading` (new params), then `error`|true, the last good value is dropped|none|`skeleton`, then `error`|
|first load failed, then `reload()`|true|none|`skeleton`, then `error`|
|`idle` (params gone)|true|none|`none`|

A params change is a new first load; there is no option to keep the previous request's data. A step nobody observed clears the last good value, which degrades to the error view and never to stale data; a read-only effect keeps the chain observed while no template reads the state. `lastUpdated()` is the time of the first read after a successful load, and it survives a params change.

### `fromHttpResource<T>(ref: HttpResourceRef<T>): CngxAsyncState<T>`

Same as `fromResource`, request identity rule included, but additionally maps the latest `HttpProgressEvent` to `progress` (0-100 integer, `loaded / total` rounded and clamped; `undefined` while the total is unknown or zero). Angular only emits progress events when the request sets `reportProgress: true`. Avoids hard `@angular/common/http` import via structural interface typing.

**Requires:** Injection context.

**Returns:** `CngxAsyncState<T>` with `progress` signal wired from HTTP events.

```typescript
private readonly res = httpResource<Item[]>(() => ({
  url: '/api/items',
  params: { q: this.filter() },
  reportProgress: true,
}));

readonly items = fromHttpResource(this.res);
// items.progress() tracks download progress 0-100
```

## RxJS Operators

All operators work with `ManualAsyncState` - they only need the write interface (`set`, `setSuccess`, `setError`, `setProgress`).

### `tapAsyncState<T>(state, options?): MonoTypeOperatorFunction<T>`

Wires an Observable's lifecycle to async state. On subscribe: sets `options.status`, or without it `refreshing` when the sink's `isFirstLoad()` is `false` and `loading` otherwise. On next: calls `setSuccess`. On error: calls `setError` and re-throws. A completion without a value calls `setSuccess(undefined)`; an unsubscribe before any value sets the sink back to `idle`.

The Observable passes through unchanged - side-effect operator.

**Options:**
- `status?: 'loading' | 'refreshing' | 'pending'` (default: `refreshing` or `loading`, see above)

```typescript
readonly residents = createManualState<Resident[]>();

load() {
  this.http.get<Resident[]>('/api/residents')
    .pipe(
      tapAsyncState(this.residents),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe();
}
```

### `tapAsyncProgress<E>(state): MonoTypeOperatorFunction<E>`

Extracts upload/download progress from `HttpEvent` streams. Filters progress events, calculates percentage, calls `setProgress(0–100)`.

Use with `{ observe: 'events', reportProgress: true }` on HttpClient.

```typescript
readonly upload = createManualState<UploadResult>();

handleUpload(file: File) {
  this.http.post('/api/upload', file, {
    reportProgress: true,
    observe: 'events',
  })
    .pipe(
      tapAsyncProgress(this.upload),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe();
}
```

### `tapHttpAsyncState<T>(state, options?): OperatorFunction<unknown, T>`

Combines `tapAsyncState` + `tapAsyncProgress`. Pipe onto HttpClient with `{ observe: 'events', reportProgress: true }`. Extracts response body, calls `setSuccess(body)`, re-throws on error.

Output Observable emits response body (not HttpEvents). A `null` response body throws `CngxRuntimeError` [`CNGX1054`](../../../../core-concepts/error-codes/cngx1054.md), which reaches the sink through `setError`. A stream torn down before a response, or one that completes without a response, sets the sink to `idle`.

**Options:**
- `status?: 'loading' | 'refreshing' | 'pending'` (default `'loading'`, always: unlike `tapAsyncState` it does not read `isFirstLoad()`)

```typescript
readonly upload = createManualState<UploadResult>();

handleUpload(file: File) {
  this.http.post('/api/upload', file, {
    reportProgress: true,
    observe: 'events',
  })
    .pipe(
      tapHttpAsyncState(this.upload),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe((result) => {
      // result is UploadResult, not HttpEvent
    });
}
```

## View Resolution

### `resolveAsyncView(status, firstLoad, empty): AsyncView`

Pure function state machine that returns which view to render (`'none' | 'skeleton' | 'content' | 'empty' | 'error' | 'content+error'`).

Used internally by `CngxAsync` and `CngxAsyncContainer` to select template slots. Exported for custom rendering logic.

```typescript
const view = resolveAsyncView(
  this.residents.status(),
  this.residents.isFirstLoad(),
  this.residents.isEmpty(),
);

// view === 'skeleton' → show loading placeholders
// view === 'content' → show data
// view === 'empty' → show empty state
// view === 'error' → show error
// view === 'content+error' → show data with error bar overlay
```

## Aggregating Multiple States

A screen that depends on several independent async sources at once (user + permissions + feature flags, or several parallel resources behind one panel) aggregates them into **one** `CngxAsyncState` instead of hand-rolling nested `@if` blocks.

### `createAggregateAsyncState<T>(sources): CngxAsyncState<readonly (T | undefined)[]>`

Pure, keyless factory from `@cngx/core/utils`. Derives one state from N: loading while any loads, errored on the first failure, empty only when all are empty, success only when all succeed. It reuses `buildAsyncStateView`, so every derived flag stays single-source-consistent - a consumer cannot tell an aggregate from a leaf state. Combined `status` priority: `error` > `loading`/`pending` > `refreshing` > all-`success` > `idle`.

### `CngxAsyncBoundary` (`[cngxAsyncBoundary]`)

Headless directive that takes a keyed source list, builds the aggregate, and provides `CNGX_STATEFUL`. It exposes `state` (the aggregate) and `failures` (the errored sources, keyed for attribution). Because the aggregate is a `CngxAsyncState`, `cngx-async-container` renders it unchanged, and nested transition bridges fire on the combined status with no `[state]` wiring.

```typescript
type AggregateSource<T = unknown> = { key: string; label?: string; state: CngxAsyncState<T> };
type AggregateFailure = { key: string; label?: string; error: unknown };
```

```html
<div [cngxAsyncBoundary]="sources()" #b="cngxAsyncBoundary" cngxToastOn [toastError]="'Bootstrap failed'">
  <cngx-async-container [state]="b.state">
    <ng-template cngxAsyncContent let-data> ...render the ordered data... </ng-template>
  </cngx-async-container>

  @for (f of b.failures(); track f.key) {
    <cngx-alert severity="error" [title]="f.label ?? f.key">{{ messageOf(f.error) }}</cngx-alert>
  }
</div>
```

The aggregate's own `error` stays the first error in input order (the single-error bridge/toast path); `failures()` is the persistent per-source breakdown, rendered by the consumer through any feedback component.

## CngxAsyncState Interface

All factories return this read-only interface. Every field is a `Signal`.

### Status & Data Signals

| Signal | Type | Description |
|-|-|-|
| `status()` | `AsyncStatus` | Current status: `'idle' \| 'loading' \| 'pending' \| 'refreshing' \| 'success' \| 'error'` |
| `data()` | `T \| undefined` | The loaded/computed data. `undefined` until first success. |
| `error()` | `unknown` | The error object (if status is `'error'`), `undefined` otherwise. |
| `progress()` | `number \| undefined` | Upload/download progress 0–100, or `undefined` if N/A. |
| `lastUpdated()` | `Date \| undefined` | Timestamp of last successful load. |

### Derived Booleans

| Signal | Meaning |
|-|-|
| `isLoading()` | Any operation running: status is `'loading'`, `'pending'` or `'refreshing'`. |
| `isPending()` | Mutation in progress (status = `'pending'`). |
| `isRefreshing()` | Reload with cached data visible (status = `'refreshing'`). |
| `isBusy()` | The same signal as `isLoading()`. |
| `isFirstLoad()` | First load never completed yet. |
| `isEmpty()` | Data is `null`, `undefined` or an empty array. No busy condition. |
| `hasData()` | The inverse of `isEmpty()`. |
| `isSettled()` | Status is `'success'` or `'error'` (operation complete). |

## Accessibility

The state carries no ARIA of its own; each consumer binds what it needs. The units of this entry:

- `CngxAsyncBoundary` sets `aria-busy` on its host from `state.isBusy()`.
- `*cngxAsync` binds no ARIA. When a view switch destroys the view that holds focus, it moves focus to the first focusable element of the next rendered view.

A button with an async action reads the directive instance, not the bound function. `cngxAsyncClick` sets `aria-busy` itself, so no hand-written attribute is needed:

```html
<button [cngxAsyncClick]="save" #btn="cngxAsyncClick">
  {{ btn.pending() ? 'Saving...' : 'Save' }}
</button>
```

## Composition

All async state consumers follow the same pattern:

```typescript
readonly residents = injectAsyncState(() => this.api.getResidents());
```

```html
<ul *cngxAsync="residents; let list">
  @for (r of list; track r.id) {
    <li>{{ r.name }}</li>
  }
</ul>
```

Without an `error:` template a failed first load renders nothing and logs [`CNGX1085`](../../../../core-concepts/error-codes/cngx1085.md) once in dev mode (pass `error: errTpl` or `error: null` when surfaced elsewhere).

**No manual subscriptions.** Signals handle cleanup via Angular's DestroyRef.

**No status watchers.** All UI derived via `computed()` from the state signals.

**Full Observable/Promise support.** All factories accept both - handled transparently.

## Error Handling

Every async state tracks errors:

The error is `unknown`, and an `HttpErrorResponse` is no `Error`, so interpolating it directly prints `[object Object]` into the region a screen reader announces. Read the message through a helper; the templates on this page use it:

```typescript
readonly data = injectAsyncState(() => this.fetch());
protected readonly messageOf = messageOf;

function messageOf(err: unknown): string {
  return typeof err === 'object' && err !== null && 'message' in err
    ? String(err.message)
    : String(err);
}
```

```html
@if (data.error()) {
  <cngx-alert severity="error">
    {{ messageOf(data.error()) }}
  </cngx-alert>
}
```

RxJS operators re-throw errors after updating state - subscriptions handle error handling:

```typescript
source.pipe(tapAsyncState(state)).subscribe({
  error: (err) => { /* optional: custom error handling */ }
});
```

## See Also

- [CngxSmartDataSource](../data-source/README.md) - integrates async state with table rendering
- [CngxAsyncContainer](../../../ui/feedback/README.md) - built-in skeleton/error/empty templates for async state
- [CngxAsyncClick](../../interactive/README.md) - directive that wires async action buttons to this system
- [API on compodocx](https://cngxjs.github.io/cngx/main/common/data/async-state/) for type details.
