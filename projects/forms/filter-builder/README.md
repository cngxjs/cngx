# @cngx/forms/filter-builder

Recursive query builder (`<cngx-filter-builder>`) and single-expression filter row (`<cngx-filter-row>`) over an immutable `FilterGroup` / `FilterExpression` union tree with `and` / `or` / `xor` combinators, group negation, pluggable editors, and derived predicate evaluation.

## Import

```typescript
import {
  CngxFilterBuilder,
  CngxFilterBuilderFormFieldControl,
  CngxFilterBuilderPresenter,
  CngxFilterRow,
  CNGX_FILTER_EDITORS,
  createEmptyFilterRoot,
  provideFilterBuilderConfig,
  toFilterPredicate,
  type FilterExpression,
  type FilterFieldDef,
  type FilterGroup,
} from '@cngx/forms/filter-builder';
```

## Choosing a surface

| Surface | When to use |
|-|-|
| `<cngx-filter-builder>` | Multi-expression query trees with nested `and` / `or` / `xor` groups (advanced search panels, saved presets, report builders). |
| `<cngx-filter-row>` | Single ad-hoc `FilterExpression \| null` row (toolbar quick filter, side-panel filter) without group chrome. |
| `presenter.predicate()` | Reactive `((item: T) => boolean) \| null` signal read directly from a mounted `<cngx-filter-builder>` (`null` when empty). |
| `toFilterPredicate(tree, fields)` | Pure function converting a serialized `FilterGroup` into an item predicate when the builder component is not mounted. |

## Quick start

```typescript
import { Component, signal } from '@angular/core';
import {
  CngxFilterBuilder,
  createEmptyFilterRoot,
  type FilterFieldDef,
  type FilterGroup,
} from '@cngx/forms/filter-builder';

@Component({
  selector: 'app-people-filter',
  imports: [CngxFilterBuilder],
  template: `<cngx-filter-builder [fields]="fields()" [(value)]="tree" />`,
})
export class PeopleFilter {
  protected readonly fields = signal<readonly FilterFieldDef[]>([
    { key: 'name', label: 'Name', editorType: 'string' },
    { key: 'age', label: 'Age', editorType: 'number' },
    { key: 'active', label: 'Active', editorType: 'boolean' },
    { key: 'birthday', label: 'Birthday', editorType: 'date' },
  ]);
  protected readonly tree = signal<FilterGroup>(createEmptyFilterRoot());
}
```

Every edit produces a new frozen `FilterGroup` via `[(value)]` (or one-way `[value]` + `(valueChange)`). For async field catalogues, wrap `<cngx-filter-builder>` in `<cngx-async-container [state]="fieldsState">` from `@cngx/ui/feedback`.

## Bridging to `CngxFilter` and `<cngx-form-field>`

### `CngxFilter` predicate sync

```typescript
readonly filterRef = viewChild.required(CngxFilter<Person>);
readonly presenterRef = viewChild.required(CngxFilterBuilder, {
  read: CngxFilterBuilderPresenter,
});

constructor() {
  effect(() => {
    const filter = this.filterRef();
    const fn = this.presenterRef().predicate();
    untracked(() => filter.setPredicate(fn));
  });
}
```

### `<cngx-form-field>` integration

Apply `cngxFilterBuilderFormFieldControl` when placing `<cngx-filter-builder>` inside `<cngx-form-field [field]="filterField">`:

```html
<cngx-form-field [field]="filterField">
  <cngx-filter-builder cngxFilterBuilderFormFieldControl [fields]="fields()" [(value)]="tree" />
</cngx-form-field>
```

`disabled` mirrors the field, `errorState` reflects `touched && incompleteCount > 0`, and `focusFirstError` lands on the first incomplete expression. For Reactive Forms, pass `adaptFormControl(...)` to `[field]` for state coordination and sync `[value]` / `(valueChange)` explicitly (the builder does not implement `ControlValueAccessor`).

## Standalone `<cngx-filter-row>`

```html
<cngx-filter-row [fields]="fields" [(value)]="expression" />
```

Binds a single `FilterExpression | null` (`null` clears the row; single-field lists auto-seed and skip the field picker). Convert to a predicate via `toFilterPredicate(createFilterGroup('and', [expr]), fields)`.

## Custom value editors

Built-in editors cover `'string'`, `'number'`, `'date'`, and `'boolean'`. Register reusable custom editors via `CNGX_FILTER_EDITORS` (implementing `CngxFilterEditorComponent<TValue>` with `value = model<TValue>()`), or override per instance via `*cngxFilterBuilderValueEditor`:

```typescript
@Component({
  selector: 'app-country-editor',
  template: `
    <select [value]="value() ?? ''" (change)="value.set($any($event.target).value)">
      <option value="">-</option>
      @for (c of countries; track c) {
        <option [value]="c">{{ c }}</option>
      }
    </select>
  `,
})
export class CountryEditor implements CngxFilterEditorComponent<string> {
  readonly value = model<string | null>(null);
  protected readonly countries = ['AT', 'DE', 'CH'];
}

// In providers:
// { provide: CNGX_FILTER_EDITORS, useValue: new Map([['country', CountryEditor]]) }
```

## Operator semantics and configuration

- **Combinators:** `'and'` (all children match; empty group -> `true`), `'or'` (any child matches; empty group -> `false`), `'xor'` (exactly one child matches; requires `>= 2` children). `negated: true` inverts the group result (`nand` / `nor`).
- **Configuration:** `provideFilterBuilderConfig` and `provideFilterBuilderConfigAt` accept `withNegation(bool)`, `withLogicOptions(list)`, `withMaxNestingDepth(n)`, `withDefaultOperators(map)`, `withFilterBuilderI18n(overrides)` (over `CNGX_FILTER_BUILDER_LANGUAGE_EN`), and `withTemplates(slots)`.

## Template slots, ARIA, and theming

Slots resolve via `contentChild -> withTemplates(...) -> built-in default`:

| Slot directive | Context fields |
|-|-|
| `cngxFilterBuilderEmpty` | `{ addFilter, addGroup, disabled }` |
| `cngxFilterBuilderAddFilterButton` / `AddGroupButton` | `{ add, label, disabled }` |
| `cngxFilterBuilderRemoveButton` | `{ remove, label, disabled }` |
| `cngxFilterBuilderLogicToggle` | `{ logic, options, setLogic, disabled }` |
| `cngxFilterBuilderNegationToggle` | `{ negated, toggle, label, disabled }` |
| `cngxFilterBuilderGroupTemplate` | `{ group, logic, isRoot, setLogic, toggleNegated, addFilter, addGroup, remove, disabled }` |
| `cngxFilterBuilderExpressionTemplate` | `{ expression, fieldDef, availableOperators, value, setField, setOperator, setValue, remove, disabled }` |
| `cngxFilterBuilderValueEditor` | `{ value, fieldDef, setValue, expression, disabled }` |

Each group and expression renders as a named `role="group"`, and tree mutations announce politely via `CngxFilterBuilderAnnouncer`. Spacing and colours read `--cngx-filter-builder-*` custom properties (`-padding`, `-gap`, `-group-padding`, `-group-border`, `-radius`, `-negated-border-style`, `-indent`, `-rail`, `-empty-padding`, `-empty-fg`, `-error-fg`, plus per-group `--cngx-filter-builder-depth`), bridged to Material M3 by `@cngx/themes/material/filter-builder-theme`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/filter-builder/)
- Stories: `examples/stories/forms/filter-builder/`.
