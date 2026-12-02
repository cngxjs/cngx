<!-- @aiGenerated Claude -->

# Responsive by Default

<aside class="cc-tldr">

Components adapt to their own container width with zero `[responsive]` flags. Breakpoints live once in CSS as `rem` `@container` queries; when TypeScript needs the result, it reads a custom property written by the query instead of re-evaluating viewport math.

</aside>

## Four rules

1. **On by default.** Components adapt without opt-in bindings. Opting out uses a CSS custom property or an existing mode input (never a boolean `[responsive]` flag).
2. **Container, not viewport.** In-flow layouts query their `@container` inline size, never `window.innerWidth`. Viewport `@media` queries are permitted only for screen-level overlay modality (`[cngxPopoverSheet]` switching anchored popovers and `@cngx/forms/select` panels to mobile bottom sheets or fullscreen views; opt out via `withMobileSheet('off')` or `[presentation]`).
3. **Single source in CSS.** `@container` owns the threshold. If TypeScript needs to switch templates, focus, or `aria-modal`, CSS writes a custom property and TypeScript reads the resolved value.
4. **Communicated via ARIA state.** Layout switches project through `computed()` ARIA attributes (`aria-hidden`, `aria-modal`, `aria-expanded`), never narrated via live regions unless an active task is interrupted.

## Container `rem` tiers

Enforced across all library stylesheets by `container-query-coverage.spec.ts`:

|Rung|Value|At 16px root|
|-|-|-|
|`xs`|`20rem`|320px|
|`sm`|`30rem`|480px|
|`md`|`48rem`|768px|
|`lg`|`64rem`|1024px|

Thresholds use `rem` so `CNGX_TEXT_SCALE` (`data-text-size="lg"`) triggers narrower layouts earlier as glyphs grow.

## Declaring & reading a container

Always name the container so consumer ancestor containers cannot hijack unnamed `@container` queries:

```css
cngx-thing {
  container-type: inline-size;
  container-name: cngx-thing;
}

@container cngx-thing (max-inline-size: 30rem) {
  .cngx-thing__row { grid-template-columns: 1fr; }
}
```

Both properties live in the stylesheet. `[cngxContainer]` (`@cngx/common/layout`) observes a container and never declares one, so a skin can drop containment with a plain CSS rule.

- **Exemptions:** Inline atoms (chips, badges, status dots) and `width: max-content` skins (`cngx-paginator` `bar` skin) never set `container-type: inline-size` because size containment collapses intrinsic shrink-wrap width.
- **Descendant reads parent:** Use `[cngxContainer]` + `CNGX_CONTAINER_SIZE`. Because `@container` matches an *ancestor* of the styled element, write the custom property on the child and read it there:

```css
cngx-thing-layout > cngx-thing { --cngx-thing-wide: 0; }

@container cngx-thing-layout (min-inline-size: 64rem) {
  cngx-thing-layout > cngx-thing { --cngx-thing-wide: 1; }
}
```

```typescript
private readonly host = inject(ElementRef).nativeElement as Element;
private readonly container = inject(CNGX_CONTAINER_SIZE, { optional: true });
private readonly wide = this.container?.property('--cngx-thing-wide', this.host) ?? signal('').asReadonly();
```

- **Host reads itself:** Use `injectContainerSize` + `::after`. Pseudo-elements resolve `@container` against their originating element:

```css
.cngx-thing::after { --cngx-thing-narrow: 0; }

@container cngx-thing (max-inline-size: 30rem) {
  .cngx-thing::after { --cngx-thing-narrow: 1; }
}
```

```typescript
private readonly host = inject(ElementRef).nativeElement as Element;
private readonly container = injectContainerSize(this.host);
readonly narrow = computed(
  () => this.container.property('--cngx-thing-narrow', this.host, '::after')() === '1',
);
```

The observer fires after layout and before paint, avoiding initial-frame flashes.

## Opting out & `CngxSidenav` example

Opt out via CSS custom properties (`--cngx-paginator-collapse: none`) or existing mode inputs (`[maxVisible]` on breadcrumb, `mode="over"` on `<cngx-sidenav>`):

```html
<!-- mode defaults to 'auto': docks at lg (64rem), overlays below -->
<cngx-sidenav-layout>
  <cngx-sidenav position="start" [(opened)]="navOpen">...</cngx-sidenav>
  <cngx-sidenav-content><router-outlet /></cngx-sidenav-content>
</cngx-sidenav-layout>
```

A rail mounted without `<cngx-sidenav-layout>` has no container to measure, renders as `over`, and warns [`CNGX3010`](error-codes/cngx3010.html) in dev mode.

Because jsdom cannot evaluate `@container` queries, container-driven switches are verified in real Chromium (`*.geometry.spec.ts` via `@cngx/testing/geometry`).
