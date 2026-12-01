<!-- @aiGenerated Claude -->

# The cngx Way

<aside class="cc-tldr">

Signal-native components for Angular. CDK and Material are opt-in primitives, never the foundation.

</aside>

cngx is a Signal-native composition library for Angular built on plain signals and modern DOM primitives. Only four areas touch `@angular/cdk` (`a11y/focus-trap`, the `DataSource` contract, `@angular/cdk/table` in `@cngx/data-display/treetable`, and the overlay engine in `@cngx/ui/overlay`). Everywhere else, cngx replaces legacy CDK machinery with DOM and Signal primitives:

- Native Popover API and CSS Anchor Positioning instead of `cdk/overlay` for popovers, menus, and selects.
- Signal-driven listbox, menu, roving tabindex, and active-descendant instead of `ListKeyManager`.
- `createSelectionController<T>` instead of imperative `SelectionModel`.

## Architecture constraints

Every directive and component is audited against [The Three Pillars](the-three-pillars.html):

- **Derivation:** Calculable state is a `computed()` or `linkedSignal()` from a single source of truth. Manual state syncing is forbidden.
- **Communication:** ARIA state (`aria-busy`, `aria-disabled`, `aria-describedby`, `aria-invalid`, live regions) projects from the same Signal graph as the visual UI.
- **Composition:** Single-responsibility directives compose via `hostDirectives`, factories, and DI tokens. No class inheritance, no flag-heavy monoliths.

## Scope boundaries

- **Structural CSS, not visual lock-in.** Components ship layout rules backed by `--cngx-*` custom properties and cascade layers (`@cngx/themes`), plus an opt-in Material M3 bridge and five accessibility preference axes. See [Theming & Preferences](theming-&-preferences.html).
- **UX lifecycle, not entity caching.** NgRx SignalStore, TanStack Query, or `httpResource` own data caching; cngx standardizes the view lifecycle above them via [`CngxAsyncState<T>`](async-state-machine.html).
- **Material instrumentation, not forced rewrites.** Existing Material screens adopt cngx behaviour in place via `[cngxMatStepper]`, `[cngxMatTabs]`, `[cngxMatAccordion]`, and `[cngxMatPaginator]`. See [Instrumentation Pattern](instrumentation-pattern.html).
- **Five-level package hierarchy.** Upward-only imports (`utils` -> `core` -> `common` -> `forms` / `data-display` / `interop` -> `ui`) enforced at lint time by Sheriff and ESLint. See [Layered Design](layered-design.html).
- **Decompose-ready brains and skins.** Organisms separate their HTML/CSS shell from their headless brain (`hostDirectives` + DI contract and factory tokens), with a planned CLI schematic to eject skins in one command. See [Atomic Decompose](atomic-decompose.html).
- **Deterministic tooling.** `@cngx/mcp`, `@cngx/cli`, `@cngx/eslint-plugin`, and `@cngx/doctor` ground both developers and coding agents against the installed release. See [Agent Tooling](agent-tooling.html).

## Documentation map

|Guide|Scope|
|-|-|
|[Install](install.html) / [Update](install/update.html)|Workspace onboarding via `ng add @cngx/core` and lockstep migrations via `ng update`.|
|[The Three Pillars](the-three-pillars.html)|Derivation, communication, and composition contracts.|
|[Layered Design](layered-design.html)|Level 0 - 4 dependency budgets and secondary entry boundaries.|
|[Atomic Decompose](atomic-decompose.html)|Brain-vs-skin seam, template slots, contract tokens, and custom shells.|
|[Theming & Preferences](theming-&-preferences.html)|`@layer cngx.*`, OKLCH tokens, Material M3 bridge, and user preference axes.|
|[Async State Machine](async-state-machine.html) / [Store Bridges](async-state-machine/store-bridges-&-async-observability.html)|`CngxAsyncState<T>`, `resolveAsyncView`, TanStack/NgRx adapters, and shell observability.|
|[Forms & Inputs](forms-&-inputs.html) / [Forms Integration](forms-&-inputs/forms-integration.html)|`<cngx-form-field>`, Signal Forms, Reactive Forms adapters, masks, and selects.|
|[Choosing a Trigger](forms-&-inputs/choosing-a-trigger.html)|ARIA pattern selection across buttons, menus, disclosures, and selects.|
|[Instrumentation Pattern](instrumentation-pattern.html)|Attaching a headless presenter to existing Angular Material markup.|
|[Responsive by Default](responsive-by-default.html)|CSS `@container` breakpoints and custom-property reads.|
|[Localisation](localisation.html) / [RTL Support](localisation/rtl-support.html)|Reactive language packs, screen-reader copy, and automatic RTL mirroring.|
|[Agent Tooling](agent-tooling.html) / [Lint Rules](agent-tooling/lint-rules.html)|`@cngx/mcp`, `@cngx/cli`, `@cngx/doctor`, and `@cngx/eslint-plugin` rules.|
|[Testing](testing.html) / [Error Codes](error-codes.html)|`@cngx/core/testing`, announcement capture, and `CNGXnnnn` diagnostics.|
