# Select Shared Surface

Public configuration providers, template-slot directives, option helpers, commit types, and DI factory override tokens shared by all nine `@cngx/forms/select` composites. Import every symbol below directly from `@cngx/forms/select`.

## Configuration cascade

`provideCngxSelect(...features)` (application root) and `provideCngxSelectAt(...features)` (component `viewProviders`) configure the entire select family through one unified aggregator. Each `with*` feature routes automatically to `CNGX_SELECT_CONFIG`, `CNGX_ACTION_SELECT_CONFIG`, or `CNGX_REORDERABLE_SELECT_CONFIG`.

```typescript
import {
  provideCngxSelect,
  withLoadingVariant,
  withMobileSheet,
  withPanelWidth,
  withSearchDebounce,
} from '@cngx/forms/select';

bootstrapApplication(App, {
  providers: [
    provideCngxSelect(
      withPanelWidth('trigger'),
      withSearchDebounce(250),
      withLoadingVariant('skeleton'),
      withMobileSheet('auto'),
    ),
  ],
});
```

Settings resolve in five tiers (highest wins):

1. **Instance input:** Explicit `[panelWidth]`, `[clearButtonAriaLabel]`, `[presentation]`, etc.
2. **Component scope:** `provideCngxSelectAt(...)` in `viewProviders` (merges onto ancestor config via `skipSelf`).
3. **Application root:** `provideCngxSelect(...)` (or `provideSelectConfig`, `provideActionSelectConfig`, `provideReorderableSelectConfig`).
4. **Language pack:** `provideCngxI18n(withPack(...))` for copy keys (`ariaLabels`, `fallbackLabels`).
5. **Library default:** `CNGX_SELECT_DEFAULTS` and `CNGX_SELECT_LANGUAGE_EN`.

### Feature catalog

| Surface | Features |
|-|-|
| Panel & overlay (`CNGX_SELECT_CONFIG`) | `withPanelWidth`, `withPanelClass`, `withPopoverPlacement`, `withMobileSheet`, `withOpenOn`, `withDismissOn`, `withRestoreFocus`, `withVirtualization` |
| Search & keyboard (`CNGX_SELECT_CONFIG`) | `withSearchDebounce`, `withSearchMatchFn`, `withTypeaheadDebounce`, `withTypeaheadWhileClosed`, `withInputMode`, `withEnterKeyHint` |
| Trigger & indicators (`CNGX_SELECT_CONFIG`) | `withCaret`, `withSelectionIndicator`, `withSelectionIndicatorPosition`, `withSelectionIndicatorVariant`, `withChipOverflow`, `withMaxVisibleChips` |
| Async, commit & copy (`CNGX_SELECT_CONFIG`) | `withLoadingVariant`, `withSkeletonRowCount`, `withRefreshingVariant`, `withCommitErrorDisplay`, `withCommitErrorAnnouncePolicy`, `withTemplates`, `withAriaLabels`, `withFallbackLabels`, `withAnnouncer` |
| Action host (`CNGX_ACTION_SELECT_CONFIG`) | `withActionPosition`, `withCloseOnCreate`, `withFocusTrapBehavior`, `withActionPopoverPlacement`, `withLiveInputFallback`, `withActionAriaLabel` |
| Reorderable (`CNGX_REORDERABLE_SELECT_CONFIG`) | `withReorderKeyboardModifier`, `withReorderAriaLabel`, `withReorderListLabels`, `withReorderStripFreeze`, `withDefaultDragHandle`, `withDefaultMoveGlyph` |

Read resolved configuration or the live announcer inside an injection context with `injectSelectConfig()`, `injectActionSelectConfig()`, `injectReorderableSelectConfig()`, and `injectSelectAnnouncer()` (`makeSelectConfig` merges features as a pure function).

## Template slot system

Shared slots resolve through a three-stage cascade: projected instance `contentChild` -> `withTemplates({ ... })` in `CNGX_SELECT_CONFIG` -> built-in default.

### Shared slots

| Slot | Directive | Context type |
|-|-|-|
| `*cngxSelectCheck` | `CngxSelectCheck<T>` | `CngxSelectCheckContext<T>` |
| `*cngxSelectCaret` | `CngxSelectCaret` | `CngxSelectCaretContext` |
| `*cngxSelectOptgroup` | `CngxSelectOptgroupTemplate<T>` | `CngxSelectOptgroupContext<T>` |
| `*cngxSelectPlaceholder` | `CngxSelectPlaceholder` | `CngxSelectPlaceholderContext` |
| `*cngxSelectEmpty` | `CngxSelectEmpty` | `CngxSelectEmptyContext` |
| `*cngxSelectLoading` | `CngxSelectLoading` | `CngxSelectLoadingContext` |
| `*cngxSelectLoadingGlyph` | `CngxSelectLoadingGlyph` | `Record<string, never>` |
| `*cngxSelectRefreshing` | `CngxSelectRefreshing` | `CngxSelectRefreshingContext` |
| `*cngxSelectError` | `CngxSelectError` | `CngxSelectErrorContext` |
| `*cngxSelectCommitError` | `CngxSelectCommitError<T>` | `CngxSelectCommitErrorContext<T>` |
| `*cngxSelectRetryButton` | `CngxSelectRetryButton` | `CngxSelectRetryButtonContext` |
| `*cngxSelectClearButton` | `CngxSelectClearButton` | `CngxSelectClearButtonContext` |
| `*cngxSelectOptionLabel` | `CngxSelectOptionLabel<T>` | `CngxSelectOptionLabelContext<T>` |
| `*cngxSelectOptionPending` | `CngxSelectOptionPending<T>` | `CngxSelectOptionPendingContext<T>` |
| `*cngxSelectOptionError` | `CngxSelectOptionError<T>` | `CngxSelectOptionErrorContext<T>` |
| `*cngxSelectAction` | `CngxSelectAction` | `CngxSelectActionContext` |
| `*cngxSelectSheetHandle` | `CngxSelectSheetHandle` | `CngxSelectSheetHandleContext` |
| `*cngxSelectSheetCount` | `CngxSelectSheetCount` | `CngxSelectSheetCountContext` |

### Variant-specific slots

Variant-specific trigger, chip, affix, and tree slots are projected per instance (`withDefaultDragHandle` and `withDefaultMoveGlyph` provide app-wide defaults for reorderable glyphs; `withTemplates({ treeNodeCount, treeFooter })` covers the tree count and footer):

| Slot | Directive | Host variants |
|-|-|-|
| `*cngxSelectTriggerLabel` | `CngxSelectTriggerLabel<T>` | `CngxSelect`, `CngxSelectShell` |
| `*cngxMultiSelectChip` | `CngxMultiSelectChip<T>` | `CngxMultiSelect`, `CngxReorderableMultiSelect`, `CngxActionMultiSelect` |
| `*cngxMultiSelectTriggerLabel` | `CngxMultiSelectTriggerLabel<T>` | `CngxMultiSelect`, `CngxReorderableMultiSelect` |
| `*cngxMultiSelectChipHandle` | `CngxMultiSelectChipHandle` | `CngxReorderableMultiSelect` |
| `*cngxMultiSelectMoveGlyph` | `CngxMultiSelectMoveGlyph` | `CngxReorderableMultiSelect` |
| `*cngxComboboxChip` | `CngxComboboxChip<T>` | `CngxCombobox` |
| `*cngxComboboxTriggerLabel` | `CngxComboboxTriggerLabel<T>` | `CngxCombobox`, `CngxActionMultiSelect` |
| `*cngxSelectChipOverflow` | `CngxSelectChipOverflow<T>` | `CngxMultiSelect`, `CngxCombobox`, `CngxActionMultiSelect`, `CngxTreeSelect` |
| `*cngxSelectInputPrefix` / `*cngxSelectInputSuffix` | `CngxSelectInputPrefix` / `CngxSelectInputSuffix` | `CngxCombobox`, `CngxTypeahead`, `CngxActionSelect`, `CngxActionMultiSelect` |
| `*cngxTreeSelectNode` / `Chip` / `TriggerLabel` / `NodeCount` / `Footer` | `CngxTreeSelect*` | `CngxTreeSelect` (see [`tree-select/README.md`](../tree-select/README.md#template-slots)) |

## Option model and helpers

| Symbol | Purpose |
|-|-|
| `CngxSelectOptionDef<T>` | `{ value, label, disabled?, meta? }` leaf option shape. |
| `CngxSelectOptionGroupDef<T>` | `{ label, children, disabled? }` option group shape. |
| `CngxSelectOptionsInput<T>` | `readonly (CngxSelectOptionDef<T> \| CngxSelectOptionGroupDef<T>)[]`. |
| `CngxSelectCompareFn<T>` | `(a: T \| undefined, b: T \| undefined) => boolean` comparator signature for `[compareWith]`. |
| `isCngxSelectOptionGroupDef(entry)` | Type guard distinguishing groups from leaf options. |
| `isOptionDisabled(opt)` | Normalizes boolean and signal-getter `disabled` shapes. |
| `flattenSelectOptions(input)` | Flattens grouped options into `CngxSelectOptionDef<T>[]`. |
| `filterSelectOptions(input, term, matchFn)` | Filters options while preserving non-empty groups. |
| `mergeLocalItems(input, localItems, compareWith)` | Prepends quick-created local options, deduplicated via `compareWith`. |

## Commit and field-sync primitives

| Symbol | Purpose |
|-|-|
| `CngxSelectCommitAction<T>` | `(intended: T \| undefined) => Observable<T \| undefined> \| Promise<T \| undefined> \| T \| undefined`. |
| `CngxSelectCreateAction<T>` | `(searchTerm: string, draft: { readonly label: string }) => Observable<T> \| Promise<T> \| T`. |
| `CngxSelectCommitMode` | `'optimistic' \| 'pessimistic'`. |
| `CngxSelectCommitErrorDisplay` | `'banner' \| 'inline' \| 'none'`. |
| `createCommitBaseline<T>(controller)` | Tracks the last confirmed value so superseding commits roll back cleanly. |
| `createFieldSync<V>(options)` | Bidirectional `model <-> field.value()` sync inside `<cngx-form-field>`. |
| `CNGX_SELECT_DISABLE_FIELD_SYNC` | Provide `true` on a composite form-field control so inner selects keep ARIA/disabled bridging without syncing the outer object value. |

## DI factory tokens

Every shared controller and policy resolves through a `providedIn: 'root'` factory token. Override a token in application `providers` or a host component's `viewProviders` to wrap telemetry, persistence, or custom policies without forking any component:

| Token | Default factory | Concern |
|-|-|-|
| `CNGX_SELECT_COMMIT_CONTROLLER_FACTORY` | `createSelectCommitController` | Async commit state machine and supersede tracking |
| `CNGX_ARRAY_COMMIT_HANDLER_FACTORY` | `createArrayCommitHandler` | Multi-value per-toggle and clear-all commits |
| `CNGX_SCALAR_COMMIT_HANDLER_FACTORY` | `createScalarCommitHandler` | Single-value commits (`CngxActionSelect`, `CngxSelectShell`) |
| `CNGX_REORDER_COMMIT_HANDLER_FACTORY` | `createReorderCommitHandler` | Order-sensitive move commits (`CngxReorderableMultiSelect`) |
| `CNGX_CREATE_COMMIT_HANDLER_FACTORY` | `createCreateCommitHandler` | Quick-create dispatch and `(created)` emission |
| `CNGX_COMMIT_ERROR_ANNOUNCER_FACTORY` | `createCommitErrorAnnouncer` | Commit-error live-region announce policy (`verbose` / `soft`) |
| `CNGX_CHIP_REMOVAL_HANDLER_FACTORY` | `createChipRemovalHandler` | Chip remove click and Backspace-on-empty dispatch |
| `CNGX_LOCAL_ITEMS_BUFFER_FACTORY` | `createLocalItemsBuffer` | Local buffer keeping quick-created items visible across refetches |
| `CNGX_ACTION_HOST_BRIDGE_FACTORY` | `createActionHostBridge` | `*cngxSelectAction` dirty state, focus trap, and Escape guard |
| `CNGX_DISPLAY_BINDING_FACTORY` | `createDisplayBinding` | Scalar `value <-> input` text sync (`CngxTypeahead`, `CngxActionSelect`) |
| `CNGX_SEARCH_EFFECTS_FACTORY` | `createSearchEffects` | Debounced `(searchTermChange)` emission and auto-open on typing |
| `CNGX_TRIGGER_FOCUS_FACTORY` | `createTriggerFocusState` | Trigger focus signal slot |
| `CNGX_DISMISS_HANDLER_FACTORY` | `createDismissHandler` | Outside-click and sheet close dismissal |
| `CNGX_PANEL_LIFECYCLE_EMITTER_FACTORY` | `createPanelLifecycleEmitter` | `openedChange` / `opened` / `closed` emission and focus restore |
| `CNGX_TEMPLATE_REGISTRY_FACTORY` | `createTemplateRegistry` | Three-stage template-slot resolution |
| `CNGX_PANEL_RENDERER_FACTORY` | `createIdentityPanelRenderer` | Panel row windowing (`createRecyclerPanelRendererFactory` for virtualized lists) |
| `CNGX_PROJECTED_OPTION_MODEL_FACTORY` | `createProjectedOptionModel` | DOM-projected option extraction (`CngxSelectShell`) |
| `CNGX_FLAT_NAV_STRATEGY` | `createDefaultFlatNavStrategy` | `PageUp` / `PageDown` jumps and closed-trigger typeahead policy |

Example override persisting locally created options across reloads:

```typescript
import {
  CNGX_LOCAL_ITEMS_BUFFER_FACTORY,
  createLocalItemsBuffer,
  type CngxLocalItemsBufferFactory,
} from '@cngx/forms/select';

const persistedBuffer: CngxLocalItemsBufferFactory = (compareWith) => {
  const buffer = createLocalItemsBuffer(compareWith);
  return {
    items: buffer.items,
    patch(item) {
      buffer.patch(item);
      saveDraftOptions(buffer.items());
    },
    clear() {
      buffer.clear();
      saveDraftOptions([]);
    },
  };
};

// In providers or viewProviders:
// { provide: CNGX_LOCAL_ITEMS_BUFFER_FACTORY, useValue: persistedBuffer }
```

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/shared/) for complete signatures of every exported helper, context interface, and token.
- [`@cngx/forms/select`](../README.md) for the variant decision matrix, mobile sheet, and touch summary behaviour.
- [`ARCHITECTURE.md`](https://github.com/cngxjs/cngx/blob/main/projects/forms/select/ARCHITECTURE.md) for internal `createSelectCore` wiring, panel-shell composition, and contributor walkthroughs.
