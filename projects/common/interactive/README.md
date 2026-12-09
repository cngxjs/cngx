# @cngx/common/interactive

Click, gesture, navigation, speech, and async action directives, plus the listbox, menu and reorder primitives.

## CngxAsyncClick

Async click handler with loading state, `aria-disabled` while pending, and success/error feedback.
Place on any clickable element. Executes the provided async action on click,
tracks pending/succeeded/failed state, sets `aria-disabled` during execution, and resets
feedback after a configurable duration.

```html
<button [cngxAsyncClick]="saveAction" #ac="cngxAsyncClick">
  @if (ac.pending()) { Saving... }
  @else if (ac.succeeded()) { Saved! }
  @else if (ac.failed()) { Failed }
  @else { Save }
</button>
```

### State Producer

`CngxAsyncClick` exposes a `state: CngxAsyncState<unknown>` property that plugs
directly into the cngx feedback system. Any component that accepts `[state]` can
be wired to it:

```html
<button [cngxAsyncClick]="save" #btn="cngxAsyncClick">Save</button>

<!-- Wire to toast -->
<div [cngxToastOn]="btn.state" toastSuccess="Saved" toastError="Failed"></div>

<!-- Wire to alert -->
<cngx-alert [state]="btn.state" severity="error" title="Save failed" />
```

Because `CngxAsyncClick` is a mutation trigger (not a data query), several
state fields have fixed values:

| Field | Value | Reason |
|-|-|-|
| `data` | always `undefined` | Mutations don't produce visible data |
| `isFirstLoad` | always `false` | Mutations never show skeleton |
| `isEmpty` | always `true` | No data payload |
| `progress` | always `undefined` | No progress tracking |
| `lastUpdated` | set on success | Persists across feedback resets |

### Types

```typescript
type AsyncAction = (signal?: AbortSignal) => Promise<unknown> | Observable<unknown>;
type AsyncStatus = 'idle' | 'loading' | 'pending' | 'refreshing' | 'success' | 'error';
```

## CngxPressable

Instant press feedback via CSS class on `pointerdown`. Click feedback fires too late - press feedback is immediate (0ms latency). The class is removed on `pointerup` with an optional delay to prevent a visual flash on quick taps.

The directive only toggles the `cngx-pressed` class. All visual treatment (scale, opacity, color) is the consumer's CSS.

```html
<button cngxPressable>Click me</button>
```

```css
.cngx-pressed { transform: scale(0.97); }
```

## CngxLongPress

Detects long-press gestures via Pointer Events. Fires after the pointer is held for the threshold duration without moving beyond a distance limit. Cancels on scroll (prevents accidental triggers).

```html
<div cngxLongPress (longPressed)="showContextMenu($event)"
     #lp="cngxLongPress" [class.holding]="lp.longPressing()">
  Long press me
</div>
```

### Notes

- Pointer events on `document` for up/move - captures gestures that drift outside the element.
- Cancels on: `pointerup`, `pointercancel`, `pointerleave`, or movement > `moveThreshold` px.
- Uses `Math.hypot` for Euclidean distance (diagonal movement measured correctly).

## CngxKeyboardShortcut

Declarative keyboard shortcut handler. No global event listener service - each directive manages its own subscription, cleaned up via `takeUntilDestroyed`.

Supports `mod` as a platform-aware modifier (`Meta` on macOS, `Ctrl` elsewhere). Uses `parseKeyCombo` and `matchesKeyCombo` from `@cngx/core/utils`.

```html
<button [cngxKeyboardShortcut]="'mod+s'" (shortcutTriggered)="save()">
  Save
</button>
```

### Notes

- `global` scope ignores events from `<input>`, `<textarea>`, `<select>`, and `contenteditable` elements.
- `self` scope only fires when the host element (or a descendant) has focus.
- `preventDefault()` is called on matching events.
- Combo string is memoised - re-parsed only when the input changes.

## createRetry

Wraps an `AsyncAction` with automatic retry logic. Returns `[action, retryState]`.
The wrapped action retries on failure with configurable delay and backoff.
The former `withRetry` name is a deprecated alias and is removed at the v1.0 cut.

```typescript
const [saveWithRetry, retryState] = createRetry(
  () => this.http.post('/api/save', data),
  { maxAttempts: 3, delay: 1000, backoff: 'exponential' }
);
```

```html
<button [cngxAsyncClick]="saveWithRetry" #btn="cngxAsyncClick">
  @if (retryState.retrying()) {
    Retry {{ retryState.attempt() }}/{{ retryState.maxAttempts() }}...
  } @else {
    Save
  }
</button>

<!-- Bind retry state to toast -->
<ng-container [cngxToastOn]="retryState.state"
  toastSuccess="Saved" toastError="All retries failed" />
```

### RetryConfig

| Option | Type | Default | Description |
|-|-|-|-|
| `maxAttempts` | `number` | `3` | Maximum attempts (including first) |
| `delay` | `number` | `1000` | Base delay in ms between retries |
| `backoff` | `'linear' \| 'exponential'` | `'exponential'` | Delay growth strategy |

### RetryState

| Signal | Type | Description |
|-|-|-|
| `attempt` | `number` | Current attempt (1-based, `0` before first) |
| `maxAttempts` | `number` | Total attempts allowed |
| `retrying` | `boolean` | `true` during delay between retries |
| `exhausted` | `boolean` | `true` when all attempts failed |
| `lastError` | `unknown` | Error from last failed attempt |
| `state` | `CngxAsyncState<unknown>` | Full async state view for feedback system |

### State Mapping

| Phase | AsyncStatus |
|-|-|
| Before first call | `'idle'` |
| Attempt running | `'pending'` |
| Delay between retries | `'pending'` (retrying phase included) |
| Success | `'success'` |
| All attempts exhausted | `'error'` |

`reset()` clears all state back to `'idle'`.

## createOptimistic

Creates an optimistic update function for a signal. Sets the value immediately,
then confirms via an async action. On failure, rolls back to the value the signal held
before the apply.
The former `optimistic` name is a deprecated alias and is removed at the v1.0 cut.

```typescript
readonly name = signal('Alice');
private readonly nameUpdate = createOptimistic(
  this.name,
  (value) => this.http.put<string>('/api/name', { name: value }),
  inject(DestroyRef),
);
protected readonly updateName = this.nameUpdate[0];
protected readonly nameState = this.nameUpdate[1];
```

```html
<input [value]="name()" (change)="updateName($any($event.target).value)" />

<!-- Bind optimistic state to toast -->
<ng-container [cngxToastOn]="nameState.state" toastError="Update failed" />
@if (nameState.rolledBack()) { <span>Reverted</span> }
```

### OptimisticState

| Signal | Type | Description |
|-|-|-|
| `rolledBack` | `boolean` | Whether a rollback occurred |
| `error` | `unknown` | Error from last failed action |
| `state` | `CngxAsyncState<unknown>` | Full async state view for feedback system |

### State Mapping

| Phase | AsyncStatus |
|-|-|
| Before first call | `'idle'` |
| Observable in flight | `'pending'` |
| Server confirmed | `'success'` |
| Rollback | `'error'` |

### Notes

- Rapid successive calls cancel the previous in-flight Observable. Rollback returns
  to the value held before the first unconfirmed apply, never a stale optimistic value.
- An Observable that completes without a value confirms the applied value (`'success'`).
- The optional third argument `destroyRef` binds the lifetime: on destroy the in-flight
  Observable is unsubscribed and later applies do nothing. Without it the subscription
  is unmanaged: a run still in flight after the component is destroyed keeps its
  subscription, and a late emission writes the signal.

## CngxSlider / CngxRangeSlider

Single-thumb and two-thumb sliders with the APG keyboard and pointer drag, plus the headless `[cngxSliderTrack]`, `[cngxRangeSliderTrack]` and `[cngxSliderThumb]` brains for your own skin. See [slider/README.md](slider/README.md).

## Chips

`CngxChip` (`@cngx/common/display`) paints the pill; the interactive chips add the behaviour on top of it. Pick `CngxChipGroup` for exactly one value and `CngxMultiChipGroup` for independent toggles: both are `role="listbox"` with roving focus, and their projected chips take `cngxChipInGroup`. A single toggle chip outside any group takes `cngxChipInteraction`. `CngxChipInput` turns a native `<input>` into a tag input; the consumer owns the chip list. See [chip-group](chip-group/README.md), [multi-chip-group](multi-chip-group/README.md), [chip-in-group](chip-in-group/README.md), [chip-interaction](chip-interaction/README.md) and [chip-input](chip-input/README.md).

## Listbox

`CngxListbox` is the option list the select family in `@cngx/forms/select` is built on: single or multi selection over `CngxOption` rows, `aria-activedescendant` navigation and typeahead. `CngxListboxSearch` filters it through `[cngxSearchRef]`, and `CngxListboxTrigger` pairs a button or input with a listbox in a `CngxPopover`. Reach for it when a composite select would be overkill. See [listbox/README.md](listbox/README.md).

## Menu

`CngxMenu` is the WAI-ARIA `role="menu"` primitive: action, checkbox and radio items, groups, separators and submenus. `CngxMenuTrigger` opens it as a dropdown from a button, `CngxContextMenuTrigger` at the pointer on right-click or at the host centre on `Shift+F10`; both route activation, move focus through the submenu chain and close on the shared dismissal sources. See [menu/README.md](menu/README.md).

## Reorder

`CngxReorder` turns a flat container into a reorderable list by pointer drag and modifier + arrow keys, and only emits `reordered`; the consumer commits the move. `createChipStripRoving` is the roving-focus controller for a chip strip next to it. See [reorder/README.md](reorder/README.md).

## CngxAccordion / CngxAccordionPanel

A coordinating accordion over the existing expansion and roving atoms. `CngxAccordion`
owns one open-set signal and arbitrates single- vs multi-open (`[multi]`); each
`CngxAccordionPanel` header is a button that toggles its `panelId` and derives
`aria-expanded` from that one signal - no panel-owned state, no sibling syncing. The
container pins `CngxRovingTabindex` to the vertical axis for arrow-key header navigation,
so the header buttons must be direct children of the `cngxAccordion` element. Default
chrome ships as Track-B CSS in `@cngx/themes/cngx.css` and is switched on by the classes
`cngx-accordion`, `cngx-accordion__header` and `cngx-accordion__region`, not by the
directives.

```html
<div cngxAccordion class="cngx-accordion" #acc="cngxAccordion" [multi]="false">
  <button cngxAccordionPanel class="cngx-accordion__header" panelId="a" controls="region-a">Section A</button>
  <div role="region" id="region-a" class="cngx-accordion__region" [hidden]="!acc.isOpen('a')">…</div>
  <button cngxAccordionPanel class="cngx-accordion__header" panelId="b" controls="region-b">Section B</button>
  <div role="region" id="region-b" class="cngx-accordion__region" [hidden]="!acc.isOpen('b')">…</div>
</div>
```

`aria-multiselectable` reflects `[multi]`; `CNGX_ACCORDION` is the token panels inject to
reach the coordinator.

## CngxBreadcrumb / CngxBreadcrumbItem / CngxBreadcrumbSeparator

A linear breadcrumb over a `<nav>` landmark. `CngxBreadcrumb` names the landmark and, when
the trail exceeds `[maxVisible]`, derives which middle crumbs collapse (keeping the first
and the last `maxVisible - 1`) and exposes them via `collapsedItems()` / `hasCollapsed()`.
`CngxBreadcrumbItem` marks the terminal crumb `aria-current="page"` from its position - the
terminal crumb may be a `<span>` or an `<a [attr.href]="null">`, both derive it identically;
`CngxBreadcrumbSeparator` marks glyphs `aria-hidden`. Default chrome ships as Track-B CSS
in `@cngx/themes/cngx.css`.

```html
<nav cngxBreadcrumb [maxVisible]="4" #bc="cngxBreadcrumb">
  <ol>
    <li><a cngxBreadcrumbItem href="/">Home</a></li>
    <li cngxBreadcrumbSeparator>/</li>
    <li><span cngxBreadcrumbItem>Current page</span></li>
  </ol>
</nav>
```

Render the collapsed crumbs in an ellipsis `CngxMenu` (drive it from `bc.hasCollapsed()`),
and truncate long labels with `CngxTruncate`.

The collapse rule is a swappable DI factory. `createBreadcrumbCollapse()` is the default
(keep the first crumb + the last `maxVisible - 1`); override
`CNGX_BREADCRUMB_COLLAPSE_STRATEGY` in `providers` (app-wide) or `viewProviders` (per `<nav>`)
to change which indices fold - width-aware, keep-first-N, mobile parent-only - without
forking. The strategy is a pure `(total, maxVisible) => ReadonlySet<number>`.

```ts
@Component({
  viewProviders: [{
    provide: CNGX_BREADCRUMB_COLLAPSE_STRATEGY,
    useValue: (total, maxVisible) => keepFirstTwoAndLastTwo(total, maxVisible),
  }],
})
```

## Async-state discovery in groups

The six group components (`CngxCheckboxGroup`, `CngxRadioGroup`, `CngxChipGroup`,
`CngxMultiChipGroup`, `CngxButtonToggleGroup`, `CngxButtonMultiToggleGroup`) resolve
their async state from the `[state]` input first and fall back to the nearest
`CNGX_STATEFUL` producer in the injector tree. A group nested inside any producer
inherits its busy signalling silently - no wiring needed. Bind `[state]` explicitly
to override the discovered producer.

## Other Exports

`CngxClickOutside`, `CngxDisclosure`, `CngxNavLink`, `CngxNavLabel`, `CngxNavBadge`,
`CngxNavGroup`, `CngxNavGroupRegistry`, `CngxSearch`, `CngxSpeak`, `CngxSwipeDismiss`,
`CngxHoverable`, `CNGX_NAV_CONFIG`, `provideNavConfig`, `injectNavConfig`

Button toggles (`CngxButtonToggle`, `CngxButtonToggleGroup`, `CngxButtonMultiToggleGroup`): see [button-toggle/README.md](button-toggle/README.md).
