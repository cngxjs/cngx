# Select Shared Internals

Entry-private plumbing for the nine `@cngx/forms/select` composites. Everything under `shared/internal/` is consumed exclusively by sibling files inside `projects/forms/select` and is never re-exported from `public-api.ts`. Sheriff's `internal` encapsulation rule enforces this boundary at `npm run lint`; public extension primitives belong one level up in `shared/`.

## File map

| File / folder | Used by | Responsibility |
|-|-|-|
| `select-core.ts` | every composite | `createSelectCore` signal graph (option model, panel view, trigger ARIA, selection, commit state) |
| `resolve-config.ts` | every composite, `<cngx-select-search>`, summary | `resolveSelectConfig()` merge with defaults, chip-cap coercion, effective search matcher |
| `resolve-labels.ts` | `select-core.ts`, `resolve-config.ts`, `shared/panel-host.ts`, `shared/sheet-header-host.ts` | `resolveSelectLabels()`: lazy, locale-aware copy signals from the active language pack |
| `resolve-template.ts` | `shared/template-registry.ts`, single, tree, shell | `injectResolvedTemplate` three-stage cascade (instance directive -> config -> `null`) |
| `compare.ts` | every composite, commit handlers, renderers | `sameArrayContents`, `isEmptyScalar`, and `coerceScalarFromField` for form-field values |
| `commit-action.runtime.ts` | `shared/commit-controller.token.ts` | `runCommitAction` invoking a commit action and routing sync, Promise, or Observable outcomes |
| `input-host-handlers.ts` | typeahead, combobox, action-select, action-multi | Shared focus, blur (`clearOnBlur`), retry, and wrapper-click handlers |
| `button-trigger-handlers.ts` / `open-on-focus-gesture.ts` | single, multi, reorderable, tree, shell | Shared pointerdown, click, focus, and blur handlers with open-on-focus gesture gating |
| `page-jump-handler.ts` | single, multi, reorderable, typeahead, combobox, shell, `action-trigger-input.ts` | `PageUp` / `PageDown` jump resolution against the full flat list; key handler for input variants |
| `commit-ledger.ts` / `commit-retry.ts` | commit handlers, `select-core.ts`, reorderable, tree | Confirmed rollback baseline and kind-aware retry routing |
| `merged-commit-state.ts` | action-select, action-multi | Overlays quick-create state onto primary commit state |
| `option-label-formatter.ts` | typeahead, action-select | Unfocused input text (`displayWith` -> last resolved label -> `String(value)`) |
| `options-state-view.ts` | tree | Adapts tree `[state]` to the option-list state read by `createSelectCore` |
| `array-toggle.ts` | multi, combobox, reorderable, action-multi | Array toggle, clear-all dispatch, and active-descendant activation closures |
| `action-trigger-input.ts` | action-select, action-multi | Trigger-input keyboard and deferred `Enter` quick-create dispatch |
| `listbox-key-forward.ts` | `<cngx-select-search>`, `sheet-header/` | Forwards navigation keys from a search input to the listbox |
| `listbox-match.ts` | typeahead, combobox, action-select, action-multi | `CngxSelectMatchFn` -> `ListboxMatchFn` adapter |
| `host-focus-within.ts` | every composite | Keeps `<cngx-form-field>` focused while focus stays inside the host or its panel |
| `select-sheet-wiring.ts` | every composite | Mobile sheet modality, close gating, keyboard hold on refocus |
| `sheet-trigger.directive.ts` | typeahead, combobox, action-select, action-multi, shell | Capture-phase trigger keydown/focus forwarding so the sheet wiring knows which input opened the panel |
| `scoped-announcer.ts` | every composite | Routes announcements into the sheet live region while modal |
| `touch-floor.ts` | five multi-value composites | `injectTouchFloorSignal()` tracking resolved `--cngx-target-min` |
| `chip-overflow.ts` / `chip-fit.ts` | `summary/` (both), `chip-fit-strip.directive.ts` (`chip-fit.ts` only) | `+N` overflow count and `'fit'` strip width measurement |
| `chip-fit-strip.directive.ts` | multi, combobox, action-multi | Binds `'fit'` measurement to the trigger chip strip |
| `setup-virtualization.ts` | seven flat composites, shell | Renderer cascade (consumer -> config -> identity), `virtualItemCount`, `scrollToIndex` bridge |
| `auto-virtualize.ts` | `shared/panel-host.ts`, `setup-virtualization.ts` | `createAutoPanelRenderer`: config-driven renderer plus the auto recycler handle |
| `auto-recycler.directive.ts` | `panel/` | Mounts virtualized row windowing once flat lists cross the threshold |
| `panel/` | seven flat composites | `<cngx-select-panel>` flat/grouped option loop inside `cngxListbox` |
| `panel-shell/` | every composite (tree via `<cngx-tree-select-panel>`) | `<cngx-select-panel-shell>` outer chrome (`activeView` switch, errors, action slot) |
| `sheet-header/` | every composite | `<cngx-select-sheet-header>` mobile sheet title, search input, Done, and Close |
| `summary/` | five multi-value composites | `<cngx-select-summary>` single-line trigger summary under the touch floor |
| `reorder-list/` | reorderable | `<cngx-select-reorder-list>` touch-mode reorder list inside the panel |
