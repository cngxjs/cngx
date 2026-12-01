<!-- @aiGenerated Claude -->

# Install

<aside class="cc-tldr">

Run `ng add @cngx/core`. One run pins the `@cngx/*` packages, wires the CSS theme, configures root providers and ESLint rules, records its steps in `.cngx/install.json`, and installs once at the end. Repeating it is a no-op.

</aside>

```bash
ng add @cngx/core
```

`@cngx/core` owns workspace onboarding; the other library packages (`utils`, `common`, `interop`, `forms`, `data-display`, `ui`, `themes`) delegate to it (`@cngx/mcp`, `@cngx/eslint-plugin`, and `@cngx/doctor` are standalone dev tools). Naming a specific library (`ng add @cngx/forms --libs core`) installs and records both `core` and `forms`. On a fresh app without `@angular/cdk`, start with `ng add @cngx/core` (see [Supported Angular versions](#supported-angular-versions)).

## Presets

|Preset|What it sets up|
|-|-|
|`minimal`|Packages only. No theme, no lint rules, and no providers apart from `provideDirection('rtl')` for an RTL source locale.|
|`recommended` (default)|Packages, theme (`@cngx/themes/cngx.css` or Material M3 bridge), accessibility preference providers, and ESLint rules.|
|`full`|`recommended` plus root feedback services and outlets (toasts, alerts, banners), Floating UI popover fallback, the cngx starter page on untouched `ng new` apps, and MCP setup for detected editor folders (`--i18n de` adds the German pack).|

```bash
ng add @cngx/core --preset=minimal
```

## Manual install

Without the schematic, install `@angular/cdk` (and `@angular/material` if you use a `mat-*` bridge) at your Angular major first, then the `@cngx/*` packages you import:

```bash
npm install @angular/cdk@^21     # match your Angular major: ^21 or ^22
npm install @cngx/ui @cngx/themes
```

Installing both in a single `npm install` command can resolve `@angular/cdk` to the highest major allowed by cngx's peer range (`21.1 - 22.x`), causing `ERESOLVE` on Angular 21 workspaces.

Import the default theme once in your global stylesheet:

```css
@import '@cngx/themes/cngx.css';
```

Register the root providers your app uses in `app.config.ts` (for example `provideA11yPreferences(withPersistence())` from `@cngx/core` and `provideFeedback(withToasts())` from `@cngx/ui/feedback`; see [Theming & Preferences](theming-&-preferences.html)).

## Flags

Every interactive prompt has a CLI flag. Passing a flag skips its question.

|Flag|Values|Effect|
|-|-|-|
|`--project`|project name from `angular.json`|Target application (`defaultProject`, else first application).|
|`--preset`|`minimal`, `recommended`, `full`|Onboarding preset.|
|`--libs`|`utils,core,common,interop,forms,data-display,ui`|Comma-separated packages to install (default: all). `@cngx/themes` requires `core`, `common`, `forms`, `data-display`, and `ui`.|
|`--theme`|`cngx`, `material`, `none`|Generated theme setup.|
|`--i18n`|`en`, `de`|Built-in language pack.|
|`--runtime-switch`|`--runtime-switch`, `--no-runtime-switch`|Export a writable `cngxLanguagePack` signal for runtime switching.|
|`--lint`|`--lint`, `--no-lint`|Spread `@cngx/eslint-plugin` into the ESLint flat config.|
|`--a11y-preferences`|`--a11y-preferences`, `--no-a11y-preferences`|Install density, text scale, motion, contrast, and touch-target axes with persistence.|
|`--feedback`|`--feedback`, `--no-feedback`|Provide toasts, alerts, and banners at root and place outlets (requires `@cngx/ui`).|
|`--floating-fallback`|`--floating-fallback`, `--no-floating-fallback`|Install `@floating-ui/dom` and provide popover positioning fallback (requires `@cngx/common`).|
|`--starter`|`--starter`, `--no-starter`|Replace an untouched `ng new` standalone welcome page with the cngx starter page (default on in `full`).|
|`--ai-tools`|`claude,cursor,vscode`|Comma-separated editors to configure with `@cngx/mcp` and agent instructions.|
|`--yes`|`--yes`|Apply changes to an existing app without interactive confirmation.|
|`--prompts`|`--prompts`, `--no-prompts`|Disable schematic questions (`--interactive=false` and `--defaults` do the same).|
|`--quiet`|`--quiet`|Print only the summary (unless interactive confirmation is required).|

Boolean flags also accept `=true` or `=false`. List flags take a single comma-separated argument (`--libs core,forms`). For CI and non-interactive scripts:

```bash
ng add @cngx/core --preset=recommended --no-prompts --yes --skip-confirmation
```

## After the install

Run `@cngx/doctor` to verify cross-file project wiring (such as feedback directives used without their root provider or directive styles missing `cngx.css`):

```bash
npx @cngx/doctor
```

## Supported Angular versions

Every `@cngx/*` package peers on Angular `>=21.1.0 <23.0.0` (Angular `21.1` through `22.x`), with `@angular/cdk` and `@angular/material` on the same range and optional `@ngrx/signals` on `^21.0.0 || ^22.0.0`. Angular `21.1` is the floor because `<cngx-form-field>` relies on Signal Forms `[formField]` and `focusBoundControl()`. Node requirements follow Angular (`^20.19 || ^22.12 || >=24` for Angular 21; `^22.22.3 || ^24.15 || >=26` for Angular 22).

Preflight refuses workspaces below Angular `21.1` and warns without stopping on majors above `22`. `@angular/material` is never installed automatically; the Material theme bridge activates only when Material is already present.

## AI tooling

When editors are selected interactively, via `--ai-tools`, or via `--preset=full` without a TTY, `ng add` registers the pinned `@cngx/mcp` server alongside any existing MCP servers:

|Editor|MCP config|Instructions|
|-|-|-|
|Claude Code|`.mcp.json`|`CLAUDE.md` (root or `.claude/`) when present, else `AGENTS.md`|
|Cursor|`.cursor/mcp.json`|`AGENTS.md`|
|VS Code|`.vscode/mcp.json`|`AGENTS.md`|

The instruction file receives a `<!-- cngx:agents --> ... <!-- /cngx:agents -->` block directing coding agents to query `@cngx/mcp` and `npx @cngx/cli explain <code>` instead of guessing APIs. `.cngx/README.md` documents the active tools, resources, and prompts. Removing the MCP entry or block is respected on subsequent runs until re-enabled explicitly (`ng add @cngx/core --ai-tools claude,vscode`). See [Agent Tooling](agent-tooling.html).

## Running it again & updating

`ng add` is idempotent: satisfied steps report as skipped and rewrite nothing. Re-run with additional flags to opt into features later:

```bash
ng add @cngx/core --feedback
```

Re-runs never remove previously recorded or installed `@cngx/*` packages. Upgrade to a newer cngx release via `ng update @cngx/core`, never via `ng add @cngx/<package>@<newer>` (see [Update](install/update.html)).

## Previewing with `--dry-run`

```bash
ng add @cngx/core --dry-run
```

On a fresh workspace where `@cngx/core` is not yet in `node_modules`, Angular CLI's `--dry-run` stops after staging `package.json`. Once installed, preview the full schematic plan directly:

```bash
ng g @cngx/core:ng-add --dry-run
```

## The install manifest

`.cngx/install.json` stores per-project onboarding state keyed by `angular.json` project name:

```json
{
  "schemaVersion": 2,
  "projects": {
    "my-app": { "cngxVersion": "...", "preset": "recommended", "answers": {}, "steps": [] }
  }
}
```

Commit `.cngx/install.json` to version control so `ng update @cngx/core` can re-verify theme imports, `.cngx/README.md`, and MCP pins across releases (see [Update](install/update.html)). If `.cngx/install.json` is corrupted or uses an unknown schema, `ng add` backs it up to `.cngx/install.json.unreadable` and starts a fresh record.

## Schematic workflow & file targets

### What a run does

1. **Detect:** Inspects Angular version, style format (CSS/SCSS), root config (`app.config.ts`, `NgModule`, or inline `bootstrapApplication` in `main.ts`), locale, Material theme, ESLint flat config, editor folders, and `.cngx/install.json`.
2. **Preflight:** Checks Angular version compatibility, build target presence, stylesheet existence, and git working-tree cleanliness before prompting.
3. **Ask:** Prompts only for undetected choices when a TTY is attached (`minimal` asks nothing further).
4. **Plan & confirm:** Prints the unified change plan and notes. Existing apps (multiple components, custom providers, or UI libraries) prompt `Apply these changes?` unless `--yes`, `--no-prompts`, or `CI` is set.
5. **Apply & install:** Applies edits, prints the summary, and runs a single package-manager install.

### Questions

When a terminal is attached, `ng add` asks only what workspace detection leaves open:

- **Preset** (`minimal`, `recommended`, `full`).
- **Packages** (`@cngx/*` libraries; peers follow automatically).
- **Theme** (asked only when `@angular/material` is installed: Material bridge, cngx CSS theme, or none).
- **Language & runtime switch** (`en` or `de`, plus optional writable Signal switch).
- **Lint rules** (asked when an ESLint flat config exists).
- **Feedback services** (asked when `@cngx/ui` is selected).
- **AI tooling** (preselects detected `.claude`, `.cursor`, and `.vscode` setups).

### What it writes

|Target|When|What|
|-|-|-|
|`package.json`|always|Selected `@cngx/*` packages pinned to the release, `@cngx/themes` when themed, `@angular/cdk` matched to the Angular major, `@floating-ui/dom` when enabled, and `@cngx/eslint-plugin` (+ `@angular-eslint/template-parser` when needed). `@angular/material` is never added.|
|Global styles|theme chosen|`@import '@cngx/themes/cngx.css';` ahead of cngx layers.|
|`cngx-layers.css`|theme chosen, consumer uses Tailwind v4|Declares `@layer theme, base, cngx, components, utilities;` before `@import 'tailwindcss'`. See [Tailwind](#tailwind).|
|`src/cngx-theme.css`|cngx theme|Commented-out system token overrides at their defaults.|
|`src/cngx-theme.scss`|Material M3 theme|Maps Material M3 `--mat-sys-*` tokens onto `--cngx-*` tokens (`theme($theme)` or `theme-system($density)`).|
|`angular.json`|theme / starter|Registers the generated theme stylesheet (and raises the initial warning budget from `500 kB` to `550 kB` when the starter page is written).|
|App config / `NgModule` / `main.ts`|per answer|`provideA11yPreferences(withPersistence())`, `provideDirection('rtl')`, `provideFeedback(...)`, `provideFloatingFallback(...)`, `provideCngxI18n(withPack(...))`.|
|Root component & `app.spec.ts`|feedback|Places `<cngx-banner-outlet />` and `<cngx-toast-outlet />`, adds `CngxBannerOutlet` / `CngxToastOutlet` to `imports`, and adds `provideFeedback(withToasts(), withBanners())` to untouched `ng new` specs. Complex or modified root components/specs are left untouched with a manual snippet note; see [Outlets left to you](#outlets-left-to-you).|
|Starter files & `public/favicon.svg`|`full` / `--starter` on untouched `ng new` standalone app|Replaces the stock Angular welcome page with interactive cngx cards (see [The starter page](#the-starter-page)).|
|`cngx-language.ts`|German + runtime switch|Exports `cngxLanguagePack` signal wired into `withPack(cngxLanguagePack)`.|
|ESLint flat config|lint rules|Spreads `...cngx.configs.recommended` into `eslint.config.*` (requires ESLint >= 9 and a TypeScript + Angular template parser; leaves a setup note otherwise).|
|`.cngx/install.json`, MCP files|always / editors chosen|Workspace install manifest and editor MCP configurations (see [AI tooling](#ai-tooling)).|

Files not authored by cngx are never overwritten; the schematic records a note instead.

## Interop & troubleshooting reference

### Tailwind

cngx itself uses zero Tailwind. This step runs **only when onboarding an existing consumer app that already has Tailwind v4 installed**.

Tailwind v4 declares `@layer theme, base, components, utilities` inside the expanded body of `@import 'tailwindcss'`. Because CSS bundlers hoist `@import` rules above inline body rules, `@import '@cngx/themes/cngx.css'` would otherwise declare its `cngx.*` layers *before* Tailwind's `base` layer, letting Tailwind Preflight zero out cngx component padding and borders.

When Tailwind v4 is detected, `ng add` writes `cngx-layers.css` and imports it first in your global stylesheet:

```scss
@import './cngx-layers.css';
@import 'tailwindcss';
@import '@cngx/themes/cngx.css';
```

```css
@layer theme, base, cngx, components, utilities;
```

This orders the cascade as `theme, base, cngx.*, components, utilities, app`: Tailwind Preflight stays below cngx components, while Tailwind utilities (`p-8`, `hidden`) and `app` styles win above them. Tailwind v3 emits unlayered rules that override all `@layer` styles; `ng add` leaves a note recommending Tailwind v4 in that case.

### Package managers without peer auto-install, and `@cngx/utils`

Package managers configured not to auto-install peers, as well as `ng add @cngx/utils` (which has zero `@angular/*` or `@cngx/core` peers), install `@cngx/core` first and run `@cngx/core:ng-add` as a follow-up task in the same invocation. Installed `@cngx/core` versions are never downgraded.

### The starter page

`--preset=full` (or `--starter`) writes the cngx starter page only when all of the following hold: the app is standalone, `src/app/app.ts`, `app.html`, the component stylesheet, `app.spec.ts` (or missing), and the global stylesheet match the untouched Angular CLI 21 or 22 `ng new` scaffold, and both `@cngx/common` and `@cngx/ui` are selected. Each written starter file carries a `cngx:fingerprint` marker so re-runs and `ng update` never overwrite user edits. All skipped cases are listed under [Starter left out](#starter-left-out).

### Starter left out

The starter is written only over the untouched `ng new` scaffold. Where it is not, cngx writes nothing into the App component, its template, its stylesheet, `index.html` or the public folder, and a note names one of these reasons, with the file for `<file>`:

- `the starter composes @cngx/common and @cngx/ui; select both to get it`: `--libs` left one of them out.
- `<file>, its template or its stylesheet is not the untouched ng new scaffold, so the starter is not written over it`: one character differs from what `ng new` wrote, the template or the styles are inline, or the stylesheet is Sass or Less.
- `<file> is not the untouched ng new global stylesheet, so the starter, whose page styles go there, is not written`: the global stylesheet holds more than what `ng new` wrote and the cngx theme import.
- `the build lists no global stylesheet, so the starter, whose page styles go there, is not written`.
- `<file> is not the untouched ng new spec, so the starter, which replaces the page that spec renders, is not written`: the spec next to the root component differs from what `ng new` wrote (the feedback providers cngx adds aside).
- `<file> holds the cngx starter of an earlier run with other answers; cngx does not rewrite it`: a re-run with other answers (feedback, a11y preferences, the runtime language switch) keeps the starter it finds.
- `<file> is not the untouched ng new file, so the starter leaves its icon link and favicon.svg alone`: the starter is written, the icon stays Angular's.
- `<file> exists and is not the cngx favicon, so the starter leaves it and the icon link alone`: the public folder already holds a `favicon.svg`.
- `the build copies no public folder, so the starter leaves the icon link and favicon.svg alone`: the build `assets` list no folder copied as a whole.

A starter an earlier install wrote and you replaced since is skipped without a note.

### Outlets left to you

cngx places the outlets only where it can run the edit in memory, read both outlets and imports back, and verify every edited file still parses. Everywhere else it writes nothing into the component, its template, or its spec, and emits a note with the snippet and one of these reasons (`<Class>` and `<file>` name where detection stopped):

- `<file> does not exist`: the `browser` (or `main`) entry of the build target points at no file.
- `<file> has no bootstrapApplication(<Component>) or bootstrapModule(<NgModule>) call cngx can read`: the call is missing, commented out, or bootstraps something other than a class name.
- `<Class>, bootstrapped from <file>, is declared neither there nor in a file a relative import leads to`: the class comes from a package or a path alias, or a re-export cngx does not follow (an aliased one, or more than four hops).
- `<Class> in <file> has no @NgModule decorator`: the root NgModule carries no `@NgModule(...)` cngx can read.
- `the @NgModule decorator of <Class> in <file> lists no bootstrap component`: `bootstrap: [App]` is missing or not an array literal.
- `<Class> in <file> has no @Component decorator`: the root component carries no `@Component(...)`, for example one called through a namespace (`@core.Component`).
- `the decorator of <Class> in <file> takes no object literal`: the decorator takes a variable or a call.
- `the decorator of <Class> in <file> holds a spread, a computed key or a numeric key, so cngx cannot tell what it sets`: `...shared`, `['imports']` or `1: true` in the decorator object.
- `the decorator of <Class> in <file> is written twice or sets a property more than once`: two `@Component` or `@NgModule` decorators, or a key such as `imports` written twice.
- `the @Component decorator of <Class> in <file> sets neither template nor templateUrl`.
- `the @Component decorator of <Class> in <file> sets both template and templateUrl`.
- `the template or templateUrl of <Class> in <file> is not a string literal`: a constant or an expression.
- `the inline template of <Class> in <file> interpolates ${...}, which cngx does not edit as text`.
- `<file>, the templateUrl of <Class>, does not exist`.
- `the template of <Class> in <file> does not parse as an Angular template`: also a template the outlets do not read back in after the edit.
- `the inline template of <Class> in <file> is a quoted string, which cngx does not rewrite into a multi-line template`: a `'...'` or `"..."` template that lacks an outlet; a backtick template is edited in place.
- `the imports of <Class> in <file> are not a plain array literal`: `imports: SHARED`, a shorthand `imports`, or `imports: [...] as const`; also an `imports` array the classes do not read back in after the edit.
- `<file> does not parse as TypeScript, so cngx edits neither it nor <Class>`: the root component or the root NgModule has a syntax error; cngx reads such a file only as far as the parser recovers, so it does not write into it.
- `<Class> in <file> is bound to something other than the <Class> class of @cngx/ui/feedback`: the file already declares (a namespace or an interface included) or imports a `CngxBannerOutlet` or `CngxToastOutlet` of its own, also another `@cngx/ui/feedback` export aliased to that name or the whole entry imported under it.

Next to a modified root spec, cngx places no outlet so `ng test` never fails due to missing feedback providers: `<file> is not an untouched ng new spec, so cngx places no outlet a TestBed there may lack`.

For NgModule apps without `@angular/build` `21.x` or `>=22.3.0`, the note reads `<file> belongs to an NgModule app without @angular/build 21.x or 22.x at 22.3.0 or later installed; on 22.2 and on 22.3 prereleases its unit-test builder compiles the root component there without its NgModule (angular/angular-cli#34231, fixed in 22.3.0), and cngx proves the outlets on 22.x only from 22.3.0, so cngx places no outlet`, followed by the snippet, TestBed setup, and `import './app-module';`.
