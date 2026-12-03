<!-- @aiGenerated Claude -->

# Install

<aside class="cc-tldr">

Run `ng add @cngx/core`. One run pins the `@cngx/*` packages, wires the CSS theme, configures root providers and ESLint rules, records its steps in `.cngx/install.json`, and installs once at the end. Repeating it is a no-op.

</aside>

```bash
ng add @cngx/core
```

`@cngx/core` owns workspace onboarding; the other library packages (`utils`, `common`, `interop`, `forms`, `data-display`, `ui`, `themes`) delegate to it. On a fresh workspace without `@angular/cdk`, start with `ng add @cngx/core`: it declares the CDK at your Angular range, while installing another `@cngx/*` package first resolves the CDK to the next Angular major and stops with `ERESOLVE`.

## Presets

|Preset|What it configures|
|-|-|
|`minimal`|Packages only (`provideDirection('rtl')` added only on RTL source locales).|
|`recommended` (default)|Packages, CSS theme (or Material M3 bridge), a11y preference providers, and ESLint rules.|
|`full`|`recommended` plus feedback services/outlets, Floating UI fallback, starter page on untouched `ng new` apps, and editor MCP setup.|

```bash
ng add @cngx/core --preset=minimal
```

## Manual install

Install `@angular/cdk` (and `@angular/material` if using `mat-*` bridges) at your Angular major first so npm does not resolve CDK to a higher Angular major:

```bash
npm install @angular/cdk@^21     # match your Angular major: ^21 or ^22
npm install @cngx/ui @cngx/themes
```

Import the default theme once in your global stylesheet and add root providers in `app.config.ts` (see [Theming & Preferences](theming-&-preferences.html)):

```css
@import '@cngx/themes/cngx.css';
```

After onboarding or manual setup, verify project-wide wiring:

```bash
npx @cngx/doctor
```

## Flags

Every prompt has a CLI flag; passing a flag skips its question.

|Flag|Values|Effect|
|-|-|-|
|`--project`|`angular.json` project|Target application (`defaultProject`, else first application).|
|`--preset`|`minimal`, `recommended`, `full`|Onboarding preset.|
|`--libs`|`utils,core,common,interop,forms,data-display,ui`|Comma-separated package list (default: all).|
|`--theme`|`cngx`, `material`, `none`|Theme setup (`@cngx/themes` requires `core`, `common`, `forms`, `data-display`, `ui`).|
|`--i18n`|`en`, `de`|Built-in language pack.|
|`--runtime-switch`|boolean|Export a writable `cngxLanguagePack` signal (`--i18n de`).|
|`--lint`|boolean|Spread `@cngx/eslint-plugin` into `eslint.config.*`.|
|`--a11y-preferences`|boolean|Install density, text scale, motion, contrast, and touch-target axes with persistence.|
|`--feedback`|boolean|Provide root feedback services and place toast/banner outlets (requires `@cngx/ui`).|
|`--floating-fallback`|boolean|Install `@floating-ui/dom` and provide popover fallback (requires `@cngx/common`).|
|`--starter`|boolean|Replace untouched `ng new` standalone welcome page (default on in `full`).|
|`--ai-tools`|`claude,cursor,vscode`|Configure `@cngx/mcp` and agent instructions for selected editors.|
|`--yes`|boolean|Skip `Apply these changes?` confirmation on existing apps.|
|`--prompts`|boolean|`--no-prompts` disables schematic questions (same as `--interactive=false` or `--defaults`).|
|`--quiet`|boolean|Print summary only.|

CI / non-interactive run:

```bash
ng add @cngx/core --preset=recommended --no-prompts --yes --skip-confirmation
```

## Supported Angular versions

- **Angular & CDK:** `>=21.1.0 <23.0.0` (`21.1` floor required for Signal Forms `[formField]` and `focusBoundControl()`). Preflight refuses `<21.1` and warns on `>=23`.
- **Optional NgRx peer:** `@ngrx/signals` `^21.0.0 || ^22.0.0`.
- **Node:** `^20.19 || ^22.12 || >=24` (Angular 21) or `^22.22.3 || ^24.15 || >=26` (Angular 22).

## AI tooling

Selecting editors via prompt, `--ai-tools`, or `--preset=full` registers `@cngx/mcp`, writes `.cngx/README.md`, and appends a `<!-- cngx:agents -->` grounding block:

|Editor|MCP config|Instructions|
|-|-|-|
|Claude Code|`.mcp.json`|`CLAUDE.md` (root or `.claude/`) when present, else `AGENTS.md`|
|Cursor|`.cursor/mcp.json`|`AGENTS.md`|
|VS Code|`.vscode/mcp.json`|`AGENTS.md`|

Removing the MCP entry or block is remembered across re-runs until re-enabled via `--ai-tools`. See [Agent Tooling](agent-tooling.html).

## Re-running, `--dry-run`, & `.cngx/install.json`

- **Add features later:** `ng add @cngx/core --feedback` (satisfied steps skip; installed `@cngx/*` packages are never removed). To remove one, delete it from `package.json` and from `projects.<name>.answers.libs` in `.cngx/install.json`.
- **Upgrade releases:** Always use `ng update @cngx/core`, never `ng add @cngx/<pkg>@<newer>` (see [Update](install/update.html)).
- **Preview plan:** Once `@cngx/core` is in `node_modules`, run `ng g @cngx/core:ng-add --dry-run`.
- **Install manifest:** Commit `.cngx/install.json` so `ng update` can re-verify theme imports and MCP pins across workspace projects. Unreadable manifests are backed up to `.cngx/install.json.unreadable`.

<details class="cc-details">
<summary>Files written by ng add (11 targets)</summary>
<div class="cc-details-body">

|Target|When|What|
|-|-|-|
|`package.json`|always|Pinned `@cngx/*` packages, matched `@angular/cdk`, and selected dev/optional peers.|
|Global styles|theme chosen|`@import '@cngx/themes/cngx.css';` ahead of cngx layers.|
|`cngx-layers.css`|theme chosen, app already uses Tailwind v4|Declares `@layer theme, base, cngx, components, utilities;` before `@import 'tailwindcss'`. See [Tailwind](#tailwind).|
|`src/cngx-theme.css`|`cngx` theme|Commented-out `--cngx-*` system token overrides.|
|`src/cngx-theme.scss`|`material` theme|Maps Material M3 `--mat-sys-*` tokens onto `--cngx-*` tokens.|
|`angular.json`|theme / starter|Adds theme stylesheet (and raises initial budget `500 kB -> 560 kB` with starter).|
|App config / `NgModule` / `main.ts`|per answer|Registers selected `provide*` root installers.|
|Root component & `app.spec.ts`|feedback|Inserts `<cngx-banner-outlet />` and `<cngx-toast-outlet />` on safe scaffolds (see [Outlets left to you](#outlets-left-to-you)).|
|Starter files & `public/favicon.svg`|`full` / `--starter`|Replaces untouched `ng new` standalone welcome page (see [The starter page](#the-starter-page)).|
|`cngx-language.ts`|`de` + runtime switch|Exports writable `cngxLanguagePack` signal.|
|`eslint.config.*`|lint rules|Spreads `...cngx.configs.recommended` (ESLint >= 9 + template parser).|

</div>
</details>

## Troubleshooting reference

### Tailwind

cngx does not install Tailwind and does not use it. `ng add` only detects an app that already has Tailwind v4 and fixes the layer order. Tailwind v4 declares its layers in the body of `@import 'tailwindcss'`, which bundlers place after every imported file, so Tailwind Preflight would land above the cngx layers and reset component padding and borders. `ng add` therefore writes `cngx-layers.css` and imports it first:

```scss
@import './cngx-layers.css'; /* @layer theme, base, cngx, components, utilities; */
@import 'tailwindcss';
@import '@cngx/themes/cngx.css';
```

Preflight stays below cngx, Tailwind utilities and `app` styles win above it. Tailwind v3 emits unlayered rules that override every `@layer`; `ng add` leaves a note recommending v4.

### Package managers without peer auto-install, and `@cngx/utils`

Package managers with peer auto-install disabled, as well as `ng add @cngx/utils` (which has no `@cngx/core` peer), install `@cngx/core` first and run `@cngx/core:ng-add` as a follow-up task.

### The starter page

`--preset=full` (or `--starter`) writes the starter page only on untouched standalone Angular CLI 21/22 `ng new` scaffolds when `@cngx/common` and `@cngx/ui` are selected. Written files carry a `cngx:fingerprint` comment so user edits are never overwritten.

### Starter left out

When the workspace differs from an untouched `ng new` scaffold, cngx leaves the app untouched and prints one of the following notes (`<file>` names the mismatch):

<details class="cc-details">
<summary>All 9 starter skip diagnostics</summary>
<div class="cc-details-body">

- `the starter composes @cngx/common and @cngx/ui; select both to get it`
- `<file>, its template or its stylesheet is not the untouched ng new scaffold, so the starter is not written over it`
- `<file> is not the untouched ng new global stylesheet, so the starter, whose page styles go there, is not written`
- `the build lists no global stylesheet, so the starter, whose page styles go there, is not written`
- `<file> is not the untouched ng new spec, so the starter, which replaces the page that spec renders, is not written`
- `<file> holds the cngx starter of an earlier run with other answers; cngx does not rewrite it`
- `<file> is not the untouched ng new file, so the starter leaves its icon link and favicon.svg alone`
- `<file> exists and is not the cngx favicon, so the starter leaves it and the icon link alone`
- `the build copies no public folder, so the starter leaves the icon link and favicon.svg alone`

</div>
</details>

### Outlets left to you

cngx places `<cngx-banner-outlet />` and `<cngx-toast-outlet />` only when the edit round-trips cleanly in memory and keeps the root spec green. Otherwise it writes nothing and prints the manual snippet with one of these diagnostics:

<details class="cc-details">
<summary>All 21 outlet skip diagnostics</summary>
<div class="cc-details-body">

- `<file> does not exist`
- `<file> has no bootstrapApplication(<Component>) or bootstrapModule(<NgModule>) call cngx can read`
- `<Class>, bootstrapped from <file>, is declared neither there nor in a file a relative import leads to`
- `<Class> in <file> has no @NgModule decorator`
- `the @NgModule decorator of <Class> in <file> lists no bootstrap component`
- `<Class> in <file> has no @Component decorator`
- `the decorator of <Class> in <file> takes no object literal`
- `the decorator of <Class> in <file> holds a spread, a computed key or a numeric key, so cngx cannot tell what it sets`
- `the decorator of <Class> in <file> is written twice or sets a property more than once`
- `the @Component decorator of <Class> in <file> sets neither template nor templateUrl`
- `the @Component decorator of <Class> in <file> sets both template and templateUrl`
- `the template or templateUrl of <Class> in <file> is not a string literal`
- `the inline template of <Class> in <file> interpolates ${...}, which cngx does not edit as text`
- `<file>, the templateUrl of <Class>, does not exist`
- `the template of <Class> in <file> does not parse as an Angular template`
- `the inline template of <Class> in <file> is a quoted string, which cngx does not rewrite into a multi-line template`
- `the imports of <Class> in <file> are not a plain array literal`
- `<file> does not parse as TypeScript, so cngx edits neither it nor <Class>`
- `<Class> in <file> is bound to something other than the <Class> class of @cngx/ui/feedback`
- `<file> is not an untouched ng new spec, so cngx places no outlet a TestBed there may lack`
- `<file> belongs to an NgModule app without @angular/build 21.x or 22.x at 22.3.0 or later installed; on 22.2 and on 22.3 prereleases its unit-test builder compiles the root component there without its NgModule (angular/angular-cli#34231, fixed in 22.3.0), and cngx proves the outlets on 22.x only from 22.3.0, so cngx places no outlet` (`import './app-module';` in the spec works around the CLI builder bug).

</div>
</details>
