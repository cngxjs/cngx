# @cngx/forms/select

Nine dropdown composites (eight data-driven variants plus the declarative `<cngx-select-shell>`) built on one signal-native core. Instead of a single monolith gated by `[multiple]`, `[searchable]`, and `[hierarchical]` flags, each interaction pattern has its own component.

## When you reach for it

Pick the variant that matches your value shape and trigger interaction:

| Use case | Component |
|-|-|
| One value from a short list | [`<cngx-select>`](./single-select/README.md) |
| Many values from a flat list | [`<cngx-multi-select>`](./multi-select/README.md) |
| Many values filtered by typing | [`<cngx-combobox>`](./combobox/README.md) |
| One value from an async/long list, filtered by typing | [`<cngx-typeahead>`](./typeahead/README.md) |
| Hierarchical multi-select (category trees, org charts) | [`<cngx-tree-select>`](./tree-select/README.md) |
| Multi-select where item order is user-editable | [`<cngx-reorderable-multi-select>`](./reorderable-multi-select/README.md) |
| Single-value autocomplete with an inline panel action (quick-create) | [`<cngx-action-select>`](./action-select/README.md) |
| Multi-value autocomplete with an inline panel action | [`<cngx-action-multi-select>`](./action-multi-select/README.md) |
| Single-value select whose options are projected `<cngx-option>` DOM | [`<cngx-select-shell>`](./select-shell/README.md) |

All nine provide `CNGX_FORM_FIELD_CONTROL` directly and drop into `<cngx-form-field>` without a bridge directive. For custom consumer-assembled listboxes without select chrome, see [`declarative/README.md`](./declarative/README.md).

## Mental model

Each variant is a thin shell over a shared reactive core:

- **Async panel views:** Bind `[state]` (`CngxAsyncState`) and the panel switches between skeleton, content, refresh, empty, and error views automatically.
- **Transactional writes:** Bind `[commitAction]` and each user pick dispatches an optimistic or pessimistic write with automatic rollback on failure.
- **Ambient state discovery:** Every variant provides `CNGX_STATEFUL`, so `[cngxToastOn]`, `[cngxBannerOn]`, and `[cngxAlertOn]` discover the commit state without explicit wiring.
- **Swap without forking:** Commit, display binding, focus, chip removal, navigation, and template resolution sit behind 18 DI factory tokens; see [`shared/README.md`](./shared/README.md#di-factory-tokens). Selection state comes from `CNGX_SELECTION_CONTROLLER_FACTORY` in `@cngx/core/utils`.

## Accessibility

Every variant implements the WAI-ARIA 1.2 combobox pattern:

- **Combobox trigger:** Focusable trigger carrying `role="combobox"` with reactive `aria-expanded`, `aria-controls`, `aria-haspopup`, `aria-busy`, `aria-invalid`, `aria-required`, `aria-readonly`, and `aria-disabled` derived in `computed()`.
- **Active descendant:** While anchored, DOM focus stays on the trigger and the highlighted option is announced via `aria-activedescendant`. Inside a modal mobile sheet, focus moves into the panel.
- **Readonly vs disabled:** A readonly bound field sets `aria-readonly`, hides clear/remove controls, and blocks writes while keeping the panel openable and keyboard-browsable.
- **Tree semantics:** `CngxTreeSelect` renders `role="tree"` with per-node `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded`, and tri-state `aria-checked` (`true` / `false` / `mixed`).
- **Reorderable strip:** `CngxReorderableMultiSelect` exposes its chip strip as `role="group"` with roving `tabindex` and live-region move announcements.

## Mobile sheet

On coarse pointers narrower than `48rem`, every variant opens its panel as a modal `role="dialog"` (`aria-modal="true"`): a content-sized bottom sheet for button triggers, or fullscreen with a header input for input-led variants (`CngxCombobox`, `CngxTypeahead`, `CngxActionSelect`, `CngxActionMultiSelect`, and `CngxSelectShell` with `<cngx-select-search>`).

Focus moves into the sheet on open (onto the list so a tap raises no soft keyboard, or onto the search input when opened via keyboard) and restores to the trigger on close while holding the soft keyboard down. Background content becomes `inert` and announcements route through the sheet's internal live region. Swipe down on the header, tap outside, press Close / Done, or trigger Android Back to dismiss; a pending pessimistic `[commitAction]` holds the sheet open.

- **Global opt-out:** `provideCngxSelect(withMobileSheet('off'))` keeps every select in scope anchored on mobile.
- **Per-instance mode:** `[presentation]="'auto' | 'anchored' | 'sheet' | 'fullscreen'"` overrides the config.
- **Custom title:** `[sheetLabel]` overrides the field label used as the dialog title.
- **Custom handle:** `*cngxSelectSheetHandle` replaces the decorative drag handle.

## Chip overflow

On fine pointers, `chipOverflow` (per-instance input or `withChipOverflow(...)` on `CngxMultiSelect`, `CngxCombobox`, `CngxActionMultiSelect`, and `CngxReorderableMultiSelect`) controls how the chip strip behaves when selections outgrow the trigger:

| Mode | Behaviour |
|-|-|
| `'wrap'` (default) | Chips wrap onto additional lines; the trigger grows by whole rows. |
| `'scroll-x'` | Single row; the chip strip scrolls horizontally (`CngxReorderableMultiSelect` maps `'truncate'` and `'fit'` here). |
| `'truncate'` | Single row; renders the first `maxVisibleChips` chips plus a `+N` overflow badge. |
| `'fit'` | Single row; measures the strip and shows as many chips as fit, folding the rest into `+N` (`maxVisibleChips` applies before first measurement). |

Overflowed chips stay out of the tab order and carry `aria-hidden`, while assistive technology still reads the full selection through the trigger. In `'fit'` mode, `--cngx-select-chip-fit-badge-reserve` (default `5ch`, wide enough for `+99`) reserves inline space for the badge; widen it when projecting a wider `*cngxSelectChipOverflow` or `chipOverflowBadge` formatter. `CngxTreeSelect` always keeps a single-line strip capped by `maxVisibleChips`.

### Summary trigger under the touch floor

Whenever `--cngx-target-min` resolves above `0px` (`(any-pointer: coarse)`, `[cngxTouchTarget]="'on'"`, `data-touch="on"`, or `.cngx-touch-on`), the five multi-value variants replace their chip strip with a single-line summary inside the 44px touch row: placeholder when empty, first label for one value, or first label plus `+N` for two or more.

- **Screen-reader fidelity:** Div triggers (`CngxMultiSelect`, `CngxTreeSelect`, `CngxReorderableMultiSelect`) expose the full selection as visually hidden text inside the trigger; input triggers (`CngxCombobox`, `CngxActionMultiSelect`) reference it via `aria-describedby` while non-empty.
- **Opt-out:** Set `[cngxTouchTarget]="'off'"` or `data-touch="off"` on the select or an ancestor to restore chips on touch screens.
- **Slot precedence:** Trigger-label slots (`*cngxMultiSelectTriggerLabel`, `*cngxComboboxTriggerLabel`, `*cngxTreeSelectTriggerLabel`) replace the summary; `*cngxSelectChipOverflow` replaces the `+N` badge (except on `CngxReorderableMultiSelect`, which keeps the built-in `+N` badge and moves sorting into a panel list).

## Selected rows in multi-value panels

Multi-value panels that display row checkboxes leave selected rows unfilled by default so the keyboard highlight (`--cngx-select-option-highlight-bg`) remains legible across dense selections. Set `--cngx-select-option-multi-selected-bg` (or `--cngx-tree-select-node-selected-bg` on `CngxTreeSelect`) to opt back into a row background fill.

## Localisation

Install a language pack once via `provideCngxI18n(withPack(...))` from `@cngx/core/i18n` (see [Localisation](../../../core-concepts/i18n.md)); its `select` section (`CngxSelectLanguageSection`, English baseline `CNGX_SELECT_LANGUAGE_EN`) covers every built-in ARIA label, empty/error fallback, and live announcement. Override individual strings per instance via ARIA inputs or per scope via `withAriaLabels(...)` and `withFallbackLabels(...)` inside `provideCngxSelect(...)` / `provideCngxSelectAt(...)`.

## Programmatic API and appearance

Every composite exposes `open()`, `close()`, `toggle()`, and `focus()`. All variants except `CngxTreeSelect` also expose `patchData(option)` (append a locally created option until the next server list includes it) and `clearLocalItems()`.

Every composite hosts `CngxFieldSkinHost` from `@cngx/forms/field` (`[skin]="'outline' | 'fill' | 'bare'"`), inheriting from an enclosing `<cngx-form-field>` or `withFieldSkin(...)` when unset.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/) for all exported components, directives, types, and tokens.
- [`shared/README.md`](./shared/README.md) for `provideCngxSelect`, template slots, option helpers, and DI factory override tokens.
- [Choosing a Trigger](../../../core-concepts/choosing-a-trigger.md) for deciding between a select, menu button, split button, or toggle group.
- [`ARCHITECTURE.md`](https://github.com/cngxjs/cngx/blob/main/projects/forms/select/ARCHITECTURE.md) for internal core composition and contributor walkthroughs.
