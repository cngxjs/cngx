<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/cngx-lockup-full-on-dark.svg">
    <img src="brand/cngx-lockup-full-on-light.svg" alt="cngx, Composable Angular Experience" width="420">
  </picture>
</h1>

[![Docs](https://img.shields.io/badge/docs-reference-blue)](https://cngxjs.github.io/cngx/)
[![Examples](https://img.shields.io/badge/examples-live%20demos-orange)](https://cngxjs.github.io/cngx/examples/)
[![License](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

Signal-native UI composition for Angular 21.1 - 22. Headless atoms, composed organisms, reactive ARIA, and a unified async UX state protocol.

> **State is derived, not managed. Communication is architecture, not an afterthought.**

## At a glance

```html
<cngx-form-field [field]="userForm.role">
  <cngx-select label="Role" [options]="roles()" [commitAction]="saveRole" />
  <cngx-field-errors />
</cngx-form-field>

<button cngxActionButton [action]="publish" pendingLabel="Publishing..." toastSuccess="Published">
  Publish
</button>
```

Neither element needs a `ControlValueAccessor` or a `loading: boolean` flag:

- `CngxSelect` syncs with Signal Forms `Field<T>`, handles optimistic or pessimistic commits with rollback, adapts to a modal bottom sheet on touch, and wires `WAI-ARIA 1.2` combobox state automatically.
- `CngxActionButton` guards concurrent clicks, delays fast-request spinners (`showDelay` / `minDwell`), announces completion to screen readers, and triggers feedback toasts.

## Quickstart

```bash
ng add @cngx/core
```

One run pins the `@cngx/*` packages, wires the CSS theme, configures root providers and ESLint rules, and optionally sets up editor MCP tooling (`--preset=minimal|recommended|full`). Upgrade lockstep releases via `ng update @cngx/core`. See [Install](./core-concepts/install.md) and [Update](./core-concepts/update.md).

Default zero-JS theme (cascade layers, OKLCH system tokens; dark mode follows `prefers-color-scheme` and switches on `[data-color-scheme]` or `.dark` / `.light`):

```css
@import '@cngx/themes/cngx.css';
```

## Why cngx

- **Derive, never sync.** Every derived value, view branch, and ARIA attribute is a `computed()` or `linkedSignal()`. Local state uses no `BehaviorSubject`s and no `any`. Inputs, outputs and queries are signal functions; member decorators (`@Input`, `@ViewChild`, ...) are not used. See [The Three Pillars](./core-concepts/three-pillars.md).
- **Six-phase UX state.** `CngxAsyncState<T>` replaces ad-hoc `loading: boolean` flags with `idle | loading | pending | refreshing | success | error` across 22+ components so refreshes keep stale data on screen and mutations never flash skeletons. Plugs into `httpResource`, NgRx SignalStore, and TanStack Query. See [Async State Machine](./core-concepts/async-state-machine.md).
- **A11y & i18n in the reactive graph.** `aria-busy`, `aria-invalid`, `aria-describedby` (including *why* a control is disabled), and permanent live regions project from the same signals that render the UI. Runtime language packs (`en`, `de`) switch copy, plurals, and `lang`; `<html dir>` follows the active locale, RTL included. See [Localisation](./core-concepts/i18n.md).
- **Responsive by default.** Breakpoints live once in CSS (`@container`); TypeScript reads resolved custom properties, never viewport math. See [Responsive by Default](./core-concepts/responsive-by-default.md).
- **Escape the library trap.** Theme via `--cngx-*` tokens in `@layer cngx.theme`, replace fragments with typed template slots, or mount your own HTML/CSS shell on top of the headless brain (`hostDirectives` + contract tokens) while keyboard, focus, and ARIA stay linked (automated skin-eject schematic planned). See [Theming & Preferences](./core-concepts/theming.md) and [Atomic Decompose](./core-concepts/atomic-decompose.md).

## Plays well with Angular Material

To use cngx with Angular Material, attach a headless presenter directive to the existing Material markup with a single attribute:

```html
<mat-stepper cngxMatStepper [commitAction]="saveStep">
  <mat-step label="Customer">...</mat-step>
  <mat-step label="Payment">...</mat-step>
</mat-stepper>
```

- **Zero template rewrite.** `[cngxMatStepper]`, `[cngxMatTabs]`, `[cngxMatAccordion]`, and `[cngxMatPaginator]` add async commit gating, `CNGX_STATEFUL` toast/banner bridges, and reactive ARIA to native `<mat-*>` tags. See [Instrumentation Pattern](./core-concepts/instrumentation-pattern.md).
- **Reactive Forms & CDK compatible.** Wrap existing controls with `adaptFormControl(...)` and wire `MatTable` via `injectSmartDataSource(...)`. See [Forms Integration](./core-concepts/forms-integration.md).
- **One theme for both.** `@include cngx-material.theme($theme)` maps 60 component bridges onto Material M3 `--mat-sys-*` tokens.

## Packages

Eight packages, 60 secondary entry points, `sideEffects: false`. Upward-only five-level hierarchy enforced by Sheriff. See [Layered Design](./core-concepts/layered-design.md).

|Level|Package|Scope|
|-|-|-|
|`0`|`@cngx/utils`|Framework-agnostic TypeScript helpers (trees, arrays, math). Zero `@angular/*` imports.|
|`1`|`@cngx/core`|Non-rendering Angular primitives: DI tokens, `CngxAsyncState`, selection controller, i18n, a11y preferences.|
|`2`|`@cngx/common`|Single-responsibility atoms & molecules across `a11y`, `interactive`, `popover` (CSS Anchor Positioning), `dialog`, `data`, `chart`, `card`, `layout`, `tabs`, `stepper`.|
|`3`|`@cngx/forms`|Signal-Forms-first `field`, `input` (masks, numeric, phone), `validators`, 9 `select` composites, `filter-builder`. Zero CDK.|
|`3`|`@cngx/data-display`|`treetable` organism backed by `@angular/cdk/table` and orthogonal sort/filter/paginate primitives.|
|`3`|`@cngx/interop`|Adapters projecting TanStack Query (`fromQuery`) and NgRx SignalStore (`withCngxAsyncState`) onto `CngxAsyncState`.|
|`4`|`@cngx/ui`|27 organism entries (`sidenav`, `nav-rail`, `feedback`, `stepper`, `tabs`, `command-palette`, `action-button`, ...) plus opt-in `mat-*` bridges.|
|`-`|`@cngx/themes`|Plain-CSS default theme (`cngx.css`) and Material M3 SCSS bridges.|

## Agent & Developer Tooling

cngx ships tooling that answers API questions from the installed release, for developers and LLM coding agents. See [Agent Tooling](./core-concepts/agent-tooling.md).

|Package|Role|
|-|-|
|`@cngx/mcp`|Offline stdio MCP server (`npx @cngx/mcp`): typed API, slots, CSS/DI tokens, live StackBlitz/demo links, error codes, and cross-version `migrate_usage` diffs.|
|`@cngx/cli`|Terminal and CI interface over the same query core (`npx @cngx/cli api CngxSelect`, `explain CNGX0001`).|
|`@cngx/eslint-plugin`|Flat-config static rules enforcing Signal hygiene and wiring contracts. See [Lint Rules](./core-concepts/lint-rules.md).|
|`@cngx/doctor`|Project-wide wiring scanner and guard hook.|

Claude Code plugin (bundles MCP, skills, consumer agents, and session version grounding): `/plugin marketplace add cngxjs/cngx`.

## Contributing & License

```bash
npm install
npm start            # live examples app on http://localhost:4200
npm run docs:serve   # compodocx API reference & playgrounds on http://localhost:8080
npm test             # vitest across all libraries
```

MIT. Contributions require a signed CLA - see [CONTRIBUTING.md](./CONTRIBUTING.md#contributor-license-agreement).
