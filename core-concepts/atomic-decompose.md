<!-- @aiGenerated Claude -->

# Brain & Skin Architecture

<aside class="cc-tldr">

Every cngx organism separates its headless brain (`hostDirectives`, contract tokens, factory tokens) from its HTML and CSS skin. Customize via `--cngx-*` tokens, swap fragments via typed template slots, or mount your own `@Component` shell on top of the same brain directives.

</aside>

cngx organisms are authored across two decoupled seams:

- **Brain:** Keyboard navigation, selection, ARIA derivations, focus restore, and async commit state live in headless directives (`@cngx/common`), DI contract tokens (`@cngx/core/tokens`), and overridable controller factories.
- **Skin:** Template markup and structural CSS live in a thin `@Component` shell that wires the brain via `hostDirectives` and `providers`.

[Instrumentation Pattern](instrumentation-pattern.html) applies the same architecture to Angular Material; this guide covers how cngx organisms expose their contracts so you can customize or replace any shell without forking behaviour.

## Customization ladder

1. **CSS custom properties (`--cngx-*`).** Override colours, spacing, radii, and typography in `@layer cngx.theme` (see [Theming & Preferences](theming-&-preferences.html)). Zero TypeScript or template changes.
2. **Template slots (`*cngxSelect...`, `cngxFailed`, ...).** Project an `<ng-template>` to replace a caret, empty view, or option row while keeping the shipped shell.
3. **Custom shell component.** Author your own `@Component` template and stylesheet in your repository and attach the shipped brain directives via `hostDirectives`.

## Contract tokens

`InjectionToken<TContract>` declarations decouple child directives and slots from concrete component classes. Sibling directives, slots, and custom shells inject the token rather than the class.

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

Any component providing those five signals (plus optional `focus()`) participates in `<cngx-form-field>` ARIA and focus management: `CngxSelect`, `CngxMultiSelect`, `CngxButtonToggleGroup`, or a custom control you author in your app. Hosting the token in `@cngx/core/tokens` (Level 1) rather than `@cngx/forms/field` (Level 3) lets Level-2 controls in `@cngx/common/*` implement the contract without upward imports.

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

**Tip.** Supply application-wide slot templates once via `provideSelectConfig(withSelectTemplates(...))` instead of repeating `<ng-template>` blocks at every call site.

</aside>

## Authoring a custom shell on a cngx brain

Because behaviour lives in exported `hostDirectives` and provider helpers, a custom shell in your app has an empty class body and owns only its HTML and CSS.

### Example 1: Custom async action button

`CngxActionButton` (`@cngx/ui/action-button`) is a thin template over `CngxButtonBrain`, `CngxAsyncClick`, and `CngxActionStatusBrain`. Mounting your own markup on the exact same brain takes ~25 lines:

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

### Example 2: Empty-shell wrapper (`CngxFormField`)

`CngxFormField` (`@cngx/forms/field`) delegates 100% of its logic to `CngxFormFieldPresenter`:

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

A design-system wrapper that composes `CngxFormFieldPresenter` and `CngxErrorScopeFieldBridge` via `hostDirectives` can render any surrounding chrome while keeping automatic `inputId`, `describedById`, `aria-invalid`, and error-reveal wiring.

## Atomic boundaries

|Level|Examples|Custom shell target?|
|-|-|-|
|Atom|`CngxRovingTabindex`, `CngxFocusTrap`, `CngxActiveDescendant`, `CngxLiveRegion`|No - compose directly as a directive.|
|Molecule|`CngxListboxTrigger`, `CngxPopoverTrigger`, `CngxOption`, `CngxMenuButton`|No - theme via `--cngx-*` tokens or compose into an organism.|
|Organism|`CngxActionButton`, `CngxFormField`, `CngxStepper`, `CngxSelect`|Yes - thin shell over exported brains, slots, and contract tokens.|

## Bridge-input rule for custom directives

When authoring a custom directive that falls back to an optional DI token (`CNGX_STATEFUL`), never use `input.required()`. Declare the input optional with an empty-string transform so bare HTML attributes (`<div appToastOn>`) resolve to `undefined` and trigger the DI fallback:

```typescript
readonly state = input<CngxAsyncState<unknown> | undefined, CngxAsyncState<unknown> | '' | undefined>(
  undefined,
  { alias: 'appToastOn', transform: (v) => (typeof v === 'string' ? undefined : v) },
);
```
