/**
 * Sheriff architecture enforcement — single source of truth for the cngx
 * library dependency graph.
 *
 * Tag axes (every module carries the full set):
 *   level:N     0..4   ordinal level in the dependency hierarchy
 *   lib:X       utils|core|common|forms|data-display|ui|testing|examples|e2e
 *   entry:Y     name of the secondary entry (or 'src' for the primary)
 *   scope:Z     lib | app | test
 *
 * The dependency direction is enforced via per-lib rules — peers at the same
 * level (forms <-> data-display) are forbidden,
 * ("a lib may only import from a **lower** level"). Level/entry tags are
 * kept for diagnostics (they appear in violation messages) and resolved
 * with `anyTag`. The scope tag is a second rule: `scope:lib` may only
 * import `scope:lib`, so shipped code never reaches a test kit.
 *
 * External-package constraints (utils ↛ @angular/*, common ↛ @angular/material,
 * etc.) are enforced by `no-restricted-imports` in eslint.config.js — Sheriff
 * 0.19 filters externals before the dep-rule check runs and so cannot express
 * them. Adding a new constraint touches both files; the comment in each names
 * the other.
 *
 * Adding a new library:
 *   1. Add a row to `LIB_LEVELS` and a `modules` entry below.
 *   2. Add a `lib:<name>` rule to `depRules` enumerating the libs it may import.
 *   3. Update existing `lib:*` rules if any pre-existing lib should depend on it.
 *   4. Run `npm run lint` to verify.
 */

import { anyTag, type SheriffConfig } from '@sheriff-arch/sheriff-core';

export const config: SheriffConfig = {
  autoTagging: true,
  barrelFileName: 'public-api.ts',
  enableBarrelLess: true,
  encapsulationPattern: 'internal',
  excludeRoot: true,

  modules: {
    // Build-time tooling, not library code: every lib's schematics folder
    // (core's engine plus the ng-add shims) is its own module, declared
    // before the lib rows so `projects/<lib>/<entry>` does not claim it.
    // Literal rows: a leading `projects/<lib>/schematics` placeholder
    // retags unrelated folders (projects/testing lands on `root`).
    'projects/utils/schematics': ['tooling:schematics'],
    'projects/core/schematics': ['tooling:schematics'],
    'projects/common/schematics': ['tooling:schematics'],
    'projects/interop/schematics': ['tooling:schematics'],
    'projects/forms/schematics': ['tooling:schematics'],
    'projects/data-display/schematics': ['tooling:schematics'],
    'projects/ui/schematics': ['tooling:schematics'],
    'projects/themes/schematics': ['tooling:schematics'],
    // Specific-before-generic — the primary root rule catches files at
    // `projects/utils/<file>.ts` after the src/ wrapper drop; the
    // `<entry>` rule still picks up secondaries like rxjs-interop/.
    'projects/utils': ['lib:utils', 'level:0', 'entry:primary', 'scope:lib'],
    'projects/utils/<entry>': ({ entry }) => [
      'lib:utils',
      'level:0',
      `entry:${entry}`,
      'scope:lib',
    ],
    // Specific-before-generic so each shipped language pack under i18n/ is
    // its own module, not part of the i18n entry.
    'projects/core/i18n/<pack>': ({ pack }) => [
      'lib:core',
      'level:1',
      `entry:i18n-${pack}`,
      'scope:lib',
    ],
    // Specific-before-generic: the optional Vitest matchers are their own
    // module, nested in the test kit like the i18n packs.
    'projects/core/testing/vitest': [
      'lib:core',
      'level:1',
      'entry:testing-vitest',
      'scope:test',
    ],
    // Specific-before-generic: a published test kit, never imported by
    // library source (scripts/__tests__/testing-entry-import-fence.test.mjs).
    'projects/core/testing': [
      'lib:core',
      'level:1',
      'entry:testing',
      'scope:test',
    ],
    'projects/core': ['lib:core', 'level:1', 'entry:primary', 'scope:lib'],
    'projects/core/<entry>': ({ entry }) => [
      'lib:core',
      'level:1',
      `entry:${entry}`,
      'scope:lib',
    ],
    'projects/common': ['lib:common', 'level:2', 'entry:primary', 'scope:lib'],
    'projects/common/<entry>': ({ entry }) => [
      'lib:common',
      'level:2',
      `entry:${entry}`,
      'scope:lib',
    ],
    // Specific-before-generic so the field-testing barrel wins over the
    // forms/<entry> matcher at the field/testing depth.
    'projects/forms/field/testing': [
      'lib:forms',
      'level:3',
      'entry:field-testing',
      'scope:test',
    ],
    'projects/forms': ['lib:forms', 'level:3', 'entry:primary', 'scope:lib'],
    'projects/forms/<entry>': ({ entry }) => [
      'lib:forms',
      'level:3',
      `entry:${entry}`,
      'scope:lib',
    ],
    'projects/data-display': ['lib:data-display', 'level:3', 'entry:primary', 'scope:lib'],
    'projects/data-display/<entry>': ({ entry }) => [
      'lib:data-display',
      'level:3',
      `entry:${entry}`,
      'scope:lib',
    ],
    'projects/interop': ['lib:interop', 'level:3', 'entry:primary', 'scope:lib'],
    'projects/interop/<entry>': ({ entry }) => [
      'lib:interop',
      'level:3',
      `entry:${entry}`,
      'scope:lib',
    ],
    'projects/ui': ['lib:ui', 'level:4', 'entry:primary', 'scope:lib'],
    'projects/ui/<entry>': ({ entry }) => [
      'lib:ui',
      'level:4',
      `entry:${entry}`,
      'scope:lib',
    ],
    'projects/testing': ['lib:testing', 'level:0', 'scope:test'],
    'examples': ['lib:examples', 'scope:app'],
    'e2e': ['lib:e2e', 'scope:test'],
  },

  depRules: {
    // Per-lib import allow-lists. Each lib lists every lib it may import
    // from (including itself). Peers at the same level must NOT appear in
    // each other's lists. Add a new lib by inserting a row here and
    // updating the lists of higher-level libs that should consume it.
    'lib:utils':        ['lib:utils'],
    'lib:core':         ['lib:utils', 'lib:core'],
    'lib:common':       ['lib:utils', 'lib:core', 'lib:common'],
    'lib:forms':        ['lib:utils', 'lib:core', 'lib:common', 'lib:forms'],
    'lib:data-display': ['lib:utils', 'lib:core', 'lib:common', 'lib:data-display'],
    'lib:interop':      ['lib:utils', 'lib:core', 'lib:common', 'lib:interop'],
    'lib:ui':           ['lib:utils', 'lib:core', 'lib:common', 'lib:forms', 'lib:data-display', 'lib:interop', 'lib:ui'],

    // Schematics import only each other (shims reach the core engine
    // barrel); no runtime lib lists this tag, so nothing ships them.
    'tooling:schematics': ['tooling:schematics'],

    // Tooling / fixtures / demos can pull from any lib.
    'lib:testing':      anyTag,
    'lib:examples':     anyTag,
    'lib:e2e':          anyTag,

    // Diagnostic axes — every from-tag must be matched by some rule, so the
    // remaining axes get an explicit anyTag pass.
    'level:*':          anyTag,
    'entry:*':          anyTag,
    // Shipped library code never reaches a test kit (`scope:test`): it
    // would land in app bundles. No `scope:*` wildcard: a matching
    // wildcard with anyTag would allow the import again.
    'scope:lib':        ['scope:lib'],
    'scope:test':       anyTag,
    'scope:app':        anyTag,
    'grant:*':          anyTag,

    // A barrel module that isn't matched by any `modules` pattern lands
    // here. An empty list rejects all imports, so a stray public-api.ts
    // surfaces immediately as a Sheriff violation rather than slipping
    // through.
    'noTag':            [],
  },
};
