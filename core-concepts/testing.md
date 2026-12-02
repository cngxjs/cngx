<!-- @aiGenerated Claude -->

# Testing

<aside class="cc-tldr">

`@cngx/core/testing` makes cngx component specs deterministic and runner-agnostic: zero loading delays, pinned `en` / `ltr` locale without mutating `<html>`, direct `CngxAsyncState` mocks, signal transition logs, and screen-reader live-region capture (`@cngx/core/testing/vitest` adds Vitest matchers).

</aside>

Import `@cngx/core/testing` in spec files and test setup only.

|Goal|Helper|
|-|-|
|Pin delays (`0`), locale (`en`), and direction (`ltr`)|`provideCngxTesting()`|
|Drive a component `[state]` input directly|`createAsyncStateMock<T>()`|
|Assert distinct signal transitions|`injectTransitionLog(source)`|
|Capture spoken live-region announcements|`createAnnouncementCapture()`|
|Vitest matchers (`toHaveHeard`, `toHaveHeardInOrder`)|`cngxAnnouncementMatchers` (`@cngx/core/testing/vitest`)|

## `provideCngxTesting()`

List `provideCngxTesting()` first in `TestBed` providers; any token listed after it overrides that single piece (keep `withDocumentLanguage('off')` when testing custom packs so `<html>` stays clean across specs):

```typescript
TestBed.configureTestingModule({
  providers: [
    provideCngxTesting(),
    provideCngxI18n(withPack(de), withDocumentLanguage('off')),
  ],
});
```

## Driving `[state]`: `createAsyncStateMock()`

```typescript
const state = createAsyncStateMock<string[]>();
const fixture = TestBed.createComponent(Results);
fixture.componentRef.setInput('state', state);

state.set({ status: 'loading' });
fixture.detectChanges();
expect(fixture.nativeElement.textContent).toContain('Loading');

state.set({ status: 'success', data: ['a', 'b'] });
fixture.detectChanges();
expect(fixture.nativeElement.textContent).toContain('2 results');
```

`state.set({ status, firstLoad, empty, data, error, progress, lastUpdated })` computes derived flags (`isLoading`, `isBusy`, `isPending`) through the production `buildAsyncStateView` kernel. Emptiness is the `empty` flag you set, not derived from `data`.

## Transition sequences: `injectTransitionLog()`

Records settled values per effect flush (flush with `TestBed.tick()` or `fixture.detectChanges()` between steps so synchronous writes do not coalesce):

```typescript
const state = createAsyncStateMock();
const log = TestBed.runInInjectionContext(() => injectTransitionLog(state.status));
TestBed.tick();

state.set({ status: 'loading' });
TestBed.tick();
state.set({ status: 'success' });
TestBed.tick();

expect(log.values()).toEqual(['idle', 'loading', 'success']);
```

Outside an injection context, pass `injectTransitionLog(source, { injector })`.

## Loading timings

`minDwell` starts only after `showDelay` fires. Advance fake timers by `showDelay + minDwell + 1` (the `+ 1` flushes zero-delay timers scheduled during `provideCngxTesting()`):

```typescript
const { showDelay, minDwell } = TestBed.runInInjectionContext(injectLoadingConfig);

state.set({ status: 'loading' });
vi.advanceTimersByTime(showDelay + minDwell + 1);

state.set({ status: 'success' });
fixture.detectChanges();
```

Per-instance timings (`[showDelay]`, `[minDwell]`) are not in the config read; use the values you bound.

Do not combine `vi.useFakeTimers()` with `fixture.whenStable()` in specs that use `afterNextRender`: the fake-timer scheduler stalls and `whenStable()` resolves before the render callback fires. Drain with `TestBed.tick()` instead.

## Live-region capture & Vitest matchers

`CngxLiveAnnouncer` writes `16 ms` after `announce()`, and `MutationObserver` flushes one microtask later. Start capture after mounting and call `capture.stop()` in `afterEach`:

```typescript
// vitest setup: expect.extend(cngxAnnouncementMatchers);
const capture = createAnnouncementCapture();
TestBed.inject(CngxLiveAnnouncer).announce('Saved');
vi.advanceTimersByTime(16);
await Promise.resolve();

expect(capture).toHaveHeard('Saved');
expect(capture).toHaveHeardInOrder(['Saved']);
capture.stop();
```

`capture.heard()` filters `capture.entries()` through `resolveHeardAnnouncements` (`resolveUnheardReason(entry)` explains filtered entries):

|Recorded DOM write|Heard?|Unheard reason|
|-|-|-|
|Text mutation in an existing live region|yes|-|
|Text exposed when `aria-busy` clears|yes|-|
|`role="alert"` inserted already holding text|yes|-|
|Inside `hidden`, `aria-hidden="true"`, `inert`, or outside open `aria-modal="true"`|no|`'suppressed'`|
|Written while region or ancestor has `aria-busy="true"`|no|`'busy'`|
|`status` / `log` / `aria-live` inserted already holding text (e.g. success toast)|no|`'unreliable-insertion'`|

The rule cannot see layout hiding (`display: none`, `visibility: hidden`), shadow roots, a `<dialog>` opened with `showModal()` but without `aria-modal`, or which of two stacked modals is on top; check those in a real browser.

### Vitest vs. Jasmine

|Operation|Vitest|Jasmine|
|-|-|-|
|Advance clock|`vi.advanceTimersByTime(16)`|`jasmine.clock().tick(16)`|
|Assert heard|`expect(capture).toHaveHeard('Saved')`|`expect(capture.heard()).toContain('Saved')`|
|Teardown|`afterEach(() => capture.stop())`|`afterEach(() => capture.stop())`|

`provideCngxTesting()` does not pin motion, and without `matchMedia` jsdom resolves to full motion; add `provideMotion('reduced')` to test reduced motion. Either way `onTransitionDone` keeps its fallback timer (transition time plus 50 ms, so 50 ms under jsdom).
