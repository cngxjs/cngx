# Contributing to CNGX

Thank you for your interest in contributing to the CNGX UI Component Libraries!

Taking part means following the [Code of Conduct](CODE_OF_CONDUCT.md). Report
security problems privately as described in [SECURITY.md](SECURITY.md), never in a public issue.

## Development Setup

### Prerequisites

- Node.js 24 (`.nvmrc`; CI reads the same file)
- npm

### Installation

```bash
npm install
```

## Project Structure

The workspace is an Angular CLI monorepo (no nx) containing six published libraries and a demo application:

|Path|Package|Description|
|-|-|-|
|`projects/utils`|`@cngx/utils`|Framework-agnostic utilities, tree helpers, RxJS interop (no Angular dependency)|
|`projects/core`|`@cngx/core`|DI tokens plus signal, async-state, and selection primitives|
|`projects/common`|`@cngx/common`|Atoms and molecules: a11y, interactive controls, display, popover, chart, stepper, tabs|
|`projects/forms`|`@cngx/forms`|Form controls, validators, field bridges, and the select family|
|`projects/data-display`|`@cngx/data-display`|Data-display organisms (CDK TreeTable)|
|`projects/ui`|`@cngx/ui`|Organism layer: layout, overlay, stepper, tabs, feedback, empty-state, plus opt-in Material bridges|
|`examples`|-|Examples app - one story per rendered demo. Authoring contract: `scripts/examples-gen/README.md`|

Build order (dependency-driven): utils -> core -> common -> forms/data-display -> ui.

## Common Commands

### Development Server

Start the demo application locally:

```bash
npm start
```

Runs on `http://localhost:4200`. The `prestart` hook regenerates the docs JSON and the examples components first.

#### Testing on a phone

iPhone (or any phone on the same Wi-Fi):

```bash
npm run start:examples:lan
```

Serves the examples app on `0.0.0.0` and prints the machine's LAN addresses. Open `http://<lan-ip>:4200` on the phone. While it runs, every device on the network can reach the dev server, so use a trusted network only.

Android over USB (USB debugging on, the phone authorised for this machine):

```bash
npm start
npm run devices:android
```

`devices:android` runs `adb reverse` for ports 4200 and 8080, so the phone opens the examples at `http://localhost:4200` and the docs (`npm run docs:serve`) at `http://localhost:8080`. It resolves adb from `$ANDROID_HOME/platform-tools`, the default macOS SDK location, then `PATH`, and exits non-zero when adb is missing or no authorised device is attached.

### Documentation

Generate and serve the compodocx API documentation:

```bash
npm run docs        # Generate docs into /docs
npm run docs:serve  # Generate and serve at http://localhost:8080
npm run docs:coverage # Inventory public API members that render without a description
```

### Building

Build all libraries in dependency order (also builds the themes):

```bash
npm run build:libs
```

Build a specific library:

```bash
npm run build:utils
npm run build:core
# ... build:common, build:forms, build:data-display, build:ui
```

### Examples

The examples app under `examples/` is the canonical demo surface - one
`*.story.ts` per rendered example, mirroring the route. Story files live
under `examples/stories/<lib>/<category>/<demo>/<slug>.story.ts`; the matching
component under `examples/src/app/features/` is generated and gitignored.
`prebuild:examples` and `prestart:examples` run the generator automatically,
so editing a story and running `npm start` is the whole loop.

```bash
npm run examples:generate   # regenerate features/ + routes (runs on prebuild/prestart anyway)
npm run start:examples      # serve at http://localhost:4200
```

The story authoring contract - `DemoSpec` shape, artifact-vs-chrome split
(`template`/`setup` vs `templateChrome`/`setupChrome`), path-derived navigation,
tag fields - lives in `scripts/examples-gen/README.md`.

## Testing

Tests are not optional. Every new feature and every bugfix must ship with
tests, and the suite must be green before you open a PR.

### Unit tests (vitest)

Unit tests are the baseline for all library code. `npm test` runs the full
suite across all six libraries (non-watch):

```bash
npm test                 # all libraries, single run
npm run test:watch       # watch mode (utils)
npm run test:core        # single library (test:utils / test:common / test:forms / test:ui / test:data-display)
npm run test:scripts     # tests for scripts/ (separate vitest config)
```

`npm run test:scripts` reads the built libs and the compodoc JSON: run
`npm run build:libs` and `npm run docs:json` first. Its pretest names whichever
is missing.

Conventions: call `TestBed.flushEffects()` after signal mutations, use
`vi.useFakeTimers()` for debounce, and reuse the shared helpers from
`@cngx/testing`. Public reactive state, the `computed()` graph, and the
ARIA outputs (`aria-busy`/`aria-invalid`/`aria-describedby`) all belong under test.

One environment per worker: the builder runs vitest with `isolate: false` and
leaves `fileParallelism` at its default, so spec files are spread across worker
processes and every file sharing a worker shares one environment. An unrestored
fake clock or stubbed global leaks into the files scheduled after it in that
worker, which is why the victim moves between runs and why a single green run
proves nothing. The shared setup file
`projects/testing/setup/vitest-setup.ts`, wired into every `test` target,
restores real timers after each test and unstubs globals after each file, so a
spec only needs its own `vi.useRealTimers()` / `vi.unstubAllGlobals()` when a
later test in the *same* file must not see the fake clock or the stub. Spies are
not covered: `vi.spyOn()` on a global object outlives the file, so restore it in
the spec itself. See `projects/testing/README.md` for the details and the
reference cases.

Public API docs: every public input, output, method, function and token needs
a JSDoc description, and `npm run test:scripts` fails on a gap
(`scripts/__tests__/api-doc-coverage.test.mjs`). The guard reads
`.compodoc/documentation.json`, so run `npm run docs:json` first; it does not
regenerate it. The only opt-out is `@internal`, for a member that implements an
unexported contract or that only the own template or class calls. Never put
`@internal` on an aliased `input()` / `model()` field: the aliased field is the
binding and carries the doc. An `@word` after a space in JSDoc prose is read as
a block tag and ends the description, so write it as inline code (`` `@switch` ``,
`` `@cngx/ui` ``) and put Angular templates and decorator examples in a fenced
block; `scripts/__tests__/jsdoc-tag-names.test.mjs` fails on any tag name it
does not know.

### End-to-end tests (Playwright)

E2E tests cover rendered behaviour and visual flows. Write or update them when
you add or change a demo, an overlay/focus interaction, or anything with a
visual regression surface:

```bash
npm run e2e                       # root Playwright suite (playwright.config.ts)
npm run test:e2e:examples         # Playwright against the examples app
npm run test:e2e:examples:update  # refresh examples snapshots
```

### Linting

```bash
npm run examples:generate   # once per fresh checkout, before lint
npm run lint                # eslint .
npm run lint:fix            # eslint --fix + prettier
```

`examples/src/app/features/` and `examples/src/app/_routes-meta.ts` are
generated and gitignored. `examples/e2e/_routes.ts` imports the latter, so
`npm run lint` fails with `no-unsafe-*` errors until the generator has run.
CI runs it before lint.

Run lint and the unit tests locally before pushing - they catch what the
AOT build does not.

## Continuous Integration

CI (`.github/workflows/ci.yml`, Node 24 via `.nvmrc`) runs on pushes to `main` and on PRs:

`build:libs` -> `docs:json` -> `examples:generate` -> `lint` -> `test` -> `build:examples`.

E2E is not part of CI - run it locally when your change warrants it.

## Branching and Commit Workflow

We follow the same model the Angular and Angular Components monorepos use:
develop on a topic branch with atomic commits, then **squash-merge** the pull
request so `main` carries exactly one curated commit per PR. The changelog is
generated from those squash commits, so a clean PR title is a clean changelog
line.

### Fork first

Only maintainers can push branches to `cngxjs/cngx`. Everyone else works on a
fork:

```bash
gh repo fork cngxjs/cngx --clone   # forks, clones, and adds the upstream remote
cd cngx
git remote -v                      # origin = your fork, upstream = cngxjs/cngx
git fetch upstream
git switch -c fix/my-change upstream/main
```

Forked on github.com instead? Clone your fork and add the remote yourself:
`git remote add upstream https://github.com/cngxjs/cngx.git`.

Push the branch to your fork (`git push -u origin fix/my-change`) and open the
pull request against `cngxjs/cngx:main`. Keep "Allow edits by maintainers"
checked. Before opening it, rebase on `upstream/main` so CI runs against the
current state.

### Branches

Always branch off `main` - never commit to `main` directly. Name the branch
`<type>/<short-kebab-summary>`, where `<type>` is the Conventional Commit type
of the work:

- `feat/stepper-chips-skin`
- `fix/checkbox-aria-errormessage`
- `docs/contributing-workflow`

One branch = one logical, reviewable change.

### Commits on your branch

Commit as atomically as you like while developing - small, focused commits are
encouraged for review and `git bisect`. Each commit message follows
**[Conventional Commits](https://www.conventionalcommits.org/)**:

```
<type>(<scope>): <subject>
```

- `type`: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`
- `scope`: the library path segment the change lives in (see Scopes)
- `subject`: imperative mood, lower case, no trailing period, no em-dash

These per-commit messages are for reviewers. They are collapsed on merge and do
not reach the changelog.

`npm install` wires a husky `commit-msg` hook that runs commitlint against the
scope allow-list, so a malformed message is rejected before it is committed. The
hard gate is the PR-title check in CI; the local hook just catches mistakes
earlier. Both read the same scope list (`scripts/changelog-scopes.mjs`).

### Scopes

Scope mirrors the source path under `projects/<lib>/<area>/`. Use `<lib>` or
`<lib>/<area>`:

- `utils`, `core`, `core/theming`
- `common`, `common/interactive`, `common/stepper`, `common/display`, `common/a11y`, `common/data`, ...
- `forms`, `forms/input`, `forms/field`, `forms/select`, ...
- `data-display`, `data-display/treetable`
- `ui`, `ui/stepper`, `ui/overlay`, `ui/feedback`, `ui/mat-stepper`, ...
- `themes/material`
- `select-family` - the one cross-lib scope: a change that spans the select
  composites (`forms/select`) and the listbox atoms they are built on
  (`common/interactive`)

Non-library scopes - `examples`, `examples-gen`, `docs`, `ci`, `build`, `chore`,
`testing`, `scripts`, `e2e` - are valid for commits but are excluded from the
generated changelog; they are not consumer-facing library changes.

### Pull request title is the changelog line

Because we squash-merge, the **PR title becomes the single commit on `main`**,
so the PR title must itself be a valid Conventional Commit:

- `feat(ui/stepper): add chips and breadcrumb skins`
- `fix(forms/input): close copy-value reset-timer race`

Write the PR title as the one sentence a consumer should read in the changelog.
The squash collapses your atomic branch commits behind it; they stay visible in
the merged PR on GitHub.

### Breaking changes

Mark breaking changes two ways, exactly as Angular does:

- Add `!` after the scope in the PR title: `refactor(data-display)!: switch treetable selection to model<ReadonlySet<string>>()`
- Add a `BREAKING CHANGE:` footer in the PR description explaining the migration.

The changelog generator surfaces these in a dedicated Breaking Changes section.

### Hard rules

- No em-dash anywhere in commit subjects, PR titles, or footers - use a plain `-`.
- No AI-attribution or `Co-authored-by` footers.
- One logical change per PR. Unrelated cleanups go in their own PR.

## Release Workflow

The changelog is built from the squash commits on `main` (one per merged PR),
grouped by type and scope. Run it after merges land:

### Changelog

`CHANGELOG.md` is generated by [git-cliff](https://git-cliff.org) (config:
`cliff.toml`). Each `v*` tag becomes its own dated section, grouped by type and
sorted by scope; non-library scopes and non-feature/-fix types are filtered out.

```bash
npm run changelog              # full regen, one section per tag
npm run changelog:unreleased   # prepend only the commits since the last tag
```

You rarely run these by hand - `publish:*` regenerates and commits the changelog
as part of cutting a release (see below).

### Publishing

Versioning and publishing go through a custom script:

```bash
npm run publish:patch  # Bump patch version & publish
npm run publish:minor  # Bump minor & publish
npm run publish:major  # Bump major & publish
npm run publish:dry    # Dry run to preview changes
```

This script handles:

- Updating versions in all `package.json` files
- Publishing to the registry
- Regenerating `CHANGELOG.md` for the new version (git-cliff `--tag`) and
  committing it together with the version bump
- Creating and pushing the git tag, which then points at a commit that already
  carries its own changelog section

## Contributor License Agreement

Contributions need a signed Contributor License Agreement (CLA) before they
are merged. cngx is MIT-licensed today; the CLA keeps the option open to
license it, or parts of it, under other terms later, including commercial
ones. You keep the copyright in your contribution.

- Contributing as an individual: sign `legal/ICLA.md`.
- Contributing as part of your job: your employer usually holds the rights,
  so it signs `legal/EMPLOYER-STATEMENT.md` and names you to the maintainer
  in writing. Named employees need no ICLA for that work.

To sign, fill in the document and sign it by hand (scanned) or with an
electronic signature, then say so in your pull request; the maintainer replies
with where to send the signed copy. A pull request stays open until the signed
copy has arrived. Signing once covers all your later contributions.

## Pull Requests

Please use the provided Pull Request Template when submitting changes. Ensure your PR:

1. Has a title that is a valid Conventional Commit - it becomes the squash commit and the changelog line.
2. Is squash-merged into `main` (one commit per PR); branch commits stay on the PR.
3. Includes unit tests (vitest) for new features and bugfixes, plus Playwright e2e where the change is visual or interactive.
4. Passes `npm run lint` and `npm test` locally.
5. Updates documentation or the relevant demo story when behaviour changes.
6. Comes from a contributor with a signed CLA (see Contributor License Agreement).
