import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { compileThemeEntry, emittedTokenNames } from '@cngx/testing/sass';

/**
 * Token-name contract for the Material bridges whose consumers live in
 * `@cngx/common/interactive` (+ the shared indicator atoms in
 * `@cngx/common/display`). The bridges' historic defect class is name
 * drift - writing `--cngx-*` custom properties no component reads - so
 * these specs pin the exact emitted token-name set against the names
 * grep-verified in the component stylesheets. Rendered-value coverage
 * (inherits:false placement) is the snapshot harness's job; this file
 * guards the name surface only.
 *
 * Co-located with the consumer (mirrors `material-theme.snapshot.spec.ts`
 * next to the ui organisms) because `projects/themes/material/` carries
 * no test target.
 */

function bridgeCss(bridge: string): string {
  return compileThemeEntry(`
@use '@angular/material' as mat;
@use 'material/${bridge}' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`);
}

function bridgeTokenNames(bridge: string): readonly string[] {
  return emittedTokenNames(bridgeCss(bridge));
}

describe('interactive-controls Material bridge', () => {
  // every name is consumed by checkbox-indicator.component.css,
  // radio-indicator.component.css, checkbox.component.css,
  // radio.component.css, toggle.component.css, radio-group.component.css
  // or checkbox-group.component.css
  const CONSUMED = [
    '--cngx-checkbox-gap',
    '--cngx-checkbox-group-gap',
    '--cngx-checkbox-indicator-border',
    '--cngx-checkbox-indicator-checked-bg',
    '--cngx-checkbox-indicator-checked-color',
    '--cngx-checkbox-indicator-radius',
    '--cngx-checkbox-indicator-size-md',
    '--cngx-checkbox-sibling-gap',
    '--cngx-radio-gap',
    '--cngx-radio-group-gap',
    '--cngx-radio-indicator-border-width',
    '--cngx-radio-indicator-checked-color',
    '--cngx-radio-indicator-color',
    '--cngx-radio-indicator-dot-scale',
    '--cngx-radio-indicator-mark-color',
    '--cngx-radio-indicator-size-md',
    '--cngx-toggle-gap',
    '--cngx-toggle-thumb-bg',
    '--cngx-toggle-thumb-size',
    '--cngx-toggle-thumb-travel',
    '--cngx-toggle-track-bg-disabled-off',
    '--cngx-toggle-track-bg-disabled-on',
    '--cngx-toggle-track-bg-off',
    '--cngx-toggle-track-bg-on',
    '--cngx-toggle-track-height',
    '--cngx-toggle-track-outline-color',
    '--cngx-toggle-track-outline-width',
    '--cngx-toggle-track-width',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('interactive-controls-theme')).toEqual(CONSUMED);
  });

  it('maps the checkbox box onto the fixed 2px mat-checkbox corner (M3)', () => {
    // The cngx default reads --cngx-radius-sm, which the system bridge maps
    // to corner-extra-small (4px); mat-checkbox draws 2px.
    expect(bridgeCss('interactive-controls-theme')).toContain('--cngx-checkbox-indicator-radius: 2px');
  });

  it('sizes the checkbox box like the 18px mat-checkbox box with its 2px edge (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    expect(css).toContain('--cngx-checkbox-indicator-size-md: 18px');
    expect(css).toMatch(/--cngx-checkbox-indicator-border: 2px solid /);
  });

  it('sizes the radio like the 20px mat-radio-button circle with a 2px ring and a 10px dot (M3)', () => {
    // Ring width in grid units of the 24 viewBox: 2px of a 20px box.
    const host = arm(bridgeCss('interactive-controls-theme'), '.cngx-checkbox,');
    expect(host).toContain('--cngx-radio-indicator-size-md: 20px');
    expect(host).toContain('--cngx-radio-indicator-border-width: 2.4');
    expect(host).toContain('--cngx-radio-indicator-dot-scale: 0.5');
  });

  it('draws the unchecked checkbox box and radio ring in on-surface-variant (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    expect(css).toContain(
      '--cngx-checkbox-indicator-border: 2px solid var(--mat-sys-on-surface-variant)',
    );
    expect(css).toContain('--cngx-radio-indicator-color: var(--mat-sys-on-surface-variant)');
  });

  it('state-scopes the checked thumb to on-primary (M3)', () => {
    const entry = `
@use '@angular/material' as mat;
@use 'material/interactive-controls-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`;
    const css = compileThemeEntry(entry);
    const checkedBlock = css.match(/:where\(\.cngx-toggle--checked[^{]*\{[^}]*\}/)?.[0];
    expect(checkedBlock).toContain('--cngx-toggle-thumb-bg: var(--mat-sys-on-primary)');
    // the resting block keeps the outline thumb
    expect(css).toContain('--cngx-toggle-thumb-bg: var(--mat-sys-outline)');
  });

  it('fades the disabled toggle onto the M3 disabled handle and tracks, after the checked arm (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    const checked = css.indexOf(':where(.cngx-toggle--checked)');
    const disabled = css.indexOf(':where(.cngx-toggle--disabled)');
    const both = css.indexOf(':where(.cngx-toggle--disabled.cngx-toggle--checked)');
    expect(checked).toBeGreaterThan(-1);
    expect(disabled).toBeGreaterThan(checked);
    expect(both).toBeGreaterThan(disabled);
    expect(css.slice(disabled, both)).toContain(
      '--cngx-toggle-thumb-bg: color-mix(in srgb, var(--mat-sys-on-surface) 38%, var(--mat-sys-surface))',
    );
    expect(css.slice(both)).toContain('--cngx-toggle-thumb-bg: var(--mat-sys-surface)');
    expect(css).toContain(
      '--cngx-toggle-track-bg-disabled-off: color-mix(in srgb, var(--mat-sys-surface-variant) 12%, transparent)',
    );
    expect(css).toContain(
      '--cngx-toggle-track-bg-disabled-on: color-mix(in srgb, var(--mat-sys-on-surface) 12%, transparent)',
    );
  });

  // Every emitted token inherits, so the host arm reaches the indicator
  // internals; a `host *` arm would shadow the indicator's disabled recipe on
  // the box, ring and dot.
  it('emits on the hosts only, no descendant arm (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    expect(css).toContain(':where(.cngx-checkbox,');
    expect(css).not.toMatch(
      /(cngx-(checkbox|radio|toggle)[\w-]*|\.cngx-(checkbox|radio)-indicator|\.cngx-toggle--checked) \*/,
    );
  });

  // The arm body from its `:where(<selector>` opener to the next opener.
  function arm(css: string, selector: string): string {
    const start = css.indexOf(`:where(${selector}`);
    expect(start, selector).toBeGreaterThan(-1);
    const end = css.indexOf(':where(', start + 1);
    return css.slice(start, end === -1 ? undefined : end);
  }

  it('maps the toggle onto the 52x32 M3 switch with an outlined 16px resting thumb (M3)', () => {
    const host = arm(bridgeCss('interactive-controls-theme'), '.cngx-checkbox,');
    expect(host).toContain('--cngx-toggle-track-width: 52px');
    expect(host).toContain('--cngx-toggle-track-height: 32px');
    expect(host).toContain('--cngx-toggle-thumb-size: 16px');
    expect(host).toContain('--cngx-toggle-track-outline-width: 2px');
    expect(host).toContain('--cngx-toggle-track-outline-color: var(--mat-sys-outline)');
    // The travel resolves per state on the host from the same tokens, so the
    // 24px checked thumb lands centred at the inline end.
    expect(host).toMatch(
      /--cngx-toggle-thumb-travel: calc\(\s*var\(--cngx-toggle-track-width\) - var\(--cngx-toggle-thumb-size\) - 2 \* var\(--cngx-toggle-thumb-inset\)\s*\)/,
    );
  });

  it('grows the checked thumb to 24px on every toggle host and clears the selected outline (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    const checked = arm(css, '.cngx-toggle--checked)');
    expect(checked).toContain('--cngx-toggle-track-outline-color: transparent');
    // One checked arm keyed on the state class, after the host arm: an
    // element and a [cngxToggle] host both take the 24px thumb.
    expect(checked).toContain('--cngx-toggle-thumb-size: 24px');
    expect(css.indexOf(':where(.cngx-toggle--checked)')).toBeGreaterThan(
      css.indexOf(':where(.cngx-checkbox,'),
    );
    expect(css).not.toMatch(/:where\(cngx-toggle[.)]/);
  });

  it('paints the disabled outline opaque on the surface and clears it when checked (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    expect(arm(css, '.cngx-toggle--disabled)')).toContain(
      '--cngx-toggle-track-outline-color: color-mix(in srgb, var(--mat-sys-on-surface) 12%, var(--mat-sys-surface))',
    );
    expect(arm(css, '.cngx-toggle--disabled.cngx-toggle--checked)')).toContain(
      '--cngx-toggle-track-outline-color: transparent',
    );
  });

  it('sets the checkbox, radio and toggle labels in body-medium on every host form (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    const labels = arm(css, '.cngx-checkbox .cngx-checkbox__label');
    expect(labels).toContain(
      ':where(.cngx-checkbox .cngx-checkbox__label, .cngx-radio .cngx-radio__label, .cngx-toggle .cngx-toggle__label)',
    );
    expect(labels).toContain('font-family: var(--mat-sys-body-medium-font)');
    expect(labels).toContain('font-size: var(--mat-sys-body-medium-size)');
    expect(labels).toContain('line-height: var(--mat-sys-body-medium-line-height)');
    expect(labels).toContain('font-weight: var(--mat-sys-body-medium-weight)');
    expect(labels).toContain('letter-spacing: var(--mat-sys-body-medium-tracking)');
    // Keyed on the host class, never on a bare label class.
    expect(css).not.toMatch(/[(,]\s*\.cngx-(checkbox|radio|toggle)__label/);
  });

  it('gives every host form the M3 row height, indicator inset, label gap and group spacing (M3)', () => {
    const css = bridgeCss('interactive-controls-theme');
    // Sass drops the calc() inside max(); the sum stays valid CSS.
    const row = 'min-block-size: max(var(--cngx-space-xl, 32px) + 8px, var(--cngx-target-min, 0px))';
    // One raw rule, on the doubled host class (0,2,0), carrying the row only:
    // min-block-size has no token and the shells write it in `:scope` (0,1,0).
    const rows =
      css.match(/\n\s*\.cngx-checkbox\.cngx-checkbox,\s*\.cngx-radio\.cngx-radio\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rows).toContain(row);
    expect(rows).not.toContain('-gap');
    expect(css.split('min-block-size: max(').length - 1).toBe(1);
    expect(css).toMatch(
      /@layer cngx\.components\s*\{\s*\.cngx-checkbox\.cngx-checkbox,\s*\.cngx-radio\.cngx-radio\s*\{/,
    );
    // The inset and gaps beat the shells' `cngx.tokens` SET by layer order,
    // in zero-specificity arms keyed on the host classes. The inset is half
    // of (row base - box), the gap that inset plus the twin's fixed 4px
    // label padding.
    const cbInset = 'calc((var(--cngx-space-xl, 32px) + 8px - var(--cngx-checkbox-indicator-size-md)) / 2)';
    const rbInset = 'calc((var(--cngx-space-xl, 32px) + 8px - var(--cngx-radio-indicator-size-md)) / 2)';
    const checkbox = arm(css, '.cngx-checkbox)');
    expect(checkbox).toContain(`padding-inline-start: ${cbInset}`);
    expect(checkbox).toContain(`--cngx-checkbox-gap: calc(${cbInset} + 4px)`);
    expect(checkbox).toContain('--cngx-checkbox-sibling-gap: 0');
    const radio = arm(css, '.cngx-radio)');
    expect(radio).toContain(`padding-inline-start: ${rbInset}`);
    expect(radio).toContain(`--cngx-radio-gap: calc(${rbInset} + 4px)`);
    expect(arm(css, '.cngx-toggle)')).toContain('--cngx-toggle-gap: 4px');
    expect(arm(css, '.cngx-toggle)')).not.toContain('min-block-size');
    expect(arm(css, '.cngx-toggle)')).not.toContain('padding');
    // The group gaps ride the touch-spacing token, keyed on the group classes.
    expect(arm(css, '.cngx-checkbox-group)')).toContain(
      '--cngx-checkbox-group-gap: var(--cngx-target-gap, 0px)',
    );
    expect(arm(css, '.cngx-radio-group)')).toContain(
      '--cngx-radio-group-gap: var(--cngx-target-gap, 0px)',
    );
    // No arm or raw rule keyed on an element host name.
    expect(css).not.toMatch(/(^|[\s(,])cngx-(checkbox|radio|toggle)[.\s{)]/m);
    // The bridge writes no property on an indicator element: no selector
    // names one outside the token host arm.
    expect(css.match(/:where\([^)]*indicator[^)]*\)/g)).toEqual([
      expect.stringContaining(':where(.cngx-checkbox,'),
    ]);
  });

  it('maps the check skin mark onto on-primary (M3)', () => {
    const css = compileThemeEntry(`
@use '@angular/material' as mat;
@use 'material/interactive-controls-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`);
    expect(css).toContain('--cngx-radio-indicator-mark-color: var(--mat-sys-on-primary)');
  });
});

describe('menu Material bridge', () => {
  // every name is read by cngx-menu.css on [cngxMenu] or its rows
  const CONSUMED = [
    '--cngx-menu-bg',
    '--cngx-menu-border',
    '--cngx-menu-color',
    '--cngx-menu-item-checked-color',
    '--cngx-menu-item-gap',
    '--cngx-menu-item-highlight-bg',
    '--cngx-menu-item-kbd-color',
    '--cngx-menu-item-padding',
    '--cngx-menu-item-radius',
    '--cngx-menu-padding',
    '--cngx-menu-radius',
    '--cngx-menu-separator-color',
    '--cngx-menu-shadow',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('menu-theme')).toEqual(CONSUMED);
  });

  it('is read by cngx-menu.css', () => {
    const sheet = readFileSync(
      resolve(process.cwd(), 'projects/common/theming/components/cngx-menu.css'),
      'utf-8',
    );
    for (const name of CONSUMED) {
      expect(sheet, name).toMatch(new RegExp(`var\\(\\s*${name}[,)]`));
    }
  });

  it('drops the border and derives the M3 row metrics from the space scale', () => {
    const m3 = compileThemeEntry(`@use '@angular/material' as mat;
@use 'material/menu-theme' as bridge;
$theme: mat.define-theme((color: (theme-type: light, primary: mat.$azure-palette)));
@include bridge.theme($theme);`);
    expect(m3).toContain('--cngx-menu-border: none');
    expect(m3).toMatch(
      /@layer cngx\.components\s*\{[^]*@media \(forced-colors: active\)\s*\{\s*:where\(\[cngxMenu\]\)\s*\{\s*--cngx-menu-border: 1px solid CanvasText;/,
    );
    expect(m3).toContain('--cngx-menu-bg: var(--mat-sys-surface-container)');
    expect(m3).toContain('--cngx-menu-item-padding: calc(var(--cngx-space-sm, 8px) * 1.75) calc(var(--cngx-space-sm, 8px) * 1.5)');
    expect(m3).toContain('font-size: var(--mat-sys-label-large-size, 0.875rem)');
    expect(m3).toContain('-webkit-font-smoothing: antialiased');
    expect(m3).not.toMatch(/@layer\s+(?!cngx\.components)/);
  });
});

describe('copy-block Material bridge', () => {
  // every name is consumed by copy-block.css on the __button element
  const CONSUMED = [
    '--cngx-copy-block-btn-bg',
    '--cngx-copy-block-btn-border',
    '--cngx-copy-block-btn-color',
    '--cngx-copy-block-btn-copied-bg',
    '--cngx-copy-block-btn-copied-border',
    '--cngx-copy-block-btn-copied-color',
    '--cngx-copy-block-btn-failed-bg',
    '--cngx-copy-block-btn-failed-border',
    '--cngx-copy-block-btn-failed-color',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('copy-block-theme')).toEqual(CONSUMED);
  });

  // Every copy-block token inherits, so the whole set lands on the theme host
  // and nothing is broadcast onto the blocks.
  it('emits every token on the theme host', () => {
    const css = bridgeCss('copy-block-theme');
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
      selector: sel.trim(),
      names: emittedTokenNames(body),
    }));

    expect(blocks.map((b) => b.selector)).toEqual([':root']);
    expect(blocks[0].names).toEqual(CONSUMED);
  });

  // copy-block.css derives every bridge token at the use site and SETs none of
  // them on any selector (host, button or scheme scope), so nothing below the
  // theme host shadows the inherited bridge value. A SET added there would
  // need a bridge re-assertion; fail here instead.
  it('has no component SET of an inheriting copy-block token to re-assert on', () => {
    const sheet = readFileSync(
      resolve(process.cwd(), 'projects/common/interactive/copy/copy-block.css'),
      'utf-8',
    );
    const setters = [
      ...sheet.matchAll(/([^{}]+)\{[^{}]*--cngx-copy-block-btn-(?:bg|border|color|copied-[a-z]+|failed-[a-z]+):/g),
    ].map(([, sel]) => sel.replace(/\/\*[\s\S]*?\*\//g, '').trim());
    expect(setters).toEqual([]);
    expect(bridgeCss('copy-block-theme')).not.toMatch(/\.dark|data-color-scheme|\.light/);
  });
});

describe('ripple Material bridge', () => {
  // every name is consumed by cngx-ripple.css on the __wave child
  const CONSUMED = ['--cngx-ripple-duration', '--cngx-ripple-opacity'];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('ripple-theme')).toEqual(CONSUMED);
  });

  it('layers the bridge on the .cngx-ripple host class', () => {
    const entry = `
@use '@angular/material' as mat;
@use 'material/ripple-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`;
    const css = compileThemeEntry(entry);
    // formerly the only unlayered bridge besides filter-builder - an
    // unlayered rule would beat any layered consumer override
    expect(css).toMatch(/@layer cngx\.components\s*\{/);
    // the class is on every ripple host, including cngxPressRipple and
    // hostDirectives compositions that carry no [cngxRipple] attribute
    expect(css).toMatch(/:where\(\.cngx-ripple\)\s*\{/);
    expect(css).not.toContain('[cngxRipple]');
  });
});

describe('button-toggle Material bridge', () => {
  // The leaf chrome (theming/components/cngx-button-toggle.css) reads no
  // component-level color token - every tone derives from the foundation
  // knobs, so the bridge routes those (tabs-theme precedent): the primary
  // for the unchecked hover tint, the strong pair for the checked segment.
  // The padding tokens are SET per segment inside @scope, so metrics()
  // assigns them in a raw rule on the --cngx-space-sm rung. The shape rides
  // the --cngx-radius-md knob, read by the first and last segment corners
  // and by the group radius derivation.
  const CONSUMED = [
    '--cngx-button-toggle-gap',
    '--cngx-button-toggle-indicator-size',
    '--cngx-button-toggle-padding-block',
    '--cngx-button-toggle-padding-inline',
    '--cngx-color-border',
    '--cngx-color-on-primary-strong',
    '--cngx-color-primary',
    '--cngx-color-primary-strong',
    '--cngx-color-surface',
    '--cngx-color-text',
    '--cngx-radius-md',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('button-toggle-theme')).toEqual(CONSUMED);
  });

  it('assigns on the group hosts and the toggle button, layered and zero-specificity', () => {
    const entry = `
@use '@angular/material' as mat;
@use 'material/button-toggle-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

@include bridge.theme($theme);
`;
    const css = compileThemeEntry(entry);
    expect(css).toMatch(/@layer cngx\.components\s*\{/);
    const block = css.match(
      /:where\(cngx-button-toggle-group, cngx-button-multi-toggle-group, button\[cngxButtonToggle\]\)\s*\{[^}]*\}/,
    );
    expect(block).not.toBeNull();
    expect(block![0]).toContain('--cngx-color-primary: var(--mat-sys-primary)');
    expect(block![0]).toContain('--cngx-color-primary-strong: var(--mat-sys-secondary-container)');
    expect(block![0]).toContain('--cngx-color-border: var(--mat-sys-outline)');
  });

  it('assigns the padding on the density rungs in a raw rule above the @scope SET (M3)', () => {
    const css = bridgeCss('button-toggle-theme');
    const segment = css.match(/\n\s*button\.cngx-button-toggle\s*\{[^}]*\}/);
    expect(segment).not.toBeNull();
    expect(segment![0]).toContain('--cngx-button-toggle-padding-block: calc(var(--cngx-space-sm, 8px) * 1.25)');
    expect(segment![0]).toContain('--cngx-button-toggle-padding-inline: calc(var(--cngx-space-sm, 8px) * 1.5)');
    expect(segment![0]).toContain('line-height: var(--mat-sys-label-large-line-height, 1.25rem)');
    expect(segment![0]).not.toContain('letter-spacing');
    expect(css).not.toMatch(/--cngx-button-toggle-padding-(block|inline): \d+px/);
  });

  it('sizes the check indicator to the mat checkmark box and its gap to the label (M3)', () => {
    // 12px inset + 18px box + 12px gap: the label of a checked segment starts
    // 42px in, as in mat-button-toggle. Only the gap is a density rung.
    const css = bridgeCss('button-toggle-theme');
    const segment = css.match(/\n\s*button\.cngx-button-toggle\s*\{[^}]*\}/);
    expect(segment![0]).toContain('--cngx-button-toggle-gap: calc(var(--cngx-space-sm, 8px) * 1.5)');
    expect(segment![0]).toContain('--cngx-button-toggle-indicator-size: 18px');
  });

  it('rests the unchecked segment transparent and lays the on-surface hover layer over both states (M3)', () => {
    const css = bridgeCss('button-toggle-theme');
    expect(css).toMatch(
      /button\.cngx-button-toggle:not\(\.cngx-button-toggle--checked\):not\(\.cngx-button-toggle--disabled\)\s*\{\s*background: transparent;/,
    );
    expect(css).toContain(
      'background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent)',
    );
    expect(css).toContain(
      'background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, var(--mat-sys-secondary-container))',
    );
  });

  it('lays the on-surface 12% focus layer over both segment states after the hover layer (M3)', () => {
    const css = bridgeCss('button-toggle-theme');
    const unchecked =
      'button.cngx-button-toggle:focus-visible:not(.cngx-button-toggle--disabled):not(.cngx-button-toggle--checked)';
    const checked =
      'button.cngx-button-toggle.cngx-button-toggle--checked:focus-visible:not(.cngx-button-toggle--disabled)';
    expect(css).toContain(
      `${unchecked} {\n    background: color-mix(in srgb, var(--mat-sys-on-surface) 12%, transparent);`,
    );
    expect(css).toContain(
      `${checked} {\n    background: color-mix(in srgb, var(--mat-sys-on-surface) 12%, var(--mat-sys-secondary-container));`,
    );
    expect(css.indexOf(unchecked)).toBeGreaterThan(
      css.indexOf('button.cngx-button-toggle.cngx-button-toggle--checked:hover'),
    );
  });

  it('paints the disabled segments in the M3 on-surface disabled roles', () => {
    // One element above the component's disabled recipe: (0,2,1) over
    // `:scope.cngx-button-toggle--disabled` (0,2,0), (0,3,1) over its checked
    // twin (0,3,0), which also clears the border.
    const css = bridgeCss('button-toggle-theme');
    const ink = 'color: color-mix(in srgb, var(--mat-sys-on-surface) 38%, transparent);';
    expect(css).toContain(
      `button.cngx-button-toggle.cngx-button-toggle--disabled {\n    background: transparent;\n    ${ink}`,
    );
    expect(css).toContain(
      'button.cngx-button-toggle.cngx-button-toggle--checked.cngx-button-toggle--disabled {\n' +
        '    background: color-mix(in srgb, var(--mat-sys-on-surface) 12%, transparent);\n' +
        `    ${ink}\n` +
        '    border-color: var(--mat-sys-outline);',
    );
  });

  it('routes the Material group corner through the radius knob on hosts and segments', () => {
    // The segments paint the visible corners from --cngx-radius-md; the
    // group radius token is inherits:false and never reaches them.
    const hosts =
      /:where\(cngx-button-toggle-group, cngx-button-multi-toggle-group, button\[cngxButtonToggle\]\)\s*\{[^}]*\}/;
    expect(bridgeCss('button-toggle-theme').match(hosts)![0]).toContain(
      '--cngx-radius-md: var(--mat-sys-corner-extra-large, 28px)',
    );
    expect(bridgeCss('button-toggle-theme')).not.toContain('--cngx-button-toggle-group-radius');
  });
});

describe('divider Material bridge', () => {
  // every name is read by theming/components/cngx-divider.css on .cngx-divider
  const CONSUMED = ['--cngx-divider-color', '--cngx-divider-spacing'];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('divider-theme')).toEqual(CONSUMED);
  });

  it('drops the spacing to the zero margin of mat-divider (M3)', () => {
    // The cngx default reads --cngx-space-sm (8px at density 0).
    expect(bridgeCss('divider-theme')).toContain('--cngx-divider-spacing: 0');
  });
});

describe('async-click Material bridge', () => {
  // every name is consumed by theming/components/cngx-async.css on the
  // cngxAsyncClick host (button-family hosts are excluded from that paint)
  const CONSUMED = [
    '--cngx-async-error-bg',
    '--cngx-async-error-border',
    '--cngx-async-error-color',
    '--cngx-async-success-bg',
    '--cngx-async-success-border',
    '--cngx-async-success-color',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('async-click-theme')).toEqual(CONSUMED);
  });

  // The tokens are registered `inherits: true`, so the bridge lands on the
  // include host and the state hosts inherit them; a per-element selector
  // would shadow an ancestor SET.
  function asyncClickCss(includeAt: string | null): string {
    const include = '@include bridge.theme($theme);';
    return compileThemeEntry(`
@use '@angular/material' as mat;
@use 'material/async-click-theme' as bridge;

$theme: mat.define-theme((
  color: (theme-type: light, primary: mat.$azure-palette, tertiary: mat.$blue-palette),
));

${includeAt ? `${includeAt} { ${include} }` : include}
`);
  }

  it('emits on :root for a root include, not on the state hosts', () => {
    const css = asyncClickCss(null);
    const block = css.match(/@layer cngx\.components\s*\{\s*:root\s*\{([^}]*)\}/);
    expect(block).not.toBeNull();
    expect(emittedTokenNames(block![1])).toEqual(CONSUMED);
    expect(block![1]).toContain('--cngx-async-error-color: var(--mat-sys-error)');
    expect(block![1]).toContain('--cngx-async-success-color: var(--mat-sys-primary)');
    expect(css).not.toContain('.cngx-async');
    expect(css).not.toContain(':where(');
  });

  it('emits on the selector the bridge is included in', () => {
    const css = asyncClickCss('.app-theme');
    const block = css.match(/@layer cngx\.components\s*\{\s*\.app-theme\s*\{([^}]*)\}/);
    expect(block).not.toBeNull();
    expect(emittedTokenNames(block![1])).toEqual(CONSUMED);
    expect(css).not.toContain(':root');
    expect(css).not.toContain('.cngx-async');
  });
});

describe('slider Material bridge', () => {
  // every name is read by slider.component.css or range-slider.component.css
  const CONSUMED = [
    '--cngx-slider-bubble-bg',
    '--cngx-slider-bubble-color',
    '--cngx-slider-fill-color',
    '--cngx-slider-focus-ring-color',
    '--cngx-slider-thumb-border-color',
    '--cngx-slider-thumb-border-width',
    '--cngx-slider-thumb-color',
    '--cngx-slider-thumb-size',
    '--cngx-slider-tick-color',
    '--cngx-slider-tick-label-color',
    '--cngx-slider-track-color',
    '--cngx-slider-track-size',
    '--cngx-slider-value-font-size',
  ];

  it('emits only consumed token names (M3)', () => {
    expect(bridgeTokenNames('slider-theme')).toEqual(CONSUMED);
  });

  it('sets the value labels in the label-medium role of mat-slider (M3)', () => {
    const css = bridgeCss('slider-theme');
    expect(css).toContain(
      '--cngx-slider-value-font-size: var(--mat-sys-label-medium-size, 0.75rem)',
    );
    const labels = css.match(/:where\(cngx-slider :is\(\.cngx-slider__value[^{]*\{[^}]*\}/)?.[0];
    expect(labels).toContain('cngx-range-slider .cngx-slider__value--range');
    expect(labels).toContain('font-family: var(--mat-sys-label-medium-font)');
    expect(labels).toContain('font-weight: var(--mat-sys-label-medium-weight)');
    expect(labels).toContain('line-height: var(--mat-sys-label-medium-line-height)');
    expect(labels).toContain('letter-spacing: var(--mat-sys-label-medium-tracking)');
  });

  it('composites the disabled thumb in srgb, as the mat-slider opacity does (M3)', () => {
    expect(bridgeCss('slider-theme')).toContain(
      '--cngx-slider-thumb-color: color-mix(in srgb, var(--mat-sys-on-surface) 38%, var(--mat-sys-surface))',
    );
  });
});
