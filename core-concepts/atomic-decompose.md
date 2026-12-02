<!-- @aiGenerated Claude -->

# Atomic Decompose

<aside class="cc-tldr">

An organism is a headless brain plus a replaceable skin. The brain stays linked to `@cngx/*` and keeps receiving fixes; the HTML and CSS skin can be replaced in your repository without forking behaviour.

</aside>

Copy-paste component kits hand you visual ownership at the cost of copying keyboard handling, focus traps, and ARIA state machines into your codebase where they stop receiving upstream fixes. cngx splits every organism across two explicit seams instead:

- **Brain:** Keyboard navigation, selection, ARIA derivations, focus restore, and async commit state live in headless directives (`@cngx/common`), DI contract tokens (`@cngx/core/tokens`), and overridable controller factories (`CNGX_*_FACTORY`).
- **Skin:** Template markup and structural CSS live in a thin `@Component` shell that wires the brain via `hostDirectives` and `providers`.

<aside class="cc-note">

**Status.** The brain-vs-skin architecture is shipped today: you can already mount your own HTML and CSS shell on top of any organism's brain manually (see [Decomposing an organism today](#decomposing-an-organism-today)). A CLI schematic that automates ejecting an organism's template and stylesheet into your workspace in one command is planned for an upcoming release.

</aside>

[Instrumentation Pattern](instrumentation-pattern.html) applies the same split to Angular Material; this guide covers the contracts that make cngx organisms decompose-ready.

## Customization ladder

1. **CSS custom properties.** Override `--cngx-*` colours, spacing, radii, and typography in `@layer cngx.theme` (see [Theming & Preferences](theming-&-preferences.html)). Zero TypeScript or template changes.
2. **Template slots.** Project `*cngxSelect...` or `cngxFailed` `<ng-template>` blocks to replace a caret, empty view, or option row while keeping the shipped shell.
3. **Atomic Decompose.** Replace the organism's `@Component` template and stylesheet in your repository while keeping the shipped brain directives linked via `hostDirectives`.

## Contract tokens

`InjectionToken<TContract>` declarations decouple child directives and slots from concrete component classes. Sibling directives, slots, and decomposed shells inject the token rather than the class.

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

Any component providing those five signals (plus optional `focus()`) participates in `<cngx-form-field>` ARIA and focus management: `CngxSelect`, `CngxMultiSelect`, `CngxButtonToggleGroup`, or a decomposed shell you own. Hosting the token in `@cngx/core/tokens` (Level 1) rather than `@cngx/forms/field` (Level 3) lets Level-2 controls in `@cngx/common/*` implement the contract without upward imports.

## Template slot registry

When 90% of an organism's layout fits and only one fragment needs replacing, project a slot directive. `@cngx/forms/select` exposes 17 typed slot directives resolved via `CNGX_TEMPLATE_REGISTRY_FACTORY`:

- `*cngxSelectCheck` - selection indicator inside each option.
- `*cngxSelectCaret` - trigger caret glyph.
- `*cngxSelectEmpty` - empty-options panel view.

```html
<cngx-select [(value)]="country" [options]="countries">
  <ng-template cngxSelectEmpty>No countries match your filter.</ng-template>
</cngx-select>
```

<aside class="cc-tip">

**Tip.** Supply application-wide slot templates once via `provideSelectConfig(withTemplates(...))` instead of repeating `<ng-template>` blocks at every call site.

</aside>

## Decomposing an organism today

Because behaviour lives in exported `hostDirectives` and provider helpers, a custom shell in your app has an empty class body and owns only its HTML and CSS.

### Example 1: Custom async action button

`CngxActionButton` (`@cngx/ui/action-button`) is a thin template over `CngxButtonBrain`, `CngxAsyncClick`, and `CngxActionStatusBrain`. A hand-written skin over the same brains looks like this (trimmed: the real component also forwards the `CngxActionToast` inputs, `cngxDescribedBy`, `type` and the `settled` output):

```typescript
import { Component } from '@angular/core';
import {
  CngxButtonAdornment,
  CngxButtonBrain,
  provideActionStatusHost,
  provideButtonHost,
} from '@cngx/common/button';
import {
  CngxActionStatusBrain,
  CngxActionStatusStack,
  CngxAsyncClick,
} from '@cngx/common/interactive';

@Component({
  selector: 'button[appActionButton]',
  imports: [CngxActionStatusStack, CngxButtonAdornment],
  hostDirectives: [
    {
      directive: CngxButtonBrain,
      inputs: ['variant: appActionButton', 'tone', 'size', 'disabled', 'disabledReason'],
    },
    {
      directive: CngxAsyncClick,
      inputs: ['cngxAsyncClick: action', 'feedbackDuration', 'showDelay', 'minDwell'],
    },
    {
      directive: CngxActionStatusBrain,
      inputs: ['pendingLabel', 'succeededLabel', 'failedLabel', 'externalState'],
    },
  ],
  providers: [
    provideButtonHost('appActionButton', { defaultVariant: 'solid' }),
    provideActionStatusHost(),
  ],
  styleUrl: './app-action-button.css',
  template: `
    <span cngxActionStatusStack cellClass="app-btn__label">
      <ng-content />
    </span>
    <cngx-button-adornment />
  `,
})
export class AppActionButton {}
```

Your component owns the DOM and `app-action-button.css`, while `showDelay` / `minDwell` gating, double-submit prevention, `aria-busy`, `aria-disabled` reason linking, and live-region settle announcements continue updating with `@cngx/common`.

### Example 2: Thin molecule shell (`CngxFormField`)

`CngxFormField` (`@cngx/forms/field`) is a molecule, so it is not ejected, but it shows the same split: all logic lives in `CngxFormFieldPresenter`, and the component only renders the projection plus the hidden disabled-reason text:

```typescript
@Component({
  selector: 'cngx-form-field',
  template: `
    <ng-content />
    <span hidden [id]="presenter.disabledReasonId()">{{ presenter.disabledReasonText() }}</span>
  `,
  hostDirectives: [
    CngxErrorScopeFieldBridge,
    { directive: CngxFormFieldPresenter, inputs: ['field', 'skin'] },
  ],
})
export class CngxFormField {
  protected readonly presenter = inject(CngxFormFieldPresenter, { self: true });
}
```

A custom field shell that composes `CngxFormFieldPresenter` and `CngxErrorScopeFieldBridge` via `hostDirectives` can render any wrapper DOM while keeping automatic `inputId`, `describedById`, `aria-invalid`, and error-reveal wiring.

## Atomic boundaries

|Level|Examples|Decompose-ready?|
|-|-|-|
|Atom|`CngxRovingTabindex`, `CngxFocusTrap`, `CngxActiveDescendant`, `CngxLiveRegion`, `CngxOption`, `CngxPopoverTrigger`|No (terminal behaviour unit; compose directly).|
|Molecule|`CngxListboxTrigger`, `CngxMenuButton`, `CngxFormField`|No (theme via `--cngx-*` tokens or compose into an organism).|
|Organism|`CngxActionButton`, `CngxStepper`, `CngxSelect`|Yes (thin shell over exported brains, slots, and contract tokens).|

## Bridge-input rule for custom directives

When authoring a custom directive that falls back to an optional DI token (`CNGX_STATEFUL`), never use `input.required()`. Declare the input optional with an empty-string transform so bare HTML attributes (`<div appToastOn>`) resolve to `undefined` and trigger the DI fallback:

```typescript
readonly state = input<CngxAsyncState<unknown> | undefined, CngxAsyncState<unknown> | '' | undefined>(
  undefined,
  { alias: 'appToastOn', transform: (v) => (typeof v === 'string' ? undefined : v) },
);
```
