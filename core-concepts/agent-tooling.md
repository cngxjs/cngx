<!-- @aiGenerated Claude -->

# Agent Tooling

<aside class="cc-tldr">

cngx ships an offline MCP server (`@cngx/mcp`), CLI (`@cngx/cli`), Claude Code plugin (`@cngx/plugin`), ESLint rules, and project scanner (`@cngx/doctor`) so coding agents query the installed API contract instead of guessing symbols.

</aside>

- **MCP server & CLI:** `@cngx/mcp` and `@cngx/cli` serve the bundled `documentation.json` API snapshot and cross-release diffs offline.
- **Skills:** `@cngx/plugin` teaches composition idioms while delegating concrete symbol lookups to the MCP server.
- **Agents:** `@cngx/plugin` enforces tool allow-lists mechanically (read-only reviewers plus one gated upgrade executor).
- **Static checks:** `@cngx/eslint-plugin` and `@cngx/doctor` emit deterministic AST and project-wiring diagnostics cited by agents.

## The MCP server & CLI

```bash
npx @cngx/mcp
```

`ng add @cngx/core --ai-tools claude,cursor,vscode` (or `--preset=full`) registers the server in editor configs and writes `.cngx/README.md` (see [Install](install.html#ai-tooling)). `@cngx/cli` exposes the exact same query core for shells and CI (`npx @cngx/cli api CngxSelect`, `migrate 0.2.0 --to 0.3.0`, `explain CNGX0001`), verified drift-free by `npm run cli:copy-check`.

|Tool|Input|Returns|
|-|-|-|
|`find_component`|`{ query, version? }`|Matching components, directives, and services (`name`, `kind`, `selector`, `category`, `file`).|
|`list_components`|`{ lib?, kind? }`|Sorted catalog of public symbols, optionally filtered by package or kind.|
|`get_api`|`{ name, version? }`|Inputs, outputs, signal flags, host bindings, and methods by class name or selector.|
|`get_slots`|`{ name, version? }`|Projected `<ng-template>` slot selectors and descriptions.|
|`get_theme_tokens`|`{ name, version? }`|Component `--cngx-*` custom properties and theme overview.|
|`get_di_tokens`|`{ query?, version? }`|Public `InjectionToken` declarations.|
|`get_config`|`{ name, version? }`|Config token, `provide*` installers, `with*` features, and cascade priority.|
|`get_story_example`|`{ name }`|Live demo URLs and StackBlitz playground URL for the bundled release.|
|`migrate_usage`|`{ from, to? }`|Structured API delta (removed, renamed, signature-changed symbols, slots, tokens).|
|`get_error_code`|`{ code, version? }`|Severity, production strip behaviour, call-site messages, and docs URL for `CNGXnnnn`.|

### Version-scoped queries & failure reasons

Each answer carries the release it grounded against. Confirm the app runs a matching release, or pass `version`, before relying on an answer.

All queries answer offline from the bundled snapshot by default. Passing an explicit `version` (or running `migrate_usage`) downloads that release's `documentation.json` / `error-codes.json` asset via `gh release download` with an automatic HTTPS fallback (15 s timeout, cached in memory per session). Failures return typed data rather than throwing:

|Reason|Meaning|
|-|-|
|`network`|Asset download failed or timed out.|
|`asset-missing`|Release or snapshot asset does not exist, schema is unreadable, temp write failed, or an internal query failed.|
|`invalid-version`|Malformed semver string (`1.2`, `01.2.3`), rejected before any network call.|
|`gh-missing`|Legacy enum member kept for type compatibility (missing `gh` now falls back to HTTPS).|

### MCP resources & prompts

|Surface|URI / Name|Contents|
|-|-|-|
|Resource|`cngx://catalog`|Full component, directive, and service index.|
|Resource|`cngx://tokens`|All public DI tokens.|
|Resource|`cngx://provenance`|Snapshot version and build timestamp.|
|Resource|`cngx://api/{name}`|Per-symbol API document with catalog autocomplete.|
|Resource|`cngx://llms` / `cngx://llms-full`|Offline `llms.txt` summary index and full compodocx Markdown dump.|
|Prompts|`wire_component`, `theme_component`, `migrate_cngx`|Slash-command framing prompts routing agents to the grounding tools.|

## Skills (`@cngx/plugin`)

|Skill|Task|
|-|-|
|`cngx`|Index of the three pillars and grounding workflow.|
|`cngx-wire`|Discover, verify, and compose components for a screen.|
|`cngx-forms`|Signal Forms fields, select-family choice, `adaptFormControl`, error surfaces.|
|`cngx-data`|Compose sort, filter, and pagination through one `computed()` chain.|
|`cngx-async`|Wire `CngxAsyncState`, view branches, and toast/alert/banner bridges.|
|`cngx-a11y`|Preserve reactive ARIA projections and wire `@cngx/common/a11y` atoms.|
|`cngx-theme`|Import `@cngx/themes/cngx.css` and customize `--cngx-*` tokens.|
|`cngx-from-material`|Migrate Angular Material (`mat-*`) templates onto cngx.|
|`cngx-migrate`|Diff two cngx versions via `migrate_usage` and produce an ordered upgrade plan.|
|`cngx-doctor`|Resolve findings reported by `@cngx/doctor`.|

## Agents (`@cngx/plugin`)

Unclassified agents are restricted by guard to read-only tools (`Read`, `Grep`, `Glob`, MCP queries) so review runs cannot mutate source files.

|Agent|Mode|Role|
|-|-|-|
|`cngx:reviewer`|read-only|Pillar-grounded code review citing lint and doctor rule IDs.|
|`cngx:a11y-auditor`|read-only|Audits consumer templates for broken `aria-describedby` targets, silent disabled states, or missing focus restore.|
|`cngx:upgrader`|executor|Applies `cngx-migrate` plans file by file, running build/test/lint between steps and halting on first failure.|

## The mechanical layer

Agents defer static checks to two deterministic tools:

- **ESLint plugin:** `@cngx/eslint-plugin` runs per-file AST and template rules (`no-effect-in-ngoninit`, `untracked-in-effect`, `model-for-two-way`, `menu-trigger-needs-popover-anchor`). See [Lint Rules](agent-tooling/lint-rules.html).
- **Project doctor:** `@cngx/doctor` runs cross-file project checks (`toaster-without-withtoasts`, `track-b-css-not-imported`, `floating-fallback-missing`), also wired as an automatic edit-time guard hook.

See [The cngx Way](the-cngx-way.html) and [The Three Pillars](the-three-pillars.html).
