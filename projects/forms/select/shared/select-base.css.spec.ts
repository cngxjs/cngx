import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { compileThemeEntry } from '@cngx/testing/sass';

// Source-text guard for the field-skin rule set. The nine variants share ONE
// rule set in `select-base.css` (already in every variant's `styleUrls`),
// keyed on the `.cngx-field-trigger` class every template carries, so the
// guard's job is twofold: prove all nine templates carry the class in the
// position the host-bound roots expect, and prove no variant has re-grown a
// private copy. The focus rule can only
// be checked here - the headless geometry run has no document focus, so
// `:focus-visible` / `:focus-within` never match there.

const VARIANTS = [
  'select',
  'multi-select',
  'combobox',
  'typeahead',
  'tree-select',
  'action-select',
  'action-multi-select',
  'reorderable-multi-select',
  'select-shell',
] as const;

const VARIANT_FILES: Readonly<Record<(typeof VARIANTS)[number], string>> = {
  select: 'single-select/select',
  'multi-select': 'multi-select/multi-select',
  combobox: 'combobox/combobox',
  typeahead: 'typeahead/typeahead',
  'tree-select': 'tree-select/tree-select',
  'action-select': 'action-select/action-select',
  'action-multi-select': 'action-multi-select/action-multi-select',
  'reorderable-multi-select': 'reorderable-multi-select/reorderable-multi-select',
  'select-shell': 'select-shell/select-shell',
};

// Resolved from this file, not the working directory, so the spec runs from
// any cwd.
function fromHere(relative: string): string {
  return fileURLToPath(new URL(relative, import.meta.url));
}

function read(relative: string): string {
  return readFileSync(fromHere(`../${relative}`), 'utf8');
}

const SHARED = read('shared/select-base.css');

function scopeBlock(head: string): string {
  const at = SHARED.indexOf(head);
  expect(at).toBeGreaterThan(-1);
  return SHARED.slice(at, SHARED.indexOf('\n  }\n', at));
}

const VOID_ELEMENTS = new Set(['input', 'img', 'br', 'hr', 'col', 'source', 'wbr']);

// Element depth of the `.cngx-field-trigger` element, counting the template's
// single root element as depth 0. Control-flow blocks (`@if`, `@let`) render
// no element, so only tags count.
function depthOfTrigger(template: string): number {
  const markup = template.replace(/<!--[\s\S]*?-->/g, '');
  let depth = 0;
  for (const [, closing, tag, attrs, selfClosing] of markup.matchAll(
    /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g,
  )) {
    if (closing) {
      depth--;
      continue;
    }
    if (/class="[^"]*\bcngx-field-trigger\b/.test(attrs)) {
      return depth;
    }
    if (!selfClosing && !VOID_ELEMENTS.has(tag.toLowerCase())) {
      depth++;
    }
  }
  return -1;
}

describe('select-family field-skin rule set', () => {
  it('covers every shipped variant', () => {
    expect(VARIANTS.length).toBe(9);
  });

  it.each(VARIANTS)('puts the shared trigger class on the %s trigger', (ns) => {
    const template = read(`${VARIANT_FILES[ns]}.component.html`);
    expect(template).toContain(`class="cngx-${ns}__trigger cngx-field-trigger"`);
  });

  // The skin roots bind to the host with `> * > .cngx-field-trigger`, so a
  // template refactor that wraps the trigger one level deeper must fail here,
  // not silently drop the skin.
  it.each(VARIANTS)('keeps the %s trigger a grandchild of the host', (ns) => {
    expect(depthOfTrigger(read(`${VARIANT_FILES[ns]}.component.html`))).toBe(1);
  });

  it('draws the fill surface and underline from the shared field tokens', () => {
    const fill = scopeBlock(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    );
    expect(fill).toContain('--cngx-field-underline-color');
    expect(fill).toContain('--cngx-field-fill-bg');
  });

  it('keeps a select nested in a box inert on both skin roots', () => {
    expect(SHARED).toContain(
      "@scope ([data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    );
    expect(SHARED).toContain(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    );
    expect(SHARED).not.toContain('.cngx-field-affix-row');
  });

  it('replaces the focus outline with the underline', () => {
    const fill = scopeBlock(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    );
    expect(fill).toContain(':scope.cngx-field-trigger:is(:focus-visible, :focus-within)');
    expect(fill).toContain('--cngx-field-underline-focus-color');
    expect(fill).toContain('--cngx-field-underline-size');
  });

  it('resets a trigger nested in a field box inside cngx.components', () => {
    const selector = '.cngx-field-box[data-skin] > [data-skin] > * > .cngx-field-trigger {';
    const at = SHARED.indexOf(selector);
    expect(at).toBeGreaterThan(SHARED.indexOf('@layer cngx.components'));
    expect(at).toBeLessThan(SHARED.indexOf('@keyframes'));
    const body = SHARED.slice(at, SHARED.indexOf('}', at));
    for (const declaration of ['min-height: 0', 'padding: 0', 'border: 0']) {
      expect(body).toContain(declaration);
    }
    expect(body).not.toContain('outline');
  });

  // The box rings for its main control only; a select that is an affix keeps
  // its own trigger ring, so only non-affix hosts lose the outline.
  it('drops the trigger ring only for a select that is not an affix', () => {
    const flat = SHARED.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    const rule = flat.slice(flat.indexOf('.cngx-field-box[data-skin] > [data-skin]:not('));
    const head = rule.slice(0, rule.indexOf('{'));
    expect(head).toContain(':not(.cngx-field-prefix, .cngx-field-suffix)');
    expect(rule.slice(rule.indexOf('{'), rule.indexOf('}'))).toContain('outline: none');
  });

  it('binds every trigger selector to the host, never to an ancestor', () => {
    const flat = SHARED.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    const uses = [...flat.matchAll(/([^{};]*)\.cngx-field-trigger/g)].map((match) => match[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const prefix of uses) {
      // Inside a host-bound @scope, `:scope.cngx-field-trigger` is the root.
      const boundToHost = prefix.trimEnd().endsWith('> * >') || prefix.trimEnd().endsWith(':scope');
      expect(boundToHost).toBe(true);
    }
  });

  it('applies the fill recipes to the trigger: hover, 2px error underline, colour-only disabled', () => {
    const fill = scopeBlock(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    ).replace(/\s+/g, ' ');
    expect(fill).toContain(':scope.cngx-field-trigger:hover {');
    expect(fill).toContain('--cngx-field-fill-bg-hover, color-mix( in oklab,');
    const error = fill.slice(fill.indexOf(":scope.cngx-field-trigger:is( [aria-invalid='true']"));
    expect(error.slice(0, error.indexOf('}'))).toContain(
      'box-shadow: inset 0 calc(var(--cngx-field-border-width, 1px) - var(--cngx-field-underline-size, 2px)) 0',
    );
    const disabled = fill.slice(
      fill.indexOf(":scope.cngx-field-trigger:is([aria-disabled='true']"),
    );
    const body = disabled.slice(0, disabled.indexOf('}'));
    expect(body).toContain('38%');
    expect(body).not.toContain('opacity');
    expect(fill).toContain('--cngx-color-primary-strong');
  });

  // The resting line is the bottom border; an inset shadow alone would paint
  // the focus colour above it and leave the border showing underneath.
  it('paints the trigger border and the shadow in the focus colour as one line', () => {
    const fill = scopeBlock(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ');
    const focus = fill.slice(
      fill.indexOf(':scope.cngx-field-trigger:is(:focus-visible, :focus-within) {'),
    );
    const body = focus.slice(0, focus.indexOf('}'));
    expect(body).toContain('border-block-end-color: var( --cngx-field-underline-focus-color,');
    expect(body).toContain(
      'calc(var(--cngx-field-border-width, 1px) - var(--cngx-field-underline-size, 2px))',
    );
  });

  it('derives the bare error text from danger at a fixed lightness so it stays red', () => {
    const bare = scopeBlock(
      "@scope ([data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    );
    expect(bare).toContain('oklch(from var(--cngx-color-danger, oklch(0.6 0.18 25)) 0.46 c h)');
    expect(bare).not.toMatch(/in oklch,\s*var\(--cngx-color-danger/);
  });

  it('applies the bare recipes to the trigger: danger text, inset rings, colour-only disabled', () => {
    const bare = scopeBlock(
      "@scope ([data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    ).replace(/\s+/g, ' ');
    expect(bare).toContain('--cngx-field-bare-error-text-color, var( --cngx-color-danger-text,');
    expect(bare).toContain('outline-offset: -1px');
    expect(bare).toContain('outline-offset: var(--cngx-field-ring-offset, 3px)');
    const disabled = bare.slice(
      bare.indexOf(":scope.cngx-field-trigger:is([aria-disabled='true']"),
    );
    const body = disabled.slice(0, disabled.indexOf('}'));
    expect(body).toContain('border-block-end-style: dotted');
    expect(body).not.toContain('opacity');
  });

  it('uses the registered danger default as the only skin danger fallback literal', () => {
    const skins = SHARED.slice(SHARED.indexOf('/* ── Field skins'));
    const literals = [...skins.matchAll(/--cngx-color-danger, (oklch\([^)]*\))/g)].map((m) => m[1]);
    expect(literals.length).toBeGreaterThan(0);
    expect(new Set(literals)).toEqual(new Set(['oklch(0.6 0.18 25)']));
  });

  it('draws a system-colour edge on a resting bare trigger under forced colours', () => {
    const media = SHARED.slice(SHARED.lastIndexOf('@media (forced-colors: active)'));
    expect(media.replace(/\s+/g, ' ')).toContain(
      "[data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger { border: var(--cngx-field-border-width, 1px) solid FieldText; }",
    );
  });

  // Bare hugs its content (no preferred width) unless a container sets the
  // bare inline-size token; without a fallback, an unset token computes to
  // auto, so the content width survives.
  it('sizes a bare select from its content or the container token, keyed on the host', () => {
    const flat = SHARED.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    expect(flat).toContain(
      "[data-skin='bare']:has(> * > .cngx-field-trigger)::before { display: none; }",
    );
    expect(flat).toContain(
      "[data-skin='bare']:not(.cngx-field-box > *):has(> * > .cngx-field-trigger) { inline-size: var(--cngx-field-bare-inline-size); }",
    );
  });

  it('drops the chip-strip underline reserve', () => {
    expect(SHARED).not.toContain('padding-block-end: calc(');
  });

  it('restores a focus indicator under forced colours, unlayered and outside @scope', () => {
    const media = SHARED.indexOf('@media (forced-colors: active)');
    expect(media).toBeGreaterThan(-1);
    expect(media).toBeGreaterThan(SHARED.lastIndexOf('@layer cngx.components'));
    expect(SHARED.slice(media)).toContain('outline: 2px solid Highlight');
  });

  // The whole point of the shared set: a variant that re-grows its own copy
  // reintroduces the nine-places-to-fix-one-bug problem.
  it.each(VARIANTS)('keeps %s free of a private skin block', (ns) => {
    expect(read(`${VARIANT_FILES[ns]}.component.css`)).not.toContain('data-skin');
  });

  // Usage, not mentions: select-base.css documents which bridge token maps
  // onto a cngx token in prose, which is fine. A `var(--mat-sys-*)` read is
  // not - that belongs in @cngx/themes.
  it.each(VARIANTS)('reads no Material system token in the %s stylesheet', (ns) => {
    expect(read(`${VARIANT_FILES[ns]}.component.css`)).not.toContain('var(--mat-sys-');
  });

  // Parity with the fill / bare recipe in cngx-field-skin.css: the select
  // copy is kept (Track A vs Track B) and guarded row by row here.
  it('pushes the resting fill underline to the text colour under more contrast', () => {
    const fill = scopeBlock(
      "@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ');
    expect(fill).toContain(
      "[data-contrast='more'] :scope.cngx-field-trigger { --cngx-field-underline-color: var(--cngx-color-text, oklch(0.2 0.01 250)); }",
    );
  });

  it('reads the bare ring offset from the field ring-offset token', () => {
    const bare = scopeBlock(
      "@scope ([data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger)",
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ');
    expect(bare).toContain(
      '--cngx-field-ring-offset: calc(-1 * var(--cngx-field-ring-width, 2px));',
    );
    const focus = bare.slice(
      bare.indexOf(':scope.cngx-field-trigger:is(:focus-visible, :focus-within) {'),
    );
    expect(focus.slice(0, focus.indexOf('}'))).toContain(
      'outline-offset: var(--cngx-field-ring-offset, 3px)',
    );
    const invalidFocus = bare.slice(bare.indexOf('):is(:focus-visible, :focus-within) {'));
    expect(invalidFocus.slice(0, invalidFocus.indexOf('}'))).toContain(
      'outline-offset: var(--cngx-field-ring-offset, 3px)',
    );
  });

  // The select paints a grandchild trigger and keys its state on ARIA, so it
  // cannot reuse the skin rules; these rows hold the copy to the skin.
  describe('parity with cngx-field-skin.css', () => {
    const SKIN = readFileSync(fromHere('../../theming/components/cngx-field-skin.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ');
    const flat = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    const FILL = flat(
      scopeBlock("@scope ([data-skin='fill']:not(.cngx-field-box > *) > * > .cngx-field-trigger)"),
    );
    const BARE = flat(
      scopeBlock("@scope ([data-skin='bare']:not(.cngx-field-box > *) > * > .cngx-field-trigger)"),
    );

    function bodyAfter(css: string, selectorStart: string): string {
      const at = css.indexOf(selectorStart);
      expect(at).toBeGreaterThan(-1);
      const open = css.indexOf('{', at);
      return css.slice(open + 1, css.indexOf('}', open)).trim();
    }

    it('gives the bare disabled state the not-allowed cursor in both', () => {
      const skinBare = SKIN.slice(SKIN.indexOf("[data-skin='bare']"));
      const skinDisabled = bodyAfter(skinBare, ':scope:is(:disabled, [data-disabled])');
      const selectDisabled = bodyAfter(BARE, ":scope.cngx-field-trigger:is([aria-disabled='true']");
      expect(skinDisabled).toContain('cursor: not-allowed');
      expect(selectDisabled).toContain('cursor: not-allowed');
    });

    it('pushes the resting underline to the same colour under more contrast', () => {
      const skinFill = SKIN.slice(SKIN.indexOf("[data-skin='fill']"));
      expect(bodyAfter(FILL, "[data-contrast='more'] :scope.cngx-field-trigger")).toBe(
        bodyAfter(skinFill, "[data-contrast='more'] :scope"),
      );
    });

    // Equal specificity (0,4,0), so source order decides: the invalid rule
    // has to come later or a hovered readonly invalid trigger loses half its
    // danger underline, the case the skin excludes with :not().
    it('places the readonly hover before the invalid rule in the fill scope', () => {
      const readonlyHover = FILL.indexOf(
        ":scope.cngx-field-trigger:is([aria-readonly='true'], :has([aria-readonly='true'])):hover",
      );
      const invalid = FILL.indexOf(":scope.cngx-field-trigger:is( [aria-invalid='true'],");
      expect(readonlyHover).toBeGreaterThan(-1);
      expect(invalid).toBeGreaterThan(readonlyHover);
    });
  });

  it('offsets the forced-colours focus outline like the field skin', () => {
    const fieldSkin = readFileSync(
      fromHere('../../theming/components/cngx-field-skin.css'),
      'utf8',
    );
    const offsetOf = (css: string): string | undefined => {
      const media = css.slice(css.lastIndexOf('@media (forced-colors: active)'));
      return /outline: 2px solid Highlight;\s*outline-offset: ([^;]+);/.exec(media)?.[1];
    };
    expect(offsetOf(fieldSkin)).toBe('3px');
    expect(offsetOf(SHARED)).toBe(offsetOf(fieldSkin));
  });

  it('reads no Material system token in the shared stylesheet', () => {
    expect(SHARED).not.toContain('var(--mat-sys-');
  });
});

// Disabled and resting states are painted by colour, never opacity, so the
// family ships no opacity knob: a registered one would promise an override
// that nothing reads.
describe('select-family opacity tokens', () => {
  const STYLESHEETS = [
    'shared/select-base.css',
    'tree-select/tree-select-panel.component.css',
    'declarative/option.component.css',
    'declarative/optgroup.component.css',
    ...VARIANTS.map((variant) => `${VARIANT_FILES[variant]}.component.css`),
  ];

  it.each(STYLESHEETS)('%s registers and reads no opacity token', (file) => {
    const code = read(file);
    expect(code).not.toMatch(/@property --cngx-[a-z-]*opacity\b/);
    expect(code).not.toMatch(/var\(\s*--cngx-[a-z-]*opacity\b/);
  });
});

// The action region owns its separator, so consumer *cngxSelectAction
// templates need no hand-rolled border. The Material bridge drops the panel
// border, so the separator must stay explicitly set there; the bridge needs
// mat.theme and cannot load into the geometry harness, hence a source guard.
describe('select-family action-region frame', () => {
  it('borders the bottom action on its options-facing block-start side', () => {
    const rule = scopeBlock('.cngx-select__action--bottom {');
    expect(rule).toMatch(/border-block-start:\s*var\(\s*--cngx-select-action-border/);
    expect(rule).toContain('margin-block-start: var(--cngx-select-action-margin');
    expect(rule).toContain('padding-block-start: var(--cngx-select-action-padding');
  });

  it('borders the top action on its options-facing block-end side', () => {
    const rule = scopeBlock('.cngx-select__action--top {');
    expect(rule).toMatch(/border-block-end:\s*var\(\s*--cngx-select-action-border/);
    expect(rule).toContain('margin-block-end: var(--cngx-select-action-margin');
    expect(rule).toContain('padding-block-end: var(--cngx-select-action-padding');
  });

  it('delegates the separator colour to the foundation border at :root', () => {
    expect(SHARED).toContain(
      '--cngx-select-action-border: 1px solid var(--cngx-color-border, oklch(0.85 0.01 250));',
    );
  });

  it('keeps the separator on under the Material bridge', () => {
    const bridge = readFileSync(fromHere('../../../themes/material/select-theme.scss'), 'utf8');
    const value = /--cngx-select-action-border:\s*([^;]+);/.exec(bridge)?.[1].trim();
    expect(value).toBeDefined();
    expect(value).not.toBe('none');
  });

  // The bridge caret matches the 10px mat-select arrow; the geometry spec
  // pins the same value to a 17px box with 10px of ink.
  it('sizes the Material bridge caret to the 10px mat-select arrow', () => {
    const bridge = readFileSync(fromHere('../../../themes/material/select-theme.scss'), 'utf8');
    const value = /--cngx-select-caret-size:\s*([^;]+);/.exec(bridge)?.[1].trim();
    expect(value).toBe('calc(0.625rem / 0.27)');
  });
});

// The data-mode and declarative group headers stay 1:1, so the Material
// bridge's title-small size and weight reach both through the same tokens.
describe('select-family optgroup header type', () => {
  const HEADERS = ['shared/select-base.css', 'declarative/optgroup.component.css'];

  it.each(HEADERS)('%s reads the optgroup size and weight tokens', (file) => {
    const code = read(file);
    expect(code).toContain('font-size: var(--cngx-select-optgroup-font-size, 0.75rem);');
    expect(code).toContain('font-weight: var(--cngx-select-optgroup-font-weight, 600);');
  });
});

// The commit-error hint is the subscript line under a closed trigger; the
// Material bridge sets it in body-small like the mat-error line of a field.
describe('select-family commit-error hint type', () => {
  it('reads the hint size token over the small font rung', () => {
    expect(read('shared/select-base.css')).toContain(
      'font-size: var(--cngx-select-commit-error-hint-font-size, var(--cngx-font-size-sm, 0.875rem));',
    );
  });

  it('maps the hint size onto body-small under the Material bridge', () => {
    const bridge = readFileSync(fromHere('../../../themes/material/select-theme.scss'), 'utf8');
    const value = /--cngx-select-commit-error-hint-font-size:\s*([^;]+);/.exec(bridge)?.[1].trim();
    expect(value).toBe('var(--mat-sys-body-small-size, 0.75rem)');
  });

  const M3_SELECT_BRIDGE = `
@use '@angular/material' as mat;
@use 'material/select-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`;

  it('sets the rest of body-small on the hint element (M3)', () => {
    const css = compileThemeEntry(M3_SELECT_BRIDGE);
    const hint = css.match(
      /:where\(:is\([^)]*\) \.cngx-select__commit-error-hint\)\s*\{[^}]*\}/,
    )?.[0];
    expect(hint).toContain('font-family: var(--mat-sys-body-small-font)');
    expect(hint).toContain('font-weight: var(--mat-sys-body-small-weight)');
    expect(hint).toContain('line-height: var(--mat-sys-body-small-line-height)');
    expect(hint).toContain('letter-spacing: var(--mat-sys-body-small-tracking)');
  });

  it('keeps the hint token off the standalone optgroup bridge (M3)', () => {
    const css = compileThemeEntry(M3_SELECT_BRIDGE);
    const optgroup = css.match(/:where\(cngx-optgroup\)\s*\{[^}]*\}/)?.[0];
    expect(optgroup).toContain('--cngx-select-optgroup-font-size');
    expect(optgroup).not.toContain('--cngx-select-commit-error-hint-font-size');
  });
});
