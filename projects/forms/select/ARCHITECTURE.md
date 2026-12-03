# `@cngx/forms/select` - Architecture

Internal architecture and contributor guide for the nine-composite `@cngx/forms/select` family (eight data-driven variants plus `<cngx-select-shell>`). For consumer usage, configuration, and public extension tokens, see [`README.md`](./README.md) and [`shared/README.md`](./shared/README.md); for the private file inventory under `shared/internal/`, see [`shared/internal/README.md`](./shared/internal/README.md).

## Mission statement

The select family implements nine focused components against the three cngx engineering pillars:

1. **Derive over manage:** Every ARIA attribute, panel view, and selection flag is a `computed()` derived from a single signal source of truth.
2. **Communication is architecture:** Visual DOM state, reactive ARIA attributes, and `CngxSelectAnnouncer` live-region announcements update from the same signal graph.
3. **Composition over configuration:** Nine purpose-built composites replace a flag soup monolith; 18 DI factory tokens and 28+ template slots allow behaviour and markup overrides without forking.

## The nine composites

| Component | Value shape | Trigger | Panel body | ARIA pattern |
|-|-|-|-|-|
| `CngxSelect` | `T \| undefined` | `<div role="combobox">` | `<cngx-select-panel>` | combobox + listbox |
| `CngxMultiSelect` | `T[]` | `<div role="combobox">` + chips | `<cngx-select-panel>` | combobox + listbox |
| `CngxCombobox` | `T[]` | `<input role="combobox">` + chips | `<cngx-select-panel>` (filtered) | combobox + listbox |
| `CngxTypeahead` | `T \| undefined` | `<input role="combobox">` | `<cngx-select-panel>` (filtered) | combobox + listbox |
| `CngxTreeSelect` | `T[]` | `<div role="combobox">` + chips | `<cngx-tree-select-panel>` | combobox + tree |
| `CngxReorderableMultiSelect` | `T[]` (ordered) | `<div role="combobox">` + sortable chips | `<cngx-select-panel>` + touch reorder list | combobox + listbox |
| `CngxActionSelect` | `T \| undefined` | `<input role="combobox">` | `<cngx-select-panel>` + action slot | combobox + listbox |
| `CngxActionMultiSelect` | `T[]` | `<input role="combobox">` + chips | `<cngx-select-panel>` + action slot | combobox + listbox |
| `CngxSelectShell` | `T \| undefined` | `<div role="combobox">` | projected `<cngx-option>` DOM | combobox + listbox |

## Layer composition

```mermaid
graph TD
  subgraph L3["Level 3 - @cngx/forms/select"]
    Variants["9 Select Composites"]
    Shared["shared/ + shared/internal/"]
    Variants --> Shared
  end

  subgraph L2["Level 2 - @cngx/common"]
    A11y["a11y (ActiveDescendant, FocusTrap)"]
    Interactive["interactive (Listbox, Option, TreeController, HierarchicalNav, Reorder)"]
    Popover["popover (Popover, PopoverTrigger, PopoverSheet)"]
    Display["display (Chip, CheckboxIndicator, RadioIndicator)"]
    Data["data (AsyncState, Recycler)"]
  end

  subgraph L1["Level 1 - @cngx/core"]
    Core["utils + tokens + i18n"]
  end

  subgraph L0["Level 0 - @cngx/utils"]
    Utils["tree + icon SVGs"]
  end

  Shared --> A11y
  Shared --> Interactive
  Shared --> Popover
  Shared --> Display
  Shared --> Data
  Shared --> Core
  Interactive --> Core
  Interactive --> Utils
```

## Pick-your-select decision guide

```mermaid
flowchart TD
  Start[I need a select] --> Q0{Options projected in template DOM?}
  Q0 -->|Yes| Shell[CngxSelectShell]
  Q0 -->|No, data array| Q1{Single value or many?}
  Q1 -->|Single| Q2{Inline input or button trigger?}
  Q1 -->|Array| Q3{Hierarchical tree?}

  Q2 -->|Button| CngxSelect[CngxSelect]
  Q2 -->|Input + autocomplete| Q4{Inline create / action workflow?}
  Q4 -->|No| CngxTypeahead[CngxTypeahead]
  Q4 -->|Yes| CngxActionSelect[CngxActionSelect]

  Q3 -->|Yes| CngxTreeSelect[CngxTreeSelect]
  Q3 -->|No| Q5{Inline input or button trigger?}
  Q5 -->|Button| Q6{Reorderable chips?}
  Q5 -->|Input + filter| Q7{Inline create / action workflow?}

  Q6 -->|No| CngxMultiSelect[CngxMultiSelect]
  Q6 -->|Yes| CngxReorderableMultiSelect[CngxReorderableMultiSelect]
  Q7 -->|No| CngxCombobox[CngxCombobox]
  Q7 -->|Yes| CngxActionMultiSelect[CngxActionMultiSelect]
```

## Shared infrastructure

### Core factory `createSelectCore`

Every variant instantiates `createSelectCore<T, TCommit>(deps, announcerInputs)` in a field initialiser (`shared/internal/select-core.ts`).

```mermaid
graph LR
  Inputs["Inputs (label, options, value, state, commitAction, compareWith)"] --> Core[createSelectCore]
  Core --> Options["Option model (effectiveOptions, flatOptions, valueToOptionMap)"]
  Core --> Panel["Panel view (activeView, skeletonIndices, panelClassList, panelWidthCss)"]
  Core --> Aria["Trigger ARIA (resolvedId, triggerAria, describedBy, writeBlocked)"]
  Core --> Selection["Selection (isSelected, isIndeterminate, resolvedSelectionIndicatorVariant)"]
  Core --> Commit["Commit (commitController, commitState, isCommitting, togglingOption)"]
  Core --> Annc["Announcer hook"]
```

What stays inside each variant `@Component` body:
- Trigger template markup (`div[role="combobox"]` vs `input[role="combobox"]` + optional chip strip).
- Value-shape adapter (`value` scalar vs `values` array, tree toggle/cascade, reorder moves).
- Variant-specific outputs (`selectionChange`, `optionToggled`, `cleared`, `reordered`, `created`).

### DI factory tokens (18)

The 18 tokens cover commit handling, commit-error announcing, display binding, trigger focus, search effects, dismissal, panel lifecycle, template resolution, panel rendering, projected options, chip removal, the local items buffer, the action bridge, and flat navigation. All are `providedIn: 'root'`; the full table lives in [`shared/README.md`](./shared/README.md#di-factory-tokens). Multi-mode membership additionally delegates to `CNGX_SELECTION_CONTROLLER_FACTORY` from `@cngx/core/utils`.

## Template slot system

Variants declare their `contentChild(...)` queries inline as class fields (required by Angular AOT rule NG8110) and pass them to `createTemplateRegistry({...})`. Each shared slot resolves via `injectResolvedTemplate`:

`Instance contentChild -> CNGX_SELECT_CONFIG.templates.<key> -> null (built-in fallback)`

- **Action slot:** `*cngxSelectAction` receives `{ $implicit, searchTerm, commit, close, isPending, dirty, setDirty, retry, error, hasError, value }`. Only `CngxActionSelect` and `CngxActionMultiSelect` query the slot. Every other variant passes `NO_TEMPLATE` (`shared/template-registry.ts`), so an app-wide `templates.action` never renders in their panels.
- **Retry button:** `*cngxSelectRetryButton` receives `{ retry, error, disabled, label }`; `disabled` turns `true` on the commit-error surface while a retried commit is in flight so custom buttons can set `aria-disabled`.
- **Default glyphs:** Clear, caret, twisty, and reorder-list icons render SVGs from `@cngx/utils` via `svg[cngxIconSvg]`. Precedence: slot directive (`*cngxSelectCaret` / `*cngxSelectClearButton`) -> glyph input (`[caretGlyph]` / `[clearGlyph]`) -> default SVG icon.

## Configuration cascade

`provideCngxSelect(...features)` and `provideCngxSelectAt(...features)` inspect the hidden `_target` discriminator (`'select' | 'action' | 'reorderable'`) on each `with*` feature and dispatch to `provideSelectConfig`, `provideActionSelectConfig`, or `provideReorderableSelectConfig`. `*At` providers merge onto their parent scope via `skipSelf`.

Resolution order: **per-instance input -> `provideCngxSelectAt` -> `provideCngxSelect` -> `provideCngxI18n(withPack(...))` (copy keys) -> `CNGX_SELECT_DEFAULTS` / `CNGX_SELECT_LANGUAGE_EN`**.

## Async state machine

`[state]` drives `activeView()` via `resolveAsyncView()` from `@cngx/common/data`:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> loading: state.set('loading')
  loading --> success: state.setSuccess(options)
  loading --> error: state.setError(err)
  success --> refreshing: state.set('refreshing')
  refreshing --> success: state.setSuccess(...)
  refreshing --> contentPlusError: state.setError(err) [stale data]
  contentPlusError --> success: state.setSuccess(...)
  error --> loading: handleRetry()
```

`activeView()` resolves to `'skeleton' | 'content' | 'empty' | 'none' | 'error' | 'content+error'`, rendered by `CngxSelectPanelShell`.

## Commit-action lifecycle

- **Commit ledger:** `shared/internal/commit-ledger.ts` tracks `{ kind, intended, previous }` per controller (`'select' | 'toggle' | 'clear' | 'reorder' | 'tree'`). Superseding commits increment `commitId` (stale callbacks no-op) and roll back to the last confirmed baseline (`createCommitBaseline`), never to an unconfirmed optimistic write.
- **Retry router:** Routes Retry clicks to whichever handler (`scalar`, `array`, `reorder`, `create`, `tree`) initiated the failed commit.
- **Empty completion guard:** An `Observable` returned by `commitAction` that completes without emitting fails with `CNGX2025`; a `quickCreateAction` resolving `undefined` fails with `CNGX2027`.
- **Error surfaces:** `commitErrorDisplay` selects `'banner'` (`*cngxSelectCommitError` or alert banner), `'inline'` (per-row `*cngxSelectOptionError` + assertive live announce), or `'none'` (delegate to `[cngxToastOn]` / `[cngxBannerOn]` via `CNGX_STATEFUL`).

## A11y model

- **Trigger element:** Chip-bearing and button variants use `<div role="combobox">` because WAI-ARIA 1.2 forbids interactive chip-remove `<button>` children inside a `<button>`. Input-led variants use `<input role="combobox" aria-autocomplete="list">`.
- **Two typing timers:** `typeaheadDebounceInterval` buffers closed-trigger keystrokes on button triggers; `searchDebounceMs` debounces `CngxSearch` / `CngxListboxSearch` input updates (`flush()` on `Enter`, `cancel()` on close).
- **Popup ARIA:** `aria-expanded`, `aria-haspopup`, and `aria-controls` have one writer, `CngxPopoverTrigger`. Composites bind `[haspopup]="sheetWiring.triggerHaspopup()"` and `[controls]="sheetWiring.triggerControls()"`. While anchored, `haspopup` is the popup role and `controls` the listbox or tree id; while modal, `haspopup` is `'dialog'` and `controls` is `null`, so `CngxPopoverTrigger` points at the sheet itself. Never set these attributes with `[attr.*]` on the trigger.
- **Readonly gate:** `writeBlocked = disabled() || readonly()` blocks every mutation and hides clear/remove buttons while leaving panel open and keyboard navigation active.
- **Focus invariants:** `(focusin)` / `(focusout)` across the whole host (including its internal `cngxPopover`) drive field focus and `touched`. Option `mousedown` is cancelled so pointer picks keep DOM focus on the combobox trigger; buttons that vanish on click (clear, chip remove, retry) refocus the owner first so focus never drops to `document.body`.

## Forms integration

Every variant provides `CNGX_FORM_FIELD_CONTROL` and syncs its `value` / `values` `model()` with `CngxFormFieldPresenter` via `createFieldSync` (`model <-> field.value()`, guarded by `valueEquals` and gated by `CNGX_SELECT_DISABLE_FIELD_SYNC` for composite controls like `CngxFilterBuilderFormFieldControl`). Reactive Forms connect through `adaptFormControl(ctrl, name, destroyRef)` from `@cngx/forms/field`.

### Why the select family has no ControlValueAccessor

`ControlValueAccessor` is imperative by construction: `writeValue` -> `registerOnChange` -> `registerOnTouched` callbacks sit outside the Signal graph and duplicate synchronization boilerplate on every control. Select composites hold a single reactive source of truth - their `value` or `values` `model()` - and bridge to `<cngx-form-field>` through `CNGX_FORM_FIELD_CONTROL` and `createFieldSync`, so value, disabled, readonly, focused, and error states all derive in one `computed()` graph. No select composite implements `ControlValueAccessor`; the only CVA in cngx is the `CngxFormBridge` directive. Foreign CVA widgets integrate via `[cngxBindField]`; Reactive Forms controls adapt via `adaptFormControl`.

## Panel-shell + panel split

`CngxSelectPanelShell` wraps `<div cngxListbox>` on flat variants and the shell variant. On `CngxTreeSelect` the nesting flips: `<cngx-tree-select-panel>` renders the shell itself and projects its `role="tree"` element into it. Either way loading, empty, error, refresh, and `*cngxSelectAction` regions stay siblings of the ARIA `listbox` / `tree`, never descendants:

```mermaid
graph TD
  Variant[Variant component] -->|provides| HOST[CNGX_SELECT_PANEL_HOST + CNGX_SELECT_PANEL_VIEW_HOST]
  Variant -->|renders| Popover["&lt;div cngxPopover&gt;"]
  Popover --> Header["&lt;cngx-select-sheet-header&gt;"]
  Popover -->|flat + shell variants| Shell["&lt;cngx-select-panel-shell&gt; (activeView + chrome)"]
  Shell -->|flat variants| Listbox["&lt;div cngxListbox&gt;"]
  Listbox --> FlatPanel["&lt;cngx-select-panel&gt; (option loop)"]
  Shell -->|shell variant| Projected["&lt;div cngxListbox&gt; (&lt;ng-content&gt;)"]
  Popover -->|tree variant| TreePanel["&lt;cngx-tree-select-panel&gt;"]
  TreePanel --> TreeShell["&lt;cngx-select-panel-shell&gt;"]
  TreeShell --> Tree["&lt;div role='tree'&gt;"]
```

`core.createPanelHost(extras)` (or `core.createPanelViewHost(extras)` on `CngxTreeSelect`) merges core-owned panel keys with the variant's remaining `extras`, provided via `useFactory: () => inject(Variant).panelHost`. Shared trigger handlers live in `createButtonTriggerHandlers` and `createInputHostHandlers` (`shared/internal/`).

## Mobile sheet

- **Modality cascade:** `[presentation]` -> `CNGX_SELECT_CONFIG.mobileSheet` (`withMobileSheet('off')` -> `'anchored'`) -> `'auto'` (`sheet` for button triggers, `fullscreen` for input-led variants and shells with `<cngx-select-search>`), evaluated purely in CSS (`cngx-popover-sheet.css`) via `[cngxPopoverSheet]`.
- **Single close funnel:** `[closeOnRequest]="false"` routes swipe-down, outside tap, Android Back, Close, and Done through `createSelectSheetWiring` -> `DismissHandler.handleSheetClose`, blocked while a pessimistic commit is pending or an action workflow is `dirty`.
- **Soft-keyboard discipline:** Opening by tap focuses the listbox/tree (`tabindex="0"` while modal) rather than the input; opening by keyboard focuses the header search input. On close, `handleTriggerRefocus` temporarily sets `inputmode="none"` during synchronous `(closing)` refocus so returning focus to the trigger does not pop the soft keyboard back up.
- **Touch summary & reorder list:** `injectTouchFloorSignal()` watches resolved `--cngx-target-min`; when active, multi-value triggers render `<cngx-select-summary>` (`createChipOverflow` capped at 1) and `CngxReorderableMultiSelect` renders `<cngx-select-reorder-list>` above the panel options.

## Class size and decompose strategy

Composites delegate behaviour to `createSelectCore` and the 18 DI factory tokens and use no class inheritance. They still run past a thousand lines each (1155 to 1476 in `*.component.ts`), because `contentChild` queries, inputs with JSDoc, host bindings, and value-shape adapters stay explicit per variant. Structural panel CSS lives in `shared/select-base.css`; trigger chrome lives in `<variant>.component.css`; `hostDirectives` carries `CngxFieldSkinHost` (`[skin]`).

## How to extend

1. **Add a shared template slot:**
   1. Declare the directive and its context interface in `shared/template-slots.ts`.
   2. Add the key to `CngxSelectConfig['templates']`, `CNGX_SELECT_DEFAULTS.templates`, and the `CngxSelectTemplateContexts` JSDoc table in `shared/config.ts`.
   3. Wire `injectResolvedTemplate` in `shared/template-registry.ts`.
   4. Query `contentChild` on each host variant.
   5. Re-export from `public-api.ts`.
2. **Add a copy label key:**
   1. Add the field on `ariaLabels` or `fallbackLabels` in `shared/config.ts`.
   2. Add the English string to `CNGX_SELECT_LANGUAGE_EN` (`i18n/select-language-section.ts`) and every locale pack.
   3. Map it in `selectCopyFrom` (`i18n/select-i18n.ts`).
   4. Read it from `config.ariaLabels` / `config.fallbackLabels`.
3. **Override a controller app-wide:** Provide the matching `CNGX_*_FACTORY` token typed against `Cngx<Name>Factory` in root `providers` or component `viewProviders`.
4. **Add a new composite:**
   1. Instantiate `createSelectCore` in a field initialiser.
   2. Provide `CNGX_FORM_FIELD_CONTROL` and `CNGX_STATEFUL`.
   3. Build `panelHost` via `core.createPanelHost({...})`.
   4. Wire `createButtonTriggerHandlers` or `createInputHostHandlers`.
   5. Bind `[haspopup]` and `[controls]` on the trigger from `sheetWiring`; leave `aria-expanded`, `aria-haspopup`, and `aria-controls` to `CngxPopoverTrigger`.
   6. Connect `CNGX_PANEL_LIFECYCLE_EMITTER_FACTORY`, `CNGX_TEMPLATE_REGISTRY_FACTORY`, and the matching commit handler.
   7. Export from `public-api.ts`, then register it in `.compodocrc.json` `features` and `select-config-reader-matrix.test.mjs`.
