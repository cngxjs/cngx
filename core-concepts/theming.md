<!-- @aiGenerated Gemini 3.1 Pro -->

# Theming & Preferences

<aside class="cc-tldr">

One stylesheet import (`@cngx/themes/cngx.css`) establishes the CSS cascade layers, OKLCH system tokens, dark mode, and directive styles. Override tokens in `@layer cngx.theme`, bridge an existing Angular Material M3 theme via Sass, and wire user preference axes (`density`, `textScale`, `motion`, `contrast`, `touchTargets`) with `provideA11yPreferences`.

</aside>

cngx ships styling in `@cngx/themes` (zero runtime JavaScript) and reactive preference axes in `@cngx/core`. Every component stylesheet falls back to literal values if `@cngx/themes` is omitted, so isolated embeds work unstyled while applications get one token surface.

## Default theme & cascade layers

Import `cngx.css` once in your global stylesheet:

```css
/* styles.css */
@import '@cngx/themes/cngx.css';
```

`cngx.css` declares six cascade layers in ascending priority. Later layers always beat earlier layers regardless of selector specificity:

|Order|Layer|Contents|
|-|-|-|
|1|`cngx.reset`|`box-sizing`, bare `<button>` reset, root rendering defaults, focus ring.|
|2|`cngx.tokens`|`@property` registrations and light/dark OKLCH system token defaults.|
|3|`cngx.base`|Bare HTML element defaults (`<input>`, `<textarea>`, `<select>`, `<kbd>`, `<dl>`, `<hr>`) and `.cngx-sr-only`.|
|4|`cngx.components`|Component stylesheets (`@Component` `styleUrl`s) and directive (`Track B`) stylesheets bundled in `cngx.css`.|
|5|`cngx.theme`|Consumer brand overrides (`--cngx-*` custom properties).|
|6|`app`|Application CSS (plus unlayered author rules, which sit above all `@layer` blocks).|

`@Component` CSS (`Track A`) is bundled per component by Angular; `@Directive` CSS (`Track B` - directives cannot carry `styleUrl`) ships inside `cngx.css`. Missing `cngx.css` when using styled directives is caught by `@cngx/doctor` (`track-b-css-not-imported`).

## Token customization & dark mode

Override system or component tokens inside `@layer cngx.theme` rather than targeting internal component classes:

```css
@import '@cngx/themes/cngx.css';

@layer cngx.theme {
  :root {
    --cngx-color-primary: oklch(55% 0.2 260);
    --cngx-radius-md: 0.25rem;
  }
}
```

Every component lists its component-level `--cngx-*` tokens on its API **Theming** tab.

### Colour scheme & islands

`cngx.tokens` follows `prefers-color-scheme` automatically and switches on `[data-color-scheme="dark"]` / `[data-color-scheme="light"]` or `.dark` / `.light` classes on `<html>` or any subtree container.

Two brand-surface tokens derive automatically from `--cngx-color-primary` in every colour-scheme block:

- `--cngx-color-accent` - `oklch(from var(--cngx-color-primary) l c calc(h - 70))`
- `--cngx-gradient-brand` - `linear-gradient(100deg, var(--cngx-color-primary), var(--cngx-color-accent))`

Use `--cngx-gradient-brand` on hero or marketing surfaces; interactive state indicators (focus rings, selection, progress) stay on `--cngx-color-primary`.

## Angular Material M3 bridge

Apps running Angular Material M3 map their Material palette, typography, and density onto `--cngx-*` tokens with one Sass include (`@angular/material` M2 themes are not bridged).

With a `mat.define-theme()` object:

```scss
@use '@angular/material' as mat;
@use '@cngx/themes/material/theme' as cngx-material;

$theme: mat.define-theme();

html {
  @include mat.all-component-themes($theme);
  @include cngx-material.theme($theme);
}
```

With the `mat.theme((...))` map API scaffolded by `ng add @angular/material`:

```scss
@use '@angular/material' as mat;
@use '@cngx/themes/material/theme' as cngx-material;

html {
  @include mat.theme((color: (primary: mat.$azure-palette), density: -2));
  @include cngx-material.theme-system(-2);
}
```

To ship only a subset of component bridges, include `@cngx/themes/material/system-bridge` once alongside the individual `@cngx/themes/material/<name>-theme` mixins you use.

## Accessibility preference axes

`provideA11yPreferences` (`@cngx/core`) installs five user-preference Signals and reflects each onto `<html>` so CSS token overrides react without component re-renders:

```typescript
import {
  provideA11yPreferences,
  withDensity,
  withPersistence,
} from '@cngx/core';

bootstrapApplication(AppComponent, {
  providers: [
    provideA11yPreferences(
      withDensity('compact'),
      withPersistence(),
    ),
  ],
});
```

|Axis|Feature / Signal reader|Values (default first)|Root attribute|Subtree directive|
|-|-|-|-|-|
|Density|`withDensity` / `injectDensity()`|`'comfortable'`, `'compact'`, `'spacious'`|`data-density`|`[cngxDensity]`|
|Text scale|`withTextScale` / `injectTextScale()`|`'md'`, `'sm'`, `'lg'`|`data-text-size`|(root only)|
|Motion|`withMotion` / `injectMotion()`|`'auto'`, `'full'`, `'reduced'`|`data-motion`|`[cngxMotionScope]` (`'full'` \| `'reduced'`)|
|Contrast|`withContrast` / `injectContrast()`|`'auto'`, `'normal'`, `'more'`|`data-contrast`|`[cngxContrast]` (`'normal'` \| `'more'`)|
|Touch targets|`withTouchTargets` / `injectTouchTargets()`|`'auto'`, `'on'`, `'off'`|`data-touch`|`[cngxTouchTarget]` (`'on'` \| `'off'`)|

- **OS-driven `auto` defaults:** `motion`, `contrast`, and `touchTargets` default to `'auto'`, tracking `prefers-reduced-motion`, `prefers-contrast`, and `(any-pointer: coarse)` until the user selects an explicit override.
- **Persistence:** `withPersistence(storageKey?)` reads and writes explicit user choices through `CNGX_A11Y_STORAGE` (`localStorage` in browsers, `null` on the server or when site storage is blocked). Untouched `auto` defaults are never written to storage.
- **Root-injector contract:** Install `provideA11yPreferences` (or individual `provideDensity` / `provideMotion` installers) in the root `ApplicationConfig`. Installing an axis in a child injector warns [`CNGX0007`](error-codes/cngx0007.html); writing to an axis signal without its installer warns [`CNGX0008`](error-codes/cngx0008.html).
- **Ready-made UI:** `<cngx-a11y-panel />` (`@cngx/ui/a11y`) renders an accessible preference switcher wired directly to all installed axes.
- **Forced colours:** Every component stylesheet includes `@media (forced-colors: active)` rules mapping borders, focus indicators, and selection states to Windows High Contrast system keywords (`CanvasText`, `Highlight`, `ButtonBorder`).
