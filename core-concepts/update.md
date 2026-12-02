<!-- @aiGenerated Claude -->

# Update

<aside class="cc-tldr">

Run `ng update @cngx/core`. All eight `@cngx/*` packages release in lockstep and update as one `ng update` package group, running breaking-change codemods and re-verifying `.cngx/install.json` steps automatically.

</aside>

```bash
ng update @cngx/core
```

Every `@cngx/*` package (`utils`, `core`, `common`, `interop`, `forms`, `data-display`, `ui`, `themes`) belongs to the `@cngx/core` package group, so updating any member moves all installed `@cngx/*` packages to the target release together. Never upgrade an existing app via `ng add @cngx/<pkg>@<newer>` (mismatching single-package peers triggers npm `ERESOLVE`).

## What `ng update` runs

Each release between your installed version and the target runs in version order, printing its planned edits before applying them:

1. **Symbol & template renames:** Rewrites renamed classes, selectors, inputs, outputs, `exportAs` handles, DI tokens, and import paths across TypeScript and HTML templates (ambiguous call sites are reported as notes rather than guessed).
2. **AST codemods:** Applies structural transforms (moved arguments, split providers) registered in `projects/core/schematics/migrations/migrations.json` and tested against before/after fixtures in `projects/core/schematics/testing/fixtures/migrations/`.
3. **Manifest re-checks:** When `.cngx/install.json` exists, re-verifies theme wiring, regenerates `.cngx/README.md`, and bumps unmodified `@cngx/mcp` version pins in `.mcp.json`, `.cursor/mcp.json`, and `.vscode/mcp.json` (hand-edited MCP entries are never overwritten, deleted files are named but not restored, and root providers are not re-checked; run `npx @cngx/doctor` to audit providers).

Apps installed manually without `.cngx/install.json` still receive all renames and codemods; run `ng add @cngx/core --project <name>` once if you want future updates to track manifest steps.
