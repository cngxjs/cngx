<!-- @aiGenerated Claude -->

# The Three Pillars

<aside class="cc-tldr">

State is derived, not managed. Communication is architecture, not an afterthought. Small units compose via directives, factories, and DI tokens.

</aside>

Every directive and component in cngx is held to three architectural rules. A violation is treated as a functional defect, not a style nit.

## 1. Ableitung statt Verwaltung - Derivation over Management

Every calculable value is a `computed()` or `linkedSignal()` from a single source of truth. Mirroring one signal into another from event handlers or `effect()` callbacks splits state across two slots, obscures precedence, and introduces update cycles.

<aside class="cc-warning">

**Warning.** `effect(() => other.set(self()))` is a design bug. Derive `other` with `computed()` or `linkedSignal()`.

</aside>

### Anti-pattern

```typescript
readonly active = signal<string | undefined>(undefined);

constructor() {
  effect(() => {
    const fromInput = this.activeInput();
    if (fromInput !== undefined) {
      this.active.set(fromInput); // manual sync via effect
    }
  });
}
```

### Controlled + uncontrolled derivation

From `CngxSort` (`projects/common/data/sort/sort.directive.ts`):

```typescript
readonly activeInput = input<string | undefined>(undefined, { alias: 'cngxSortActive' });
private readonly sortsState = signal<SortEntry[]>([]);

// Derivation: the rule "controlled input wins, otherwise fall back to internal state"
// IS the definition of the value. No effect, no sync, no mirror signal.
readonly active = computed(() => this.activeInput() ?? this.sortsState()[0]?.active);
```

One `computed()` handles both controlled and uncontrolled usage with zero synchronization code.

### Rules

- `signal()` holds owned writable state only; `computed()` holds derived state; `linkedSignal()` (with explicit `equal` for objects or arrays) holds state that resets or tracks transitions across source changes.
- `effect()` runs in the constructor or field initializer (calling it in `ngOnInit` throws `NG0203`), never mirrors state into another signal, and wraps external service calls in `untracked()` so internal service signal reads cannot re-trigger the effect.

## 2. Kommunikation als First-Class Concern - Communication is Architecture

State transitions project simultaneously to visuals, DOM semantics, and assistive technology. ARIA attributes live in the same `computed()` graph as visual state rather than imperative lifecycle hooks.

### Anti-pattern

```typescript
// A11y as an afterthought / audit item
ngOnChanges(changes: SimpleChanges) {
  if (changes['disabled']) {
    this.el.nativeElement.setAttribute('aria-disabled', String(this.disabled));
  }
}
```

### Declarative host projection

Consumers derive `disabled` upstream (`computed(() => parentDisabled() || fieldDisabled())`) and bind it in; the host projects ARIA directly from its inputs (`CNGX_CONTROL_VALUE` in `@cngx/common/interactive`):

```typescript
@Directive({
  selector: '[cngxThing]',
  host: {
    '[attr.aria-disabled]': 'ariaDisabled()',
    '[attr.aria-describedby]': 'describedBy()',
    '[attr.aria-busy]': 'ariaBusy()',
  },
})
export class CngxThing {
  readonly disabled = input(false);
  readonly busy = input(false);
  readonly describedBy = input<string | null>(null);

  // A11y as a live projection of state
  protected readonly ariaDisabled = computed(() => (this.disabled() ? 'true' : null));
  protected readonly ariaBusy = computed(() => (this.busy() ? 'true' : null));
}
```

<aside class="cc-note">

**Note.** Members read by templates or `host` bindings must be `protected`, not `private`, so generated view code can read them.

</aside>

### Rules

- **Persistent target nodes, gated IDs.** Keep `aria-describedby` and `aria-labelledby` targets mounted in the DOM and compute the attribute to emit the target ID only when active (`cond() ? id : null`). Setting `aria-hidden="true"` on a directly referenced node does not silence it under WAI-ARIA AccName 1.2 §2A.
- **Permanent live regions.** `CngxLiveRegion` (`@cngx/common/a11y`) stays mounted; update its bound text reactively instead of recreating the element.
- **Contextual disabled state.** Disabled controls stay explainable via `aria-describedby` pointing to the reason.
- **Complete ARIA projection.** `aria-required`, `aria-invalid`, `aria-busy`, `aria-expanded`, `aria-selected`, and `aria-controls` derive through `computed()` (see `CngxSelectShell` for full `role="combobox"` wiring).
- **Focus restore.** Overlays capture the trigger element on open and restore focus on close (`CngxFocusRestore` in `@cngx/common/a11y`).

## 3. Komposition statt Konfiguration - Composition over Configuration

cngx ships small, single-responsibility directives and dedicated organisms instead of monoliths controlled by boolean flag matrices.

### Anti-pattern

```typescript
@Component({
  selector: 'cngx-mega-select',
})
export class CngxMegaSelect extends CngxBase {
  @Input() multiple = false;
  @Input() searchable = false;
  @Input() tree = false;
  @Input() reorderable = false;
}
```

Flag combinations bloat simple call sites, `extends CngxBase` couples variants through inheritance, and legacy `@Input()` decorators bypass signal inputs.

### Dedicated organisms + shared primitives

`@cngx/forms/select` ships one organism per interaction pattern instead of a `[mode]` flag:

```html
<cngx-select [(value)]="single" [options]="opts" />
<cngx-multi-select [(values)]="many" [options]="opts" />
<cngx-combobox [(values)]="tags" [options]="opts" />
<cngx-typeahead [(value)]="search" [options]="opts" />
<cngx-tree-select [(values)]="tree" [nodes]="nodes" [nodeIdFn]="idFn" />
<cngx-reorderable-multi-select [(values)]="ordered" [options]="opts" />
```

Shared behaviour composes through three seams:

- **Controller factories:** `createSelectionController<T>`, `createCommitController<T>`, `createArrayCommitHandler<T>`, `createTransitionTracker`.
- **DI override tokens (`CNGX_*_FACTORY`):** Swap selection, commit, navigation, or panel-hosting strategies via `providers` without subclassing.
- **`hostDirectives` + contract tokens:** `CngxStepper` and `CngxTabGroup` compose `CngxRovingTabindex` and `CngxFocusRestore` via `hostDirectives`. Child directives inject contract tokens (`useExisting`), never concrete parent classes.

### Rules

- **No class inheritance.** Share behaviour via `hostDirectives` and factory functions.
- **Discrete signal inputs.** Expose typed `input()` bindings rather than opaque options objects. Member decorators (`@Input`, `@Output`, `@HostBinding`, `@ViewChild`, `@Inject`) are forbidden.
- **No `ControlValueAccessor` on cngx controls.** Controls provide `CNGX_FORM_FIELD_CONTROL` and expose `model<T>()`. Foreign CVA widgets bridge at the consumer boundary via `[cngxBindField]`.
- **Atom -> molecule -> organism.** New behaviour starts as a headless directive in `@cngx/common`. Molecules coordinate atoms; organisms add a replaceable template and skin over exported brains and contract tokens.
- **Optional bridge inputs.** Directives with a DI fallback (`CNGX_STATEFUL`) must not declare `input.required()`. Accept the empty-string bare-attribute case via `input<T | undefined, T | '' | undefined>(undefined, { transform: v => typeof v === 'string' ? undefined : v })`.
