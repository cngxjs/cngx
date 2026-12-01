<!-- @aiGenerated Claude -->

# The cngx Way

<aside class="cc-tldr">

Signal-native components for Angular. CDK and Material are opt-in primitives, never the foundation.

</aside>

cngx is a Signal-native composition library for Angular. Declarative, communicative by construction, built on plain signals and modern DOM.

Only a handful of source files touch `@angular/cdk` (focus-trap, the `DataSource` contract, `@angular/cdk/table` in `@cngx/data-display/treetable`, and the overlay engine in `@cngx/ui/overlay`). Where Angular's first-party utilities carry legacy weight, cngx ships Signal- and DOM-native primitives instead:

- Native Popover API + CSS Anchor Positioning instead of `cdk/overlay` for popovers, menus, and selects
- Signal-driven listbox, menu, roving tabindex, and active-descendant instead of `ListKeyManager`
- `createSelectionController<T>` instead of imperative `SelectionModel`

---

## Manifest

> **State is derived, not managed - and communication is architecture, not an afterthought.**

Every directive and component is audited against three hard constraints (see [The Three Pillars](the-three-pillars.html)):

- **Derivation:** Every calculable value is a `computed()` from a single source of truth. No manual state syncing.
- **Communication:** ARIA state (`aria-busy`, `aria-disabled`, `aria-describedby`, `aria-invalid`, live regions) is derived in the same Signal graph as the visual UI.
- **Composition:** Small, single-responsibility directives composed via `hostDirectives`, factories, and DI tokens - never class inheritance or flag-heavy God-components.

---

## What cngx is not

- **Not a rigid style kit.** Components ship structural CSS backed by `--cngx-*` custom properties and cascade layers (`@cngx/themes`). No opinionated visual chrome to fight against, plus an opt-in Material M3 bridge.
- **Not a global state store.** Stores like NgRx SignalStore, TanStack Query, or `httpResource` own entity caching; cngx sits one layer above and standardizes the UX lifecycle via [`CngxAsyncState<T>`](async-state-machine.html).
- **Not an Angular Material replacement.** Existing Material screens can adopt cngx behaviour in place via single-attribute bridges (`[cngxMatStepper]`, `[cngxMatTabs]`, `[cngxMatAccordion]`, `[cngxMatPaginator]`). See [Instrumentation Pattern](instrumentation-pattern.html).

---

## What cngx is

- **A five-level, upward-only package hierarchy** (`utils` -> `core` -> `common` -> `forms` / `data-display` / `interop` -> `ui`), mechanically enforced at lint time by Sheriff and ESLint. See [Layered Design](layered-design.html).
- **Decompose-ready by construction.** Atoms and molecules compose into organisms whose **skin** (template + CSS) separates cleanly from their **brain** (`hostDirectives` + DI contract and factory tokens), eliminating vendor lock-in. See [Atomic Decompose](atomic-decompose.html).
- **Grounded for humans and coding agents.** Shipped alongside `@cngx/mcp`, `@cngx/cli`, `@cngx/eslint-plugin`, and `@cngx/doctor` so neither teams nor LLMs guess APIs. See [Agent Tooling](agent-tooling.html).

---

## Documentation Map

|Chapter|Focus|
|-|-|
|[Install](install.html) / [Update](update.html)|Onboarding via `ng add @cngx/core` and lockstep migrations via `ng update`.|
|[The Three Pillars](the-three-pillars.html)|Non-negotiable rules for derivation, communication, and composition.|
|[Layered Design](layered-design.html)|Sheriff dependency budgets (Level 0 - 4) and skin/story ownership rules.|
|[Atomic Decompose](atomic-decompose.html)|The brain-vs-skin seam, template slots, and contract tokens.|
|[Signal-First Internals](signal-first-internals.html) / [Hook Selection](signal-hook-selection.html)|Operational rules for `computed`, `linkedSignal`, `effect`, `untracked`, and equality.|
|[Async State Machine](async-state-machine.html) / [Store Bridges](store-bridges-&-async-observability.html)|The six-phase `CngxAsyncState<T>` protocol, TanStack/NgRx adapters, and shell observability.|
|[Forms & Inputs](forms-&-inputs.html) / [Forms Integration](forms-integration.html)|`<cngx-form-field>`, Signal Forms, Reactive Forms adapters, masks, and selects.|
|[Choosing a Trigger](choosing-a-trigger.html)|Picking the right ARIA pattern across buttons, menus, disclosures, and selects.|
|[Instrumentation Pattern](instrumentation-pattern.html)|Attaching a Signal-native presenter brain to existing Angular Material markup.|
|[Responsive by Default](responsive-by-default.html) / [RTL Support](rtl-support.html)|CSS `@container` breakpoints and automatic right-to-left mirroring.|
|[Localisation](localisation.html)|Reactive language packs (`en`, `de`, custom) and screen-reader copy resolution.|
|[Testing](testing.html) / [Lint Rules](lint-rules.html)|Deterministic specs (`@cngx/core/testing`), announcement capture, and ESLint rules.|
|[Agent Tooling](agent-tooling.html) / [Error Codes](error-codes.html)|`@cngx/mcp`, `@cngx/cli`, `@cngx/doctor`, and `CNGXnnnn` diagnostics.|
