<!-- @aiGenerated Claude -->

# Signal Hook Selection

<aside class="cc-tldr">

Given a situation, pick the lowest-power signal primitive that fits.

</aside>

A 30-second lookup card for choosing the right Angular primitive in cngx. For full patterns, equality shapes, and anti-patterns, see [Signal-First Internals](signal-first-internals.html).

---

## Hook lookup

|Hook|Purpose|cngx use|Forbidden in|
|-|-|-|
|`signal(initial)`|Owned writable state.|Private backing state where the directive is the sole writer.|Any value a `computed()` could derive.|
|`computed(fn, { equal })`|Derive a value.|ARIA flags, view models, controlled+uncontrolled merges, equality-keyed lists.|Side effects, service calls, DOM writes.|
|`linkedSignal({ source, computation, equal })`|Writable state that resets or tracks transitions when `source` changes.|Status pairs (`{ current, previous }`), tab-visibility maps, auto-resetting `expanded` state.|Plain derivation (use `computed`). Effects that both read and write it.|
|`effect(fn, { onCleanup })`|Imperative side effect leaving the reactive graph.|DOM focus, transition bridges, listener setup + teardown, wall-clock probes (`createLatencyProbe`).|`ngOnInit` (`NG0203`), state mirroring, unwrapped service calls.|
|`afterNextRender(fn)`|One-shot post-binding callback outside the reactive graph.|Dev-mode binding checks, post-mount gates once `contentChildren` resolve.|Anywhere that must re-fire on input changes.|
|`afterRender(fn)` / `afterRenderEffect(fn)`|Post-layout DOM read/write.|Geometry sync and host measurements that depend on browser layout.|Unguarded hot paths (fires every render).|

Supporting primitives:

- `untracked(fn)` - read signals or call services inside `effect()` without subscribing to their internal signal reads. See [Untracked](signal-first-internals.html#untracked).
- `model<T>()` - two-way bindable state (`[(value)]`) where the consumer owns the value, plus bridge-writable state mirrors. See [`model<T>()` for two-way bindable atoms](signal-first-internals.html#modellttgt-for-two-way-bindable-atoms).

---

## Decision tree

1. **Consumer passes it in?**
   - One-way -> `input<T>()`. (If the directive falls back to DI like `CNGX_STATEFUL`, keep it optional - see [Bridge inputs](signal-first-internals.html#inputrequiredlttgt-only-when-the-consumer-must-provide).)
   - Two-way (`[(x)]`) -> `model<T>()`.
   - Directive manages its own state unless the consumer binds an override -> private `signal()` + `computed(() => input() ?? state())`. See [Controlled vs uncontrolled](signal-first-internals.html#controlled-vs-uncontrolled).
2. **Derived from existing signals?**
   - Pure formula -> `computed()` (always pass `equal` when returning arrays or object literals; see [Equality functions](signal-first-internals.html#equality-functions)).
   - Needs previous value or writable override between source changes -> `linkedSignal()` with structural `equal`. See [linkedSignal](signal-first-internals.html#linkedsignal).
3. **Side effect outside the signal graph?**
   - Runs whenever dependencies change -> `effect()` in constructor/field init, service calls wrapped in `untracked()`, listeners torn down via `onCleanup`. See [Effect rules](signal-first-internals.html#effect-rules).
   - Runs once after first render -> `afterNextRender()`.
   - Measures layout after render -> `afterRenderEffect()` (guarded).

<aside class="cc-tip">

**Tip.** Always pick the lowest primitive on the list. Almost every "I need an `effect()` to update a signal" is actually a `computed()` or `linkedSignal()`.

</aside>

---

## Render-hook notes (`afterNextRender` vs `afterRenderEffect`)

`signal()`, `computed()`, `linkedSignal()`, `effect()`, `untracked()`, and `model()` are covered in depth in [Signal-First Internals](signal-first-internals.html). The two render hooks sit outside the core signal quartet:

- **`afterNextRender()`** runs once after the first render and leaves zero live nodes in the reactive graph. cngx uses it for one-shot dev-mode contract checks (`projects/ui/feedback/toast/toast-on.directive.ts`) and post-mount content gates (`projects/common/interactive/listbox/listbox.directive.ts`).
- **`afterRenderEffect()`** re-runs in the post-render phase whenever the signals it reads change. cngx reserves it for host measurements that must follow layout (`projects/forms/field/bind-field.directive.ts`, `projects/common/display/badge/badge.directive.ts`).

---

## Test-mode caveats

- **Flush effects explicitly:** After mutating a signal in a spec, call `TestBed.flushEffects()` (or `TestBed.tick()`) before asserting DOM or side effects.
- **Avoid pairing `vi.useFakeTimers()` with `fixture.whenStable()`** in specs whose components register `afterNextRender`: fake timers stall `whenStable()` before the render callback drains. Prefer `TestBed.tick()` / `TestBed.flushEffects()` instead. See [Testing](testing.html) for `@cngx/core/testing` helpers.
