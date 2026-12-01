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

---

## Skin and story ownership

The level rules above govern TypeScript imports. Stylesheets and stories can violate the same boundaries without a single `import` statement (for example, a base skin targeting a higher-level consumer class). Seven rules close that gap:

### S0 - Opt in to a skin by class

A base skin is switched on by a class, never by the directive's attribute. An organism whose template writes the directive carries the attribute too, so an attribute selector reaches into it. Every element the skin paints carries the skin's class itself; an attribute may only narrow a compound that has the class (`.cngx-menu[cngxMenu]`). A class on an ancestor or an `@scope (.cngx-x)` root does not count: an organism inside the opted-in container still carries the attribute. The one exception is a reset that only neutralises browser chrome: it may key on the attribute inside `:where()`, at zero specificity, so every owner's own paint wins against it (the bare-popover reset in `cngx-popover.css`).

- Violation: `cngx-accordion.css` keyed every rule on `[cngxAccordion]` and `[cngxAccordionPanel]`. `CngxAccordionItem` and the data-grid-accordion row write `cngxAccordionPanel` in their templates, so both got the skin's `::after` twisty and header gap, and each carried a compensation (`0dcb48e36`, `936ba0334`).
- Fix: the skin keys on `.cngx-accordion`, `.cngx-accordion__header` and `.cngx-accordion__region`. A consumer opts in by adding the classes; the organisms add none of them and dropped their compensations.

### S1 - Select only what you own

A skin selector's subject is an element its artifact owns: its own parts, or children its contract names. It never names an artifact of a higher level or an independent sibling; a foreign artifact is reached through its public tokens. The inverse counts too: a base must not exclude a known consumer by class.

- Violation: the bare-popover reset in `cngx-popover.css` excluded `.cngx-select__panel` and `.cngx-tab-overflow__panel`, classes of level 3 and level 4. The menu skin stripped its own surface inside `.cngx-popover-panel`, a sibling entry it does not import.
- Fix: the reset runs at `:where([cngxPopover])` zero specificity and names no consumer; every surface that paints itself wins by specificity (#822). The menu skin drops the strip; the breadcrumb overflow menu zeroes the menu surface tokens on its own class (#823).

### S2 - State travels to the owner

When a parent needs a child to look different, the child's owner offers a hook: an attribute its own directive writes, or a token. The parent sets the hook; it does not restyle the child.

- Violation: the async paint in `cngx-async.css` dimmed every pending host, so it excluded `.cngx-button` with `:not(:where(.cngx-button))` to keep the button's own busy treatment.
- Fix: the async paint offers `--cngx-async-pending-opacity`, and the button sets it to `1` on its own host (#834). The accordion skin's `--cngx-accordion-twisty-display` is the same kind of hook, for a consumer that projects its own icon.

### S3 - One visual rule exists once

A rule that paints the same thing lives in one place. The test is "same rule", not "same purpose": diff the bodies before merging copies.

- Violation: `.cngx-sr-only` is declared in `projects/core/theming/utilities.css` and again, with an identical body, in component stylesheets of `common`, `forms` and `ui`.
- Kept on purpose: the context-menu divider (`projects/ui/context-menu/context-menu.component.css`) has the purpose of the menu separator but its own tokens (`--cngx-context-menu-separator-*`). It is a different rule, not a copy.

### S4 - Containers do not pad their content

A container molecule sets no padding or gap for its content. An element atom styles its own inner box.

- Violation: during the sidebar consolidation, `cngx-sidebar.css` made the nav header and footer sticky and set the rail `gap` on nav rows inside the sidebar.
- Fix: the sidebar skin styles the sidebar box only (surface, border on the content side, peek shadow) and selects nothing inside it. Nav rows crop themselves on a rail under `[cngxNavRailed]` in `cngx-nav.css` (#812).

### S5 - A story lives with the contract it teaches

A story sits in the folder of the artifact whose contract it teaches. Its `apiComponents` lists no artifact of a higher level or an independent sibling, except three neutral symbols: the layout primitives `CngxStack` and `CngxGrid`, and `CngxFormBridge`, the one Reactive Forms bridge, which attaches by `[formControl]` to whatever control the story teaches. Full compositions live with the organism.

Two homes need a carrier. Stories under `examples/stories/core/**` are exempt: core renders nothing. A `forms/field` story may list the same-level control that imports the field (the input or select the field contract runs on), because the field renders no value control of its own. Anywhere else, a carrier the demo only renders around the taught artifact (a reference, slot content) is imported but not listed.

- Violation: `common/data/paginate-list/bridge-announce-page-changes` listed `CngxMatPaginator`, a level 4 bridge, from a level 2 folder.
- Fix: the story moved to `ui/mat-paginator/`, the folder of the bridge it teaches (#836).

### S6 - Exceptions are guard rows

An exception to S0, S1 or S5 exists only as a row in the guard, with exact counts and a written reason. A row whose hits are gone fails as stale, so the list only shrinks.

- Violation: the popover reset's exclusions were explained in the `cngx-popover.css` overview comment ("the styled surfaces are excluded by class"). No guard, no review step and no debt entry knew about them.
- Fix: a row in `SKIN_OPT_IN_EXEMPT`, `SKIN_OWNERSHIP_EXEMPT` or `STORY_OWNERSHIP_EXEMPT` (`{ file, selector, count, reason }` or `{ file, symbol, reason }`). The last two are empty today; `SKIN_OPT_IN_EXEMPT` lists the attribute-keyed skins, each with the library templates that write the attribute and what the skin does there.

S0, S1 and S5 are enforced by `scripts/__tests__/skin-ownership-guard.test.mjs`.

---

## Secondary entries & build pipeline

Every library ships via `ng-packagr` with `sideEffects: false`. Each feature folder is its own secondary entry point with a dedicated `public-api.ts` contract (`@cngx/common/interactive`, `@cngx/forms/select`, `@cngx/ui/sidenav`).

- **Path aliases:** `tsconfig.base.json` is the single source of truth; each `tsconfig.lib.json` redirects intra-lib cross-entry imports to built `dist/<lib>/types/*.d.ts` declarations.
- **Build pipeline (`npm run build:libs`):** `utils -> core -> common -> interop -> forms -> data-display -> ui -> themes`.
- **Sheriff auto-classification:** `<entry>` wildcards in `sheriff.config.ts` classify new secondary entries automatically; only adding a brand-new top-level library requires a rule update.
