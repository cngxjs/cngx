# @cngx/forms/filter-builder

Recursive query builder (`<cngx-filter-builder>`) and single-expression filter row (`<cngx-filter-row>`) over an immutable `FilterGroup` / `FilterExpression` union tree with `and` / `or` / `xor` combinators, group negation, swappable value editors, and derived predicate evaluation.

## Import

```typescript
import {
  CngxFilterBuilder,
  CngxFilterBuilderFormFieldControl,
  CngxFilterBuilderPresenter,
  CngxFilterRow,
  CNGX_FILTER_EDITORS,
  createEmptyFilterRoot,
  createFilterGroup,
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
| `toFilterPredicate(tree, fields)` | Pure function converting a serialised `FilterGroup` into an item predicate when the builder component is not mounted. |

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

Every edit produces a new immutable `FilterGroup` via `[(value)]` (or one-way `[value]` + `(valueChange)`). For async field catalogues, wrap `<cngx-filter-builder>` in `<cngx-async-container [state]="fieldsState">` from `@cngx/ui/feedback`.

## Bridging to `CngxFilter` and `<cngx-form-field>`

### `CngxFilter` predicate sync

The list host carries `[cngxFilter]` from `@cngx/common/data`. `untracked()` keeps `setPredicate` from feeding back into the effect.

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

- **Mounted builder:** `presenter.predicate()` is `null` for an empty tree and while `fields` is not bound yet (no `NG0950`), and evaluates with the configured operators and case setting.
- **Serialised tree:** `toFilterPredicate(tree, fields, options?)` returns `null` only for `tree === null`; an empty root yields a predicate that accepts every item. `options` is `{ operators?, caseInsensitive? }`.

### `<cngx-form-field>` integration

Apply `cngxFilterBuilderFormFieldControl` on the `<cngx-filter-builder>` element itself (a host without `CngxFilterBuilderPresenter` on the same element throws [`CNGX2019`](../../../core-concepts/error-codes/cngx2019.md)) when placing `<cngx-filter-builder>` inside `<cngx-form-field [field]="filterField">`:

```html
<cngx-form-field [field]="filterField">
  <cngx-filter-builder cngxFilterBuilderFormFieldControl [fields]="fields()" [(value)]="tree" />
</cngx-form-field>
```

`disabled` mirrors the field, `errorState` reflects `touched && incompleteCount > 0`, and `focusFirstError` lands on the first incomplete expression.

Reactive Forms: the builder has no `ControlValueAccessor`, so `[formControl]` does not work (Angular throws `NG01203`). Pass an adapter to `[field]` and sync the value by hand:

```typescript
import { adaptFormControl } from '@cngx/forms/field';

readonly control = new FormControl<FilterGroup>(createEmptyFilterRoot(), { nonNullable: true });
readonly filterField = adaptFormControl(this.control, 'filter', inject(DestroyRef));
readonly tree = toSignal(this.control.valueChanges, { initialValue: this.control.value });
```

```html
<cngx-form-field [field]="filterField">
  <cngx-filter-builder
    cngxFilterBuilderFormFieldControl
    [fields]="fields()"
    [value]="tree()"
    (valueChange)="control.setValue($event)"
  />
</cngx-form-field>
```

## Standalone `<cngx-filter-row>`

```html
<cngx-filter-row [fields]="fields" [(value)]="expression" />
```

Binds a single `FilterExpression | null` (`null` clears the row; single-field lists auto-seed and skip the field picker). Convert to a predicate via `toFilterPredicate(createFilterGroup('and', [expr]), fields)`.

## Custom value editors

Built-in editors cover `'string'`, `'number'`, `'date'`, and `'boolean'`. Register reusable custom editors via `CNGX_FILTER_EDITORS` (a component implementing `CngxFilterEditorComponent<TValue>`, whose `value` is a `ModelSignal<TValue | null>`), or override per instance via `<ng-template cngxFilterBuilderValueEditor let-value="value" let-setValue="setValue">` (named context fields, no `$implicit`):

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

// In providers. The token replaces the whole map, so repeat the builtins:
// {
//   provide: CNGX_FILTER_EDITORS,
//   useValue: new Map<string, CngxFilterEditor>([
//     ['string', 'native:string'],
//     ['number', 'native:number'],
//     ['date', 'native:date'],
//     ['boolean', 'native:boolean'],
//     ['country', CountryEditor as Type<CngxFilterEditorComponent<unknown>>],
//   ]),
// }
```

## Operator semantics and configuration

- **Combinators:** `'and'` (all children match), `'or'` (any child matches), `'xor'` (exactly one child matches; a single child gives `false`). `negated: true` inverts the group result (`nand` / `nor`).
- **Empty groups:** every empty group evaluates to `true`, whatever its `logic` or `negated` flag, so an unfinished group never rejects every item.
- **XOR nesting:** `xor` is not associative across nested groups: three matching leaves in one group give `false`, `xor(xor(a, b), c)` gives `true`.
- **Configuration:** `provideFilterBuilderConfig` and `provideFilterBuilderConfigAt` accept `withNegation(bool)`, `withLogicOptions(list)`, `withMaxNestingDepth(n)`, `withDefaultOperators(map)`, `withOperators(defs)`, `withCaseInsensitiveStrings(bool)`, `withFilterBuilderI18n(overrides)` (over `CNGX_FILTER_BUILDER_LANGUAGE_EN`), and `withTemplates(slots)`.
- **Defaults:** `logicOptions: ['and', 'or']` (`'xor'` is opt-in), `negationEnabled: false`, `maxNestingDepth: 8`, `caseInsensitive: false`.
- **Nesting:** a nested provider replaces the ancestor config for its subtree, no merge.

## Template slots, ARIA, and theming

Slots resolve via `contentChild -> withTemplates(...) -> built-in default`:

| Slot directive | Context fields |
|-|-|
| `cngxFilterBuilderEmpty` | `{ addFilter, addGroup, disabled }` |
| `cngxFilterBuilderAddFilterButton` / `cngxFilterBuilderAddGroupButton` | `{ add, label, disabled }` |
| `cngxFilterBuilderRemoveButton` | `{ remove, label, disabled }` |
| `cngxFilterBuilderLogicToggle` | `{ logic, options, setLogic, disabled }` |
| `cngxFilterBuilderNegationToggle` | `{ negated, toggle, label, disabled }` |
| `cngxFilterBuilderGroupTemplate` | `{ group, logic, isRoot, setLogic, toggleNegated, addFilter, addGroup, remove, disabled }` |
| `cngxFilterBuilderExpressionTemplate` | `{ expression, fieldDef, availableOperators, value, setField, setOperator, setValue, remove, disabled }` |
| `cngxFilterBuilderValueEditor` | `{ value, fieldDef, setValue, expression, disabled }` |

`disabled` is `true` while the builder is disabled (for add-group also at `maxNestingDepth`); the callbacks are then no-ops and the template paints its own disabled state.

Each group and expression renders as a named `role="group"`. Tree mutations announce politely through the `CngxFilterBuilderAnnouncer` interface; swap the implementation via `CNGX_FILTER_BUILDER_ANNOUNCER_FACTORY`.

Styling reads `--cngx-filter-builder-*` custom properties:

- **Bridged to Material M3:** `--cngx-filter-builder-border-color`, `--cngx-filter-builder-empty-fg`, `--cngx-filter-builder-action-remove-fg`, `--cngx-filter-builder-action-fg`, `--cngx-filter-builder-action-hover-bg`, `--cngx-filter-builder-action-border`, `--cngx-filter-builder-incomplete-border-color` (on the host) and `--cngx-filter-builder-action-bg` (on the action button), via `@cngx/themes/material/filter-builder-theme`.
- **Not bridged:** `--cngx-filter-builder-bg`, `--cngx-filter-builder-fg`, `--cngx-filter-builder-padding`, `--cngx-filter-builder-gap`, `--cngx-filter-builder-group-padding`, `--cngx-filter-builder-group-border`, `--cngx-filter-builder-radius`, `--cngx-filter-builder-negated-border-style`, `--cngx-filter-builder-indent`, `--cngx-filter-builder-rail`, `--cngx-filter-builder-empty-padding`, `--cngx-filter-builder-error-fg`, among others.
- **Depth:** each group host gets `--cngx-filter-builder-depth` inline (root `0`); no library CSS reads it, so use it in your own rules, e.g. `padding-inline-start: calc(var(--cngx-filter-builder-depth) * 8px)`.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/forms/filter-builder/)
- Stories: `examples/stories/forms/filter-builder/`.
