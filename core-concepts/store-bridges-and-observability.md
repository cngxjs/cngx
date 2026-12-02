<!-- @aiGenerated Claude -->

# Store Bridges & Async Observability

<aside class="cc-tldr">

`@cngx/interop` adapts TanStack Query and NgRx SignalStore onto `CngxAsyncState`. `CngxAsyncRegistry` (`@cngx/common/data`) aggregates in-flight operations into a single derived `isAnythingLoading()` signal.

</aside>

External stores and raw HTTP traffic plug into [Async State Machine](../async-state-machine.html) through two mechanisms:

- **Store adapters:** `@cngx/interop` maps TanStack Query (`fromQuery`) and `@ngrx/signals` (`withCngxAsyncState`) onto `buildAsyncStateView` and `createManualState` without introducing a second state machine.
- **Shell aggregation:** `CngxAsyncRegistry` is an opt-in, computed-only registry exposing app-wide busy state without violating Pillar 1.

## `@cngx/interop`

`@cngx/interop` (Level 3) isolates `@tanstack/angular-query-experimental` and `@ngrx/signals` as optional peer dependencies (`peerDependenciesMeta.optional`) across two secondary entry points:

- `@cngx/interop/query` - `fromQuery`
- `@cngx/interop/signals` - `withCngxAsyncState`

## `fromQuery` (TanStack Query)

`fromQuery` maps `injectQuery(...)` signals (`status`, `fetchStatus`, `data`, `error`) onto `AsyncStatus` and delegates boolean derivation to `buildAsyncStateView`:

```typescript
import { injectQuery } from '@tanstack/angular-query-experimental';
import { fromQuery } from '@cngx/interop/query';

private readonly query = injectQuery(() => ({
  queryKey: ['users', this.filter()],
  queryFn: () => fetchUsers(this.filter()),
}));

readonly users = fromQuery(this.query);
// users.status(), users.data(), users.isFirstLoad() - all work
// <cngx-async-container [state]="users"> - direct binding
```

|TanStack|cngx `AsyncStatus`|
|-|-|
|`error`|`error`|
|`success` + `fetching`|`refreshing` (background refetch, data stays visible)|
|`success` + idle/paused|`success`|
|`pending` + `fetching`|`loading` (first load, no data yet)|
|`pending` + idle/paused|`idle` (disabled or paused query)|

`fromQuery` is pure `computed()` (no injection context required) and accepts a minimal structural `CngxQueryLike<T>` shape rather than TanStack's experimental proxy type.

## `withCngxAsyncState` (NgRx SignalStore)

`withCngxAsyncState` is a `signalStoreFeature` that adds two members per named slice backed by a shared `createManualState` instance:

- `<key>State` - read-only `CngxAsyncState<T>` for `[state]` bindings and feedback bridges.
- `<key>Sink` - writable `ManualAsyncState<T>` driven by `tapAsyncState`.

```typescript
import { signalStore, withMethods } from '@ngrx/signals';
import { withCngxAsyncState } from '@cngx/interop/signals';
import { tapAsyncState } from '@cngx/common/data';

export const UsersStore = signalStore(
  withCngxAsyncState<User[]>()('users'),
  withMethods((store) => {
    const http = inject(HttpClient);
    return {
      load: () =>
        http.get<User[]>('/api/users').pipe(
          tapAsyncState(store.usersSink),
          takeUntilDestroyed(),
        ).subscribe(),
    };
  }),
);
// store.usersState.status(), store.usersState.data() - derived, no flags
```

The curried `<T>()('key')` signature works around TypeScript's lack of partial type-argument inference: supplying `T` first lets the inner call infer the literal key `'users'` so `usersState` and `usersSink` stay strongly typed.

## Opt-in async observability

`CngxAsyncRegistry` (`@cngx/common/data`) aggregates active async operations for app-shell progress indicators:

- Opt-in via `provideAsyncRegistry()` (never `providedIn: 'root'`; producers skip registration when absent).
- Two `computed()` views with zero `effect()` or service calls:
  - `isAnythingLoading: Signal<boolean>` - `true` while any registered entry reports `isLoading()`.
  - `activeOperations: Signal<readonly CngxAsyncOperation[]>` - snapshot of `{ id, label, status }`.

```typescript
bootstrapApplication(AppComponent, {
  providers: [provideAsyncRegistry()],
});
```

```html
<!-- app shell: one derived source, not N booleans -->
<div class="top-progress" [attr.aria-busy]="registry.isAnythingLoading()"></div>
```

`register(state, label?)` mints a unique per-operation ID (`nextUid('cngx-async-op')`) rather than keying by `label`, so concurrent same-label operations never collide on `unregister`. Error notifications stay consumer-wired via `[cngxToastOn]`, `[cngxAlertOn]`, or `[cngxBannerOn]`.

`injectLatencyProbe()` (`@cngx/common/data`) bridges `isAnythingLoading` into `createLatencyProbe` so shell indicators can compare `lastDuration()` against `CNGX_LOADING_CONFIG.spinnerVsSkeletonCutoff` (see [Async State Machine](../async-state-machine.html#loading-timing)).

## Registering component queries

```typescript
readonly residents = injectAsyncState(
  () => this.api.getResidents(this.filter()),
  { register: true, label: 'Residents' },
);
```

`register` defaults to `false`. When enabled, `injectAsyncState` registers once during construction and unregisters via `DestroyRef`. Pure factories (`createManualState`, `buildAsyncStateView`) stay injection-free and never auto-register.

## HTTP interceptor observability

`provideAsyncHttpObservability()` installs a functional interceptor that tracks every in-flight `HttpClient` request in `CngxAsyncRegistry` and unregisters on `finalize` (success, error, and unsubscribe):

```typescript
bootstrapApplication(AppComponent, {
  providers: [
    provideAsyncRegistry(),
    provideAsyncHttpObservability(),
  ],
});
// every HttpClient call now surfaces in isAnythingLoading() - zero per-call wiring
```

Per-request `HttpContext` helpers label or exclude individual calls:

```typescript
import { withAsyncLabel, withAsyncSkip } from '@cngx/common/data';

// label it - shows in activeOperations()
this.http.get('/api/users', { context: withAsyncLabel('users') });

// exclude polling / telemetry pings from the aggregate
this.http.get('/api/ping', { context: withAsyncSkip() });
```

<aside class="cc-warning">

**Warning.** `provideAsyncHttpObservability()` calls `provideHttpClient(withInterceptors([cngxAsyncInterceptor]))` internally. If your app already calls `provideHttpClient` (for example with `withFetch()`), add `cngxAsyncInterceptor` to your existing `withInterceptors([...])` call instead so `HttpBackend` is not overwritten (see below).

</aside>

Existing `provideHttpClient` call with the interceptor added:

```typescript
provideHttpClient(withFetch(), withInterceptors([authInterceptor, cngxAsyncInterceptor]));
```

## Incremental migration

Legacy `HttpClient` + manual `isLoading` screens migrate in two decoupled steps:

1. **Template first:** Wrap the existing `Observable` with `injectAsyncState({ register: true })`, delete the manual `isLoading` flag, and bind `[state]` on `<cngx-treetable>` or `<cngx-async-container>`.
2. **Store later:** Move fetching into a SignalStore with `withCngxAsyncState` when ready. Because `store.usersState` exposes the same `CngxAsyncState<T>` contract, templates stay untouched.

## API reference

**`@cngx/interop/query`**

- [`fromQuery`](../../miscellaneous/functions/fromQuery.html) - TanStack Query adapter
- [`CngxQueryLike`](../../interfaces/CngxQueryLike.html) - structural query input contract

**`@cngx/interop/signals`**

- [`withCngxAsyncState`](../../miscellaneous/functions/withCngxAsyncState.html) - NgRx SignalStore feature
- [`CngxAsyncStateProps`](../../miscellaneous/typealiases/CngxAsyncStateProps.html) - contributed store slice types

**`@cngx/common/data`**

- [`CngxAsyncRegistry`](../../injectables/CngxAsyncRegistry.html) / [`CngxAsyncOperation`](../../interfaces/CngxAsyncOperation.html)
- [`provideAsyncRegistry`](../../miscellaneous/functions/provideAsyncRegistry.html) / [`injectAsyncRegistry`](../../miscellaneous/functions/injectAsyncRegistry.html)
- [`injectLatencyProbe`](../../miscellaneous/functions/injectLatencyProbe.html)
- [`cngxAsyncInterceptor`](../../interceptors/cngxAsyncInterceptor.html) / [`provideAsyncHttpObservability`](../../miscellaneous/functions/provideAsyncHttpObservability.html)
- [`withAsyncLabel`](../../miscellaneous/functions/withAsyncLabel.html) / [`withAsyncSkip`](../../miscellaneous/functions/withAsyncSkip.html) and [`CNGX_ASYNC_LABEL` / `CNGX_ASYNC_SKIP`](../../miscellaneous/variables.html)
