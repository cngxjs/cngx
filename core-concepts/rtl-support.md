<!-- @aiGenerated Claude -->

# RTL Support

<aside class="cc-tldr">

Set `dir="rtl"` on `<html>` (or switch to an RTL language pack). Layout, inline arrow-key navigation, popover anchoring, directional glyphs, and LTR numeric islands mirror automatically with zero `[rtl]` component inputs.

</aside>

```html
<html dir="rtl">
```

Under `provideCngxI18n` (`@cngx/core/i18n`), `<html lang>` and `<html dir>` update automatically from the active pack (`withDocumentLanguage('off')` leaves `<html>` to your app; see [Localisation](../localisation.html)).

## Direction primitives (`@cngx/core`)

|API|Scope|Behaviour|
|-|-|-|
|`injectDirection()`|Read-only `Signal<'ltr' \| 'rtl'>`|Tracks `<html dir>` (including resolved `:dir(rtl)` for `dir="auto"`) or the active language pack. Invalid values fall back to `'ltr'` and warn [`CNGX0006`](../error-codes/cngx0006.html).|
|`CNGX_DIRECTION`|Root DI token|Override via `useFactory` to drive direction from a custom router/locale signal.|
|`provideDirection('rtl')`|`EnvironmentProviders` (root / route)|Forces `injectDirection()` for SSR or tests without mutating `documentElement.dir`.|
|`provideDirectionAt('rtl')`|`Provider[]` (`viewProviders`)|Forces `injectDirection()` for a component subtree's keyboard logic.|
|`[cngxDir]="..."`|Host `[attr.dir]` directive|Flips CSS logical layout and native bidi on a DOM subtree (pair with `provideDirectionAt` in `viewProviders` when subtree keyboard navigation must also flip).|

```typescript
import { injectDirection } from '@cngx/core';

readonly direction = injectDirection(); // Signal<'ltr' | 'rtl'>
```

## What mirrors automatically

- **CSS logical layout:** All components use `margin-inline`, `padding-inline`, and `inset-inline` (single stylesheet for LTR and RTL).
- **Horizontal keyboard navigation:** `ArrowLeft` / `ArrowRight` invert inline-forward and inline-back across roving toolbars, menus, submenus, tabs, steppers, trees, sliders, reorderable lists, selection groups (radio, button toggle and chip groups), and chip strips (`ArrowUp` / `ArrowDown` / `Home` / `End` stay unchanged).
- **Anchor positioning:** `inline-start` / `inline-end` popover, tooltip, and submenu flyouts mirror along the inline axis.
- **Directional glyphs & bidi islands:** Disclosure carets, tree chevrons, and drag handles flip; numbers and code stay isolated as LTR runs.

<details class="cc-details">
<summary>End-to-end & geometry RTL spec coverage (9 families)</summary>
<div class="cc-details-body">

|Family|Mirrored surface|Spec|
|-|-|-|
|Toolbar, listbox, menu, submenu, context menu, tree|Inline arrow keys|`rtl-keyboard-listbox-menu-tree.spec.ts`|
|Standalone `role="tree"` hierarchical nav|Expand / collapse arrows|`rtl-hierarchical-nav.spec.ts`|
|Tabs, stepper, tab overflow|Inline arrow keys|`rtl-keyboard-tabs-stepper.spec.ts`|
|Slider, reorderable multi-select, chip strip|Inline arrow keys|`rtl-keyboard-slider-reorder.spec.ts`|
|Radio group, button toggle groups, chip groups|Inline arrow keys|`rtl-keyboard-selection-groups.spec.ts`|
|Popover, tooltip, menu, context menu, tree-select|CSS Anchor Positioning|`rtl-anchor-positioning.spec.ts` (Chromium)|
|Paginator & horizontal timeline|Inline-axis layout|`css-contract-rtl.spec.ts`, `timeline-layout.spec.ts`|
|Sidenav & layout organisms|CSS logical layout|`sidenav.geometry.spec.ts`|
|Slider, range slider, toggle|Pointer mapping & thumb travel|`slider-rtl.geometry.spec.ts`, `toggle.geometry.spec.ts`|

</div>
</details>
