<!-- @aiGenerated Claude -->

# Layered Design

<aside class="cc-tldr">

Five levels. Imports flow upward only. Sheriff and ESLint enforce it at lint time.

</aside>

cngx is organized into five levels (0 through 4). Each level has a specific dependency budget, a specific scope, and a specific reason to exist:

- **Sheriff** (`sheriff.config.ts`) enforces per-library import allow-lists.
- **ESLint** (`no-restricted-imports` in `eslint.config.js`) enforces external-package boundaries Sheriff cannot express.

A cross-level violation fails CI lint.

---

## The five levels

|Level|Library|Scope & dependency budget|
|-|-|-|
|0|`@cngx/utils`|Framework-agnostic TypeScript helpers (trees, arrays, math, RxJS interop). Zero `@angular/*` imports; unit-testable on bare Node and safe for any SSR environment.|
|1|`@cngx/core`|Non-rendering Angular primitives: DI tokens, `CngxAsyncState` kernel, `createTransitionTracker`, `createSelectionController`, i18n, bidi, and preference axes. Zero CDK.|
|2|`@cngx/common`|Single-responsibility atoms, molecules, and domain-neutral organisms (`a11y`, `interactive`, `popover`, `display`, `card`, `data`, `dialog`, `layout`, `chart`, `tabs`, `stepper`). CDK appears in only two spots (`a11y/focus-trap` and `data/data-source`). Never imports `@angular/material`.|
|3|`@cngx/forms`, `@cngx/data-display`, `@cngx/interop`|Feature-domain organisms and external async bridges. `@cngx/forms` (`field`, `controls`, `validators`, `input`, 9 `select` composites, `filter-builder`) has zero CDK touchpoints. `@cngx/data-display/treetable` builds on `@angular/cdk/table` with Signal models. `@cngx/interop` projects TanStack Query (`query`) and NgRx SignalStore (`signals`) onto `CngxAsyncState` via optional peers. Material is forbidden across all three.|
|4|`@cngx/ui`|Organism layer across 27 secondary entries. CDK is opt-in per entry (`overlay`, `sidenav`), and `@angular/material` is isolated strictly to the four bridges `mat-accordion`, `mat-paginator`, `mat-stepper`, and `mat-tabs`.|

### Dependency direction

Imports flow strictly upward: Level N may import Levels 0 through N-1, never N+1 or higher.

<div>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 640" width="100%">
  <title>@cngx package dependency graph</title>
  <desc>Seven published packages. ui at the top in L4, forms / interop / data-display in L3, common in L2, core in L1, utils at the base in L0. Arrows point downward, encoding import direction.</desc>
  <defs>
    <marker id="arrow-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M2 1L8 5L2 9" fill="none" stroke="#1D9E75" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
    <marker id="arrow-gray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M2 1L8 5L2 9" fill="none" stroke="#7F7C70" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
  </defs>
  <g font-family="-apple-system, system-ui, sans-serif" font-size="12" fill="#85827A" opacity="0.7" text-anchor="middle" dominant-baseline="central">
    <text x="56" y="88">L4</text>
    <text x="56" y="208">L3</text>
    <text x="56" y="328">L2</text>
    <text x="56" y="448">L1</text>
    <text x="56" y="568">L0</text>
  </g>
  <g stroke="#9A978C" stroke-opacity="0.4" stroke-width="0.5" stroke-dasharray="4,6">
    <line x1="76" y1="148" x2="624" y2="148"/>
    <line x1="76" y1="268" x2="624" y2="268"/>
    <line x1="76" y1="388" x2="624" y2="388"/>
    <line x1="76" y1="508" x2="624" y2="508"/>
  </g>
  <g fill="none" stroke-width="1">
    <line x1="270" y1="116" x2="170" y2="180" stroke="#1D9E75" stroke-opacity="0.7" marker-end="url(#arrow-teal)"/>
    <line x1="340" y1="116" x2="340" y2="180" stroke="#1D9E75" stroke-opacity="0.7" marker-end="url(#arrow-teal)"/>
    <line x1="410" y1="116" x2="510" y2="180" stroke="#1D9E75" stroke-opacity="0.7" marker-end="url(#arrow-teal)"/>
    <line x1="110" y1="236" x2="300" y2="300" stroke="#7F7C70" stroke-opacity="0.55" marker-end="url(#arrow-gray)"/>
    <line x1="570" y1="236" x2="380" y2="300" stroke="#7F7C70" stroke-opacity="0.55" marker-end="url(#arrow-gray)"/>
    <line x1="340" y1="236" x2="340" y2="300" stroke="#7F7C70" stroke-opacity="0.55" marker-end="url(#arrow-gray)"/>
    <line x1="340" y1="356" x2="340" y2="420" stroke="#7F7C70" stroke-opacity="0.55" marker-end="url(#arrow-gray)"/>
    <line x1="340" y1="476" x2="340" y2="540" stroke="#7F7C70" stroke-opacity="0.55" marker-end="url(#arrow-gray)"/>
  </g>
  <g font-family="-apple-system, system-ui, sans-serif" text-anchor="middle" dominant-baseline="central">
    <g>
      <rect x="240" y="60" width="200" height="56" rx="8" fill="#085041" stroke="#5DCAA5" stroke-width="0.5"/>
      <text x="340" y="82" font-size="14" font-weight="500" fill="#9FE1CB">@cngx/ui</text>
      <text x="340" y="100" font-size="12" fill="#5DCAA5">Organisms, CDK/Material opt-in</text>
    </g>
    <g>
      <rect x="10" y="180" width="200" height="56" rx="8" fill="#3C3489" stroke="#AFA9EC" stroke-width="0.5"/>
      <text x="110" y="202" font-size="14" font-weight="500" fill="#CECBF6">@cngx/forms</text>
      <text x="110" y="220" font-size="12" fill="#AFA9EC">Selects, validators, field</text>
    </g>
    <g>
      <rect x="240" y="180" width="200" height="56" rx="8" fill="#3C3489" stroke="#AFA9EC" stroke-width="0.5"/>
      <text x="340" y="202" font-size="14" font-weight="500" fill="#CECBF6">@cngx/interop</text>
      <text x="340" y="220" font-size="12" fill="#AFA9EC">TanStack, NgRx bridges</text>
    </g>
    <g>
      <rect x="470" y="180" width="200" height="56" rx="8" fill="#3C3489" stroke="#AFA9EC" stroke-width="0.5"/>
      <text x="570" y="202" font-size="14" font-weight="500" fill="#CECBF6">@cngx/data-display</text>
      <text x="570" y="220" font-size="12" fill="#AFA9EC">Treetable, cdk/table</text>
    </g>
    <g>
      <rect x="240" y="300" width="200" height="56" rx="8" fill="#712B13" stroke="#F0997B" stroke-width="0.5"/>
      <text x="340" y="322" font-size="14" font-weight="500" fill="#F5C4B3">@cngx/common</text>
      <text x="340" y="340" font-size="12" fill="#F0997B">Atoms + molecules, signals</text>
    </g>
    <g>
      <rect x="240" y="420" width="200" height="56" rx="8" fill="#444441" stroke="#B4B2A9" stroke-width="0.5"/>
      <text x="340" y="442" font-size="14" font-weight="500" fill="#D3D1C7">@cngx/core</text>
      <text x="340" y="460" font-size="12" fill="#B4B2A9">Tokens, primitives, async</text>
    </g>
    <g>
      <rect x="240" y="540" width="200" height="56" rx="8" fill="#444441" stroke="#B4B2A9" stroke-width="0.5"/>
      <text x="340" y="562" font-size="14" font-weight="500" fill="#D3D1C7">@cngx/utils</text>
      <text x="340" y="580" font-size="12" fill="#B4B2A9">Pure TS, tree, signals</text>
    </g>
  </g>
</svg>
</div>

---

## Placement & insulation rules

A library is defined by **what it hosts**, not by which toolkit it happens to touch:

- **Atoms and molecules belong in `@cngx/common`**, never `@cngx/ui`. An entry lives in `@cngx/ui` because it is an organism, not because it uses CDK or Material.
- **Domain organisms live in their domain lib.** A tabular/tree organism without a Material dependency belongs in `@cngx/data-display`, not `@cngx/ui`; a forms organism belongs in `@cngx/forms`.
- **Material drift is quarantined.** Because `@angular/material` is banned below Level 4, every Material bridge (`mat-accordion`, `mat-paginator`, `mat-stepper`, `mat-tabs`) reuses the headless Level-2 presenter brain of its pure-cngx twin without risking Material imports leaking into `@cngx/common`. See [Instrumentation Pattern](instrumentation-pattern.html).

Within a library, units compose from **Atom** (single-behaviour directive) -> **Molecule** (coordinated atoms) -> **Organism** (self-contained feature with template and skin). Only organisms are decompose-eligible; see [Atomic Decompose](atomic-decompose.html).

## Secondary entry points

Every library ships via `ng-packagr` with `sideEffects: false`. Each feature folder is its own secondary entry point with an explicit `public-api.ts` contract (`@cngx/common/interactive`, `@cngx/forms/select`, `@cngx/ui/sidenav`), so unused features tree-shake completely out of application bundles.
