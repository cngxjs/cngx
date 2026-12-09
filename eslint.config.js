// @ts-check
/* global __dirname */
const tseslint = require('typescript-eslint');
const angular = require('@angular-eslint/eslint-plugin');
const angularTemplate = require('@angular-eslint/eslint-plugin-template');
const templateParser = require('@angular-eslint/template-parser');
const sheriff = require('@sheriff-arch/eslint-plugin-sheriff');
const localRules = require('./tools/eslint-rules');

module.exports = tseslint.config(

    // TypeScript source files 
    {
        files: ['**/*.ts'],
        extends: [
            ...tseslint.configs.recommended,
            ...tseslint.configs.recommendedTypeChecked,
            ...tseslint.configs.stylisticTypeChecked,
        ],
        plugins: {
            '@angular-eslint': angular,
        },
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: {
                projectService: true,
                // @ts-ignore
                tsconfigRootDir: __dirname,
            },
        },
        rules: {
            // Angular-specific rules
            '@angular-eslint/no-empty-lifecycle-method': 'error',
            '@angular-eslint/no-output-rename': 'error',
            '@angular-eslint/no-output-on-prefix': 'error',
            '@angular-eslint/prefer-standalone': 'error',
            '@angular-eslint/use-lifecycle-interface': 'error',
            '@angular-eslint/component-selector': [
                'error',
                { type: 'element', prefix: 'cngx', style: 'kebab-case' },
            ],
            '@angular-eslint/directive-selector': [
                'error',
                { type: 'attribute', prefix: 'cngx', style: 'camelCase' },
            ],

            // TypeScript rules
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/explicit-function-return-type': 'off',
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            '@typescript-eslint/no-floating-promises': 'error',
            '@typescript-eslint/consistent-type-imports': [
                'error',
                { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
            ],

            curly: ['error', 'all'],
            'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
            eqeqeq: ['error', 'always', { null: 'ignore' }],
            'no-return-await': 'off',
            '@typescript-eslint/return-await': ['error', 'in-try-catch'],
        },
    },

    // Library sources: every dev diagnostic goes through cngxDevWarn /
    // cngxDevError behind the inline ngDevMode guard, so a raw console call
    // is an error in the editor. The raw-console guard in test:scripts is the
    // CI check for the same rule.
    {
        files: ['projects/**/*.ts'],
        ignores: ['projects/**/*.spec.ts', 'projects/*/schematics/**', 'projects/testing/**'],
        rules: {
            // Explicit options: a severity-only entry would inherit the
            // global block's `allow` list and keep console.warn legal.
            'no-console': ['error', {}],
        },
    },

    // Library components declare their change detection strategy: Angular 22
    // makes OnPush the default, so an undeclared one would flip silently
    // between the majors the peer range spans. Test hosts are exempt.
    {
        files: ['projects/**/*.ts'],
        ignores: ['projects/**/*.spec.ts', 'projects/**/__test-helpers/**', 'projects/*/schematics/**', 'projects/testing/**'],
        rules: {
            '@angular-eslint/prefer-on-push-component-change-detection': 'error',
        },
    },
    {
        files: ['projects/utils/dev-message.ts'],
        rules: {
            'no-console': 'off',
        },
    },

    // libs: no class suffixes, require host metadata, cngx prefix 
    {
        files: ['projects/core/**/*.ts', 'projects/forms/**/*.ts', 'projects/ui/**/*.ts', 'projects/common/**/*.ts'],
        rules: {
            '@angular-eslint/component-class-suffix': 'off',
            '@angular-eslint/directive-class-suffix': 'off',
            '@angular-eslint/pipe-class-suffix': 'off',
            '@angular-eslint/prefer-host-metadata-property': 'error',
        },
    },

    // chart layer/axis atoms: attribute selectors on <svg:g> hosts 
    // The `[cngxAxis]`, `[cngxLine]`, `[cngxArea]`, `[cngxBar]`, `[cngxScatter]`,
    // `[cngxThreshold]`, `[cngxBand]` components are intentionally attribute-only:
    // an element selector inside `<svg>` would create an XHTML-namespaced custom
    // element whose SVG-namespaced children would not lay out (jsdom is permissive
    // and would mask this). Allow either element or attribute selectors here so
    // the attribute-form components pass while preset components like
    // `<cngx-sparkline>` (still elements) continue to be enforced.
    {
        files: [
            'projects/common/chart/axis/**/*.ts',
            'projects/common/chart/layers/**/*.ts',
        ],
        rules: {
            '@angular-eslint/component-selector': [
                'error',
                { type: ['element', 'attribute'], prefix: 'cngx', style: 'camelCase' },
            ],
        },
    },

    // HTML templates 
    {
        files: ['**/*.html'],
        plugins: {
            '@angular-eslint/template': angularTemplate,
        },
        languageOptions: {
            parser: templateParser,
        },
        rules: {
            '@angular-eslint/template/banana-in-box': 'error',
            '@angular-eslint/template/no-negated-async': 'error',
            '@angular-eslint/template/eqeqeq': 'error',
            '@angular-eslint/template/no-any': 'error',
            '@angular-eslint/template/use-track-by-function': 'warn',
        },
    },

    // External-package allowlists ──
    // Sheriff filters externals out before the dep-rule check, so the
    // "common ↛ @angular/material" / "utils ↛ @angular/*" invariants from
    // CLAUDE.md are enforced here rather than in sheriff.config.ts. Keep
    // these in sync with the per-lib `lib:*` rules in sheriff.config.ts.
    {
        files: ['projects/utils/**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: ['@angular/*', '@angular/*/**'],
                            message: '@cngx/utils is TypeScript-only — no @angular dependencies allowed.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['projects/common/**/*.ts', 'projects/data-display/**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: ['@angular/material', '@angular/material/**'],
                            message: '@cngx/common and @cngx/data-display must not depend on @angular/material.',
                        },
                    ],
                },
            ],
        },
    },

    // Sheriff architecture enforcement.
    // Reads sheriff.config.ts at the workspace root. Applies to library
    // sources only. Examples (stories + Angular app) are globally ignored.
    {
        files: ['projects/**/*.ts'],
        plugins: { '@sheriff-arch/sheriff': sheriff },
        rules: {
            '@sheriff-arch/sheriff/dependency-rule': 'error',
            '@sheriff-arch/sheriff/encapsulation': 'error',
        },
    },

    // isDevMode() is a call, so a production build cannot fold the branch it
    // guards and the dev-only code ships. The typescript-eslint rule key keeps
    // the core no-restricted-imports blocks above intact: a later block with
    // the same key would replace their options for overlapping files.
    {
        files: ['projects/**/*.ts'],
        ignores: ['projects/**/*.spec.ts', 'projects/*/schematics/**'],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: '@angular/core',
                            importNames: ['isDevMode'],
                            message:
                                "isDevMode() does not fold in a production build; guard inline with typeof ngDevMode !== 'undefined' && ngDevMode.",
                        },
                    ],
                },
            ],
        },
    },

    // Schematics (core and every lib's ng-add shim) run in Node under the
    // Angular CLI. The engine is a functional core behind one barrel; only
    // the terminal renderer and prompt adapters may wrap a class-based
    // library. Specs are ignored below, so none of this covers them.
    {
        files: ['projects/*/schematics/**/*.ts'],
        languageOptions: {
            globals: {
                __dirname: 'readonly',
                __filename: 'readonly',
                require: 'readonly',
                module: 'readonly',
                process: 'readonly',
                Buffer: 'readonly',
                console: 'readonly',
            },
        },
        rules: {
            'no-restricted-syntax': [
                'error',
                { selector: 'ClassDeclaration', message: 'The schematics engine is functional: no classes outside engine/render and engine/prompt.' },
                { selector: 'ThisExpression', message: 'The schematics engine is functional: no `this` outside engine/render and engine/prompt.' },
            ],
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        { group: ['**/engine/*/**', '**/engine/*'], message: 'Import the schematics engine through its barrel (`engine`) only.' },
                    ],
                },
            ],
            'no-param-reassign': ['error', { props: true }],
            'prefer-const': 'error',
        },
    },
    // Inside engine/ modules import each other directly.
    {
        files: ['projects/core/schematics/engine/**/*.ts'],
        rules: {
            'no-restricted-imports': 'off',
        },
    },
    // Shims reach core only through the engine barrel.
    {
        files: ['projects/*/schematics/**/*.ts'],
        ignores: ['projects/core/schematics/**'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        { group: ['**/engine/*/**', '**/engine/*'], message: 'Import the schematics engine through its barrel (`engine`) only.' },
                        { group: ['**/core/schematics/**', '!**/core/schematics/engine'], message: 'A shim imports nothing from @cngx/core schematics but the engine barrel.' },
                    ],
                },
            ],
        },
    },
    // Detection and plan steps are pure: time, git and environment enter as
    // parameters, never read here.
    {
        files: ['projects/core/schematics/ng-add/detect/**/*.ts', 'projects/core/schematics/ng-add/steps/**/*.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                { selector: 'ClassDeclaration', message: 'The schematics engine is functional: no classes outside engine/render and engine/prompt.' },
                { selector: 'ThisExpression', message: 'The schematics engine is functional: no `this` outside engine/render and engine/prompt.' },
                { selector: 'Identifier[name="Date"]', message: 'Pure step: take the time as a `now: string` parameter.' },
                { selector: 'Identifier[name="process"]', message: 'Pure step: take the environment as a parameter.' },
            ],
            'no-restricted-imports': [
                'error',
                {
                    paths: ['node:child_process', 'node:fs', 'node:os', 'child_process', 'fs', 'os'].map((name) => ({
                        name,
                        message: 'Pure step: no I/O. Read through the Tree or take the value as a parameter.',
                    })),
                    patterns: [
                        { group: ['**/engine/*/**', '**/engine/*'], message: 'Import the schematics engine through its barrel (`engine`) only.' },
                    ],
                },
            ],
        },
    },
    // Shell adapters wrapping listr2 and @inquirer may use classes.
    {
        files: ['projects/core/schematics/engine/render/**/*.ts', 'projects/core/schematics/engine/prompt/**/*.ts'],
        rules: {
            'no-restricted-syntax': 'off',
        },
    },

    // Ignored paths
    {
        ignores: ['dist/', 'packages/**/dist/', 'packages/**/testing/**', 'node_modules/', '.angular/', '.starter-compile/', 'out-tsc/', 'docs/', '.internal/', '.claude/', '**/*.spec.ts', '**/*.core-spec.ts',
            // Test-only cli guards: imported by specs alone, so outside the build tsconfig.
            'packages/cli/src/readme-guard.ts', 'packages/cli/src/output-guards.ts',
            'playwright.config.ts', 'e2e/', 'sheriff.config.ts', 'projects/**/examples/**',
            // examples/** stays out (generated features, stories, app source),
            // but examples/e2e is gated in CI now, so it is linted.
            // Throwaway probe specs an independent review writes and deletes.
            'examples/e2e/**/__review-probe*',
            'examples/src/**', 'examples/stories/**', 'examples/fixtures/**',
            'examples/dev-tools/**', 'examples/*.ts',
            // Fixture apps for schematic specs: consumer code, not cngx source.
            'projects/*/schematics/testing/fixtures/**'],
    },

    // Re-enable rules that Prettier disables but we want to enforce.
    {
        files: ['**/*.ts'],
        rules: {
            curly: ['error', 'all'],
        },
    },

    // Dead-config guard. Every field of an exported Cngx*Config /
    // Cngx*I18n / Cngx*Labels / Cngx*Templates interface, and of
    // FormFieldConfig (named before the prefix rule), needs at least
    // one reader outside its declaration file - a field nobody reads is
    // dead API surface (declared, documented, defaulted, never wired).
    // A read counts only in a file that reaches the config: it names the
    // interface, an export of the declaring file, or an export whose
    // header names one of those (a token, an inject* function). A call
    // on a field whose type is not callable is not a read of it.
    // Cross-file by design: the rule scans projects/**/*.ts (cached per
    // lint run), so do not run eslint with --cache on this repo.
    {
        files: ['projects/**/*.ts'],
        plugins: { local: localRules },
        rules: {
            'local/config-field-reader-guard': ['error', {
                interfacePattern: '^(Cngx.*(Config|I18n|Labels|Templates)|FormFieldConfig)$',
                ignore: [
                    // Read dynamically via `this.config.i18n[logic]`
                    // (filter-builder-body.component.ts) - invisible to the
                    // static member-access scan.
                    'CngxFilterBuilderI18n.and',
                    'CngxFilterBuilderI18n.or',
                    'CngxFilterBuilderI18n.xor',
                ],
            }],
        },
    },

    // Level-4 organism class-body LOC guard. Pillar 3 contract:
    // organism shells stay thin (under 150 source lines of class
    // body) so brain logic decomposes into Level-2 helper factories
    // under @cngx/common/<lib>. Scoped to component/directive files
    // in the five organism libs.
    {
        files: [
            'projects/ui/tabs/**/*.component.ts',
            'projects/ui/tabs/**/*.directive.ts',
            'projects/ui/stepper/**/*.component.ts',
            'projects/ui/stepper/**/*.directive.ts',
            'projects/ui/mat-stepper/**/*.component.ts',
            'projects/ui/mat-stepper/**/*.directive.ts',
            'projects/ui/mat-tabs/**/*.component.ts',
            'projects/ui/mat-tabs/**/*.directive.ts',
            'projects/ui/mat-accordion/**/*.component.ts',
            'projects/ui/mat-accordion/**/*.directive.ts',
        ],
        plugins: { local: localRules },
        rules: {
            // Threshold ratchet history (150 → 180 → 200 → 205) and
            // per-bump rationale: `.internal/architektur/tabs-accepted-debt.md §8`.
            'local/level-4-organism-loc-guard': ['error', { threshold: 205 }],
        },
    },

    // Feature e2e specs take `test` from examples/e2e/_test.ts, whose auto
    // fixture fails a test on any unlisted console warning or error. The bare
    // Playwright `test` would run the spec without that guard.
    {
        files: ['examples/e2e/**/*.e2e-spec.ts'],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: '@playwright/test',
                            importNames: ['test'],
                            allowTypeImports: true,
                            message:
                                'Import test from examples/e2e/_test.ts: it runs the spec under the console guard.',
                        },
                    ],
                },
            ],
        },
    },

    // Examples generator — plain ESM, no Angular / no TypeScript. Light
    // hygiene rules so the script stays linted alongside the rest of the
    // codebase. Add new files under scripts/examples-gen/ to extend coverage.
    {
        files: ['scripts/examples-gen/**/*.mjs'],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: 'module',
            globals: {
                console: 'readonly',
                process: 'readonly',
                URL: 'readonly',
                RegExp: 'readonly',
            },
        },
        rules: {
            'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
            'no-undef': 'error',
            'prefer-const': 'error',
            'no-var': 'error',
            eqeqeq: ['error', 'always', { null: 'ignore' }],
        },
    },
);
