<!-- @aiGenerated Claude -->

# Atomic Decompose

<aside class="cc-tldr">

An organism splits into a headless brain and a replaceable skin. The brain stays linked to the library; the skin can eject into your repo.

</aside>

Every cngx organism is authored across two explicit seams:

- **Brain:** Keyboard handling, selection, ARIA derivations, focus restore, and async commit state stay linked from `@cngx/*` and continue receiving library updates.
- **Skin:** Template markup and structural CSS eject into the consumer repository when tokens and template slots are no longer enough.

[Instrumentation Pattern](instrumentation-pattern.html) applies the same split to Angular Material; this guide covers the authoring contracts that keep cngx organisms ejectable.

## The contract token

`InjectionToken<TContract>` declarations decouple the skin from concrete component classes. Sibling directives, child slots, and ejected skins inject the token rather than the class.

In `@cngx/core/tokens` (`projects/core/tokens/form-field-control.token.ts`):

```typescript
export interface CngxFormFieldControl {
  readonly id: Signal<string>;
  readonly focused: Signal<boolean>;
  readonly empty: Signal<boolean>;
  readonly disabled: Signal<boolean>;
  readonly errorState: Signal<boolean>;
  focus?(options?: FocusOptions): void;
}

export const CNGX_FORM_FIELD_CONTROL = new InjectionToken<CngxFormFieldControl>(
  'CngxFormFieldControl',
);
```

Any class providing those five signals (plus optional `focus()`) participates in `<cngx-form-field>` ARIA and focus wiring: `CngxSelect`, `CngxMultiSelect`, `CngxButtonToggleGroup`, or a consumer-owned organism after decompose. Hosting the token in `@cngx/core/tokens` (Level 1) rather than `@cngx/forms/field` (Level 3) lets Level-2 controls in `@cngx/common/*` implement the contract without upward imports.

## Atomic levels

Only organisms can be decomposed. See [The cngx Way](the-cngx-way.html) for the taxonomy.

|Level|Example|Decompose?|
|-|-|-|
|Atom|`CngxRovingTabindex`, `CngxFocusTrap`, `CngxActiveDescendant`, `CngxLiveRegion`|No (terminal unit)|
|Molecule|`CngxListboxTrigger`, `CngxPopoverTrigger`, `CngxOption`|No (terminal unit)|
|Organism|`CngxSelect`, `CngxTreeSelect`, `CngxFormField`, `CngxStepper`|Yes|

Atoms and molecules expose behaviour (or a small self-contained unit skin such as `CngxButton` or `CngxMenuButton` themed via CSS tokens). To change how an atom renders inside a composite, compose it into a different organism template rather than ejecting the atom. Host directives, contract tokens, and controller factories always stay in the library.

## What ejects vs what stays linked

`CngxSelect` (`projects/forms/select/single-select/select.component.ts`) illustrates the split:

```typescript
@Component({
  selector: 'cngx-select',
  imports: [CngxClickOutside, CngxListbox, CngxListboxTrigger, CngxPopover, CngxPopoverTrigger, CngxSelectPanel, NgTemplateOutlet],
  providers: [
    { provide: CNGX_FORM_FIELD_CONTROL, useExisting: CngxSelect },
    { provide: CNGX_STATEFUL, useFactory: ... },
    { provide: CNGX_SELECT_PANEL_HOST, useExisting: CngxSelect },
    { provide: CNGX_SELECT_PANEL_VIEW_HOST, useExisting: CngxSelect },
  ],
  template: `...`,
  styleUrls: ['./select.component.css'],
})
export class CngxSelect<T = unknown> implements CngxFormFieldControl { ... }
```

**Ejected into consumer source:**

- Component template (`<div role="combobox">` shell, trigger markup, panel outlet).
- `select.component.css` structural styles.
- Minimal `@Component` shell class implementing `CngxFormFieldControl`.

**Kept in `@cngx/*`:**

- Behaviour directives in `imports` (`CngxClickOutside`, `CngxListbox`, `CngxListboxTrigger`, `CngxPopover`, `CngxPopoverTrigger`, `CngxSelectPanel`).
- Contract tokens in `providers` (`CNGX_FORM_FIELD_CONTROL`, `CNGX_STATEFUL`, `CNGX_SELECT_PANEL_HOST`, `CNGX_SELECT_PANEL_VIEW_HOST`).
- `createSelectCore<T, TCommit>`, `createSelectionController<T>`, `createCommitController`, and the 18 override factory tokens (`CNGX_*_FACTORY`).

Library upgrades that fix keyboard navigation, active-descendant focus, or combobox ARIA land in the decomposed component without re-ejecting.

### Empty-shell organisms

`CngxFormField` (`projects/forms/field/form-field.component.ts`) carries an empty class body:

```typescript
@Component({
  selector: 'cngx-form-field',
  template: `<ng-content />`,
  hostDirectives: [
    CngxErrorScopeFieldBridge,
    { directive: CngxFormFieldPresenter, inputs: ['field'] },
  ],
})
export class CngxFormField {}
```

`CngxFormFieldPresenter` owns `inputId`, `describedById`, `ariaInvalid`, and error-reveal gating via `hostDirectives`. Replacing the shell markup leaves every ARIA derivation intact.

## Template slot registry

When only one visual fragment needs changing (caret, empty state, option check, placeholder), project a typed slot directive instead of ejecting the full shell. `@cngx/forms/select` exposes 17 slot directives resolved through `CNGX_TEMPLATE_REGISTRY_FACTORY`:

- `*cngxSelectCheck` - selection indicator inside each option.
- `*cngxSelectCaret` - trigger caret glyph.
- `*cngxSelectEmpty` - empty-options panel view.

```typescript
protected readonly tpl = inject(CNGX_TEMPLATE_REGISTRY_FACTORY)<T>({
  check: this.checkDirective,
  caret: this.caretDirective,
  optgroup: this.optgroupDirective,
  placeholder: this.placeholderDirective,
  empty: this.emptyDirective,
  loading: this.loadingDirective,
  // ...
});
```

```html
<cngx-select [(value)]="country" [options]="countries">
  <ng-template cngxSelectEmpty>No countries match your filter.</ng-template>
</cngx-select>
```

<aside class="cc-tip">

**Tip.** Set application-wide slot defaults via `CNGX_SELECT_CONFIG.templates` (`provideSelectConfig`) instead of repeating `<ng-template>` blocks per call site.

</aside>

## Bridge-input contract

Directives that fall back to an optional host token (`CNGX_STATEFUL`) must declare their primary input optional rather than `input.required()`, using an empty-string transform so bare HTML attributes (`<div cngxToastOn>`) trigger the DI fallback:

```typescript
readonly state = input<CngxAsyncState<unknown> | undefined, CngxAsyncState<unknown> | '' | undefined>(
  undefined,
  { alias: 'cngxToastOn', transform: (v) => (typeof v === 'string' ? undefined : v) },
);
```

`[cngxToastOn]`, `[cngxBannerOn]`, and `[cngxAlertOn]` accept an explicit `[state]` binding or resolve `CNGX_STATEFUL` from `CngxSelect`, `CngxStepper`, or `CngxMatStepperBridge`. Both wiring modes survive decompose. Pure data inputs without a DI fallback can use `input.required()`.

## Escalation path

1. **CSS custom properties (`--cngx-*`).** Override colours, spacing, radii, and typography in CSS. Zero TypeScript or template changes.
2. **Template slots (`*cngxSelect...`).** Swap an icon, empty state, or option row while keeping the structural shell.
3. **Decompose.** Eject the organism's HTML and CSS when your design system requires a different DOM structure. Use tokens for colours; reach for decompose only when you are fighting the shell DOM.
