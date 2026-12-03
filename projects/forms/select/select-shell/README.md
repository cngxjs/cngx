# CngxSelectShell

Projection-mode single-value select (`T | undefined`). `<cngx-select-shell>` shares the combobox trigger ARIA, `[state]` panel views, slot cascade, and `[commitAction]` lifecycle with [`CngxSelect`](../single-select/README.md), while reading its options from projected `<cngx-option>`, `<cngx-optgroup>`, `<cngx-select-divider>`, and `<cngx-select-search>` children instead of an `[options]` array.

## Import

```typescript
import {
  CngxSelectDivider,
  CngxSelectOptgroup,
  CngxSelectOption,
  CngxSelectSearch,
  CngxSelectShell,
} from '@cngx/forms/select';
```

## Quick start

```html
<cngx-select-shell label="Country" [(value)]="country" [clearable]="true">
  <cngx-option value="at">Austria</cngx-option>
  <cngx-option value="de">Germany</cngx-option>
  <cngx-option value="ch">Switzerland</cngx-option>
</cngx-select-shell>
```

Inside `<cngx-form-field>` (provides `CNGX_FORM_FIELD_CONTROL` directly):

```html
<cngx-form-field [field]="f.country">
  <label cngxLabel>Country</label>
  <cngx-select-shell>
    <cngx-option value="at">Austria</cngx-option>
    <cngx-option value="de">Germany</cngx-option>
  </cngx-select-shell>
</cngx-form-field>
```

## Projection contract

Only `<cngx-option>` and `<cngx-optgroup>` register through `contentChildren(CNGX_OPTION_CONTAINER, { descendants: false })`, in DOM order. The shell finds `<cngx-select-search>` via `contentChild(CngxSelectSearch)` and projects it into its own slot; `<cngx-select-divider>` is plain projected content.

| Child | Role |
|-|-|
| `<cngx-option [value]>` | Leaf option (`T`), using projected text or `[label]` as its label. |
| `<cngx-optgroup [label]>` | Group container wrapping projected `<cngx-option>` children. |
| `<cngx-select-divider>` | Presentational divider (`role="presentation"`, `aria-hidden="true"`). |
| `<cngx-select-search>` | Optional inline filter input pinned above the listbox (`CNGX_SELECT_SHELL_SEARCH_HOST`). |

Override `CNGX_PROJECTED_OPTION_MODEL_FACTORY` in `viewProviders` when custom value, label, or disabled extraction is needed.

## Search, async state, and commits

- **Search:** `[(searchTerm)]` filters visible options and active-descendant navigation (case-insensitive substring by default; override via `[searchMatchFn]`). `<cngx-select-search>` debounces through `[searchDebounceMs]` (`withSearchDebounce`, default `300`), flushes on `Enter`, cancels pending text on close, and never fires `(searchTermChange)` for the initial `''` seed.
- **Async + commit:** `[state]` drives the panel view machine (`[retryFn]` / `(retry)` handle recovery); `[commitAction]` dispatches optimistic or pessimistic scalar writes and exposes commit state through `CNGX_STATEFUL`.
- **Mobile sheet:** Opens as a bottom sheet on coarse pointers below `48rem`, or fullscreen when led by `<cngx-select-search>`. See [Mobile sheet](../README.md#mobile-sheet).

## Template slots

Slots resolve through `contentChild -> withTemplates(...) -> built-in default`. The shell queries `*cngxSelectTriggerLabel`, `*cngxSelectPlaceholder`, `*cngxSelectCaret`, `*cngxSelectClearButton`, `*cngxSelectEmpty`, `*cngxSelectLoading`, `*cngxSelectLoadingGlyph`, `*cngxSelectRefreshing`, `*cngxSelectError`, `*cngxSelectCommitError`, `*cngxSelectRetryButton`, `*cngxSelectOptionPending`, `*cngxSelectOptionError`, and `*cngxSelectSheetHandle` (row markup belongs directly inside `<cngx-option>` rather than `*cngxSelectCheck` / `*cngxSelectOptionLabel` / `*cngxSelectOptgroup`).

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/select/select-shell/) for inputs, outputs, and methods.
- [`declarative/README.md`](../declarative/README.md) for the four projected option/search elements.
- [`shared/README.md`](../shared/README.md) for `provideCngxSelect`, shared slots, and DI factory tokens.
- Stories: `examples/stories/forms/select/select-shell/`.
