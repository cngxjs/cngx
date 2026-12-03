# Select Shared Internals

Entry-private plumbing for the nine `@cngx/forms/select` composites. Everything under `shared/internal/` is consumed exclusively by sibling files inside `projects/forms/select` and is never re-exported from `public-api.ts`. Sheriff's `internal` encapsulation rule enforces this boundary at `npm run lint`; public extension primitives belong one level up in `shared/`.

## File map

| File / folder | Used by | Responsibility |
|-|-|-|
| `select-core.ts` | every composite | `createSelectCore` signal graph (option model, panel view, trigger ARIA, selection, commit state) |
| `input-host-handlers.ts` | typeahead, combobox, action-select, action-multi | Shared focus, blur (`clearOnBlur`), retry, and wrapper-click handlers |
| `button-trigger-handlers.ts` | single, multi, reorderable, tree, shell | Shared pointerdown, click, focus, and blur handlers over `open-on-focus-gesture.ts` |
| `commit-ledger.ts` / `commit-retry.ts` | commit handlers, reorderable, tree | Confirmed rollback baseline and kind-aware retry routing |
| `merged-commit-state.ts` | action-select, action-multi | Overlays quick-create state onto primary commit state |
| `option-label-formatter.ts` | typeahead, action-select | Unfocused input text (`displayWith` -> last resolved label -> `String(value)`) |
| `options-state-view.ts` | tree | Adapts tree `[state]` to the option-list state read by `createSelectCore` |
| `array-toggle.ts` | multi, combobox, reorderable, action-multi | Array toggle, clear-all dispatch, and active-descendant activation closures |
| `action-trigger-input.ts` | action-select, action-multi | Trigger-input keyboard and deferred `Enter` quick-create dispatch |
| `listbox-key-forward.ts` / `listbox-match.ts` | `<cngx-select-search>`, input variants | Key forwarding and `CngxSelectMatchFn` -> `ListboxMatchFn` adapter |
| `host-focus-within.ts` | every composite | Keeps `<cngx-form-field>` focused while focus stays inside the host or its panel |
| `select-sheet-wiring.ts` / `sheet-trigger.directive.ts` | every composite | Mobile sheet modality, close gating, keyboard hold on refocus, header host |
| `scoped-announcer.ts` | every composite | Routes announcements into the sheet live region while modal |
| `touch-floor.ts` | multi-value composites | `injectTouchFloorSignal()` tracking resolved `--cngx-target-min` |
| `chip-overflow.ts` / `chip-fit.ts` / `chip-fit-strip.directive.ts` | multi-value composites | `+N` overflow count and `'fit'` strip width measurement |
| `auto-recycler.directive.ts` | `panel/` | Mounts virtualized row windowing once flat lists cross the threshold |
| `panel/` | seven flat composites | `<cngx-select-panel>` flat/grouped option loop inside `cngxListbox` |
| `panel-shell/` | every composite | `<cngx-select-panel-shell>` outer chrome (`activeView` switch, errors, action slot) |
| `sheet-header/` | every composite | `<cngx-select-sheet-header>` mobile sheet title, search input, Done, and Close |
| `summary/` | five multi-value composites | `<cngx-select-summary>` single-line trigger summary under the touch floor |
| `reorder-list/` | reorderable | `<cngx-select-reorder-list>` touch-mode reorder list inside the panel |
