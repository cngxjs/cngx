<!-- @aiGenerated Claude -->

# Lint Rules

<aside class="cc-tldr">

`@cngx/eslint-plugin` enforces cngx Signal idioms and template wiring statically per file (ESLint >= 9 flat config, no type-checker or LLM). Spread `configs.recommended` for the five hard `error` rules; `configs.all` adds `untracked-in-effect` at `warn`.

</aside>

Per-file AST rules live in `@cngx/eslint-plugin`; whole-project wiring checks live in `@cngx/doctor` (see [Relation to `@cngx/doctor`](#relation-to-cngxdoctor)).

|Rule|Category|`recommended`|`all`|
|-|-|-|-|
|`no-effect-in-ngoninit`|signal hygiene|`error`|`error`|
|`no-behaviorsubject-local-state`|signal hygiene|`error`|`error`|
|`model-for-two-way`|wiring|`error`|`error`|
|`no-required-on-bridge-input`|wiring|`error`|`error`|
|`menu-trigger-needs-popover-anchor`|wiring|`error`|`error`|
|`untracked-in-effect`|opt-in|`off`|`warn`|

## Setup

```bash
npm i -D @cngx/eslint-plugin
```

Peers: `eslint >= 9` and `@angular-eslint/template-parser >= 19`. `ng add @cngx/core` wires this automatically when a flat config is present (see [Install](../install.html)).

```javascript
// eslint.config.mjs (ESM) or require('@cngx/eslint-plugin') in CJS
import cngx from '@cngx/eslint-plugin';

export default [...cngx.configs.recommended];
```

Each preset spreads two config blocks: `cngx/rules` (TypeScript AST rules) and `cngx/templates` (`**/*.html` via `@angular-eslint/template-parser`). Rule metadata and severities are also exported standalone from `@cngx/eslint-plugin/metadata` (`RULE_METADATA`).

Rules live under the `cngx/` namespace. To run a single rule without a preset, or to change a severity after the spread, add a block:

```javascript
export default [
  ...cngx.configs.recommended,
  { plugins: { cngx }, rules: { 'cngx/no-effect-in-ngoninit': 'warn' } },
];
```

## Signal hygiene ([Pillar 1](../the-three-pillars.html#1-ableitung-statt-verwaltung-derivation-over-management))

### `no-effect-in-ngoninit`

Flags `effect()` inside `ngOnInit` (method or arrow field), where the injection context has already closed (`NG0203` at runtime). Declare effects in the constructor or as field initializers.

```typescript
// flagged
@Component({ /* ... */ })
class Panel {
  ngOnInit() {
    effect(() => this.sync());
  }
}

// fine
@Component({ /* ... */ })
class Panel {
  constructor() {
    effect(() => this.sync());
  }
}
```

### `no-behaviorsubject-local-state`

Flags `new BehaviorSubject(...)` and `new Subject(...)` field initializers on `@Component` and `@Directive` classes (`@Injectable` services holding genuine boundary streams are ignored).

```typescript
// flagged
@Component({ /* ... */ })
class Panel {
  private open$ = new BehaviorSubject(false);
}

// fine
@Component({ /* ... */ })
class Panel {
  private readonly open = signal(false);
}

@Injectable()
class Bus {
  readonly events$ = new Subject<Event>(); // service stream, out of scope
}
```

## Wiring ([Pillar 3](../the-three-pillars.html#3-komposition-statt-konfiguration-composition-over-configuration))

### `model-for-two-way`

Flags `input()` + `output()` pairs (`x` and `xChange`) on the same class; use a single writable `model()` instead.

```typescript
// flagged
class Pager {
  readonly page = input(0);
  readonly pageChange = output<number>();
}

// fine
class Pager {
  readonly page = model(0);
}
```

### `no-required-on-bridge-input`

Flags `input.required()` on classes that inject a bridge fallback token (`CNGX_STATEFUL` by default; configurable via `{ tokens: ['CNGX_STATEFUL', 'MY_TOKEN'] }`; the list replaces the default, so keep `CNGX_STATEFUL` in it). Bridge inputs must accept bare HTML attributes via an empty-string transform so the DI fallback can fire:

```typescript
// flagged
class SortBridge {
  private readonly state = inject(CNGX_STATEFUL, { optional: true });
  readonly sortRef = input.required<CngxSort>();
}

// fine
class SortBridge {
  private readonly state = inject(CNGX_STATEFUL, { optional: true });
  readonly sortRef = input<CngxSort | undefined, CngxSort | '' | undefined>(undefined, {
    transform: (v) => (typeof v === 'string' ? undefined : v),
  });
}
```

### `menu-trigger-needs-popover-anchor`

Template rule (`**/*.html`): flags `cngxMenuTrigger` without `cngxPopoverTrigger` on the same element (without the popover anchor, the menu opens at `(0, 0)`).

```html
<!-- flagged -->
<button cngxMenuTrigger [menuPanel]="panel">Open</button>

<!-- fine -->
<button cngxMenuTrigger cngxPopoverTrigger [menuPanel]="panel">Open</button>
```

## Opt-in

### `untracked-in-effect`

Flags `this`-rooted calls (`this.toaster.show(...)`) inside `effect()` that are not wrapped in `untracked()`, preventing internal service signal reads from subscribing the effect and looping.

```typescript
// flagged
class Panel {
  constructor() {
    effect(() => {
      const status = this.status();
      this.toaster.show(status); // subscribes the effect to the toaster's internals
    });
  }
}

// fine
class Panel {
  constructor() {
    effect(() => {
      const status = this.status();
      untracked(() => this.toaster.show(status));
    });
  }
}
```

Because AST-only analysis cannot distinguish external Signal properties from service methods without a type-checker, the rule runs at `warn` in `configs.all`:

- Zero-arg calls (`this.x()`) declared on the same class via `signal`, `computed`, `input`, `model`, `linkedSignal`, `viewChild(ren)`, or `contentChild(ren)` are skipped automatically.
- A class named `CngxAsyncContainer` is skipped by name (the cngx organism of that name).
- Suppress intentional writes or externally passed Signal reads with a `// cngx-allow-effect-writes` comment before the `effect()` or class.

## Relation to `@cngx/doctor`

`@cngx/eslint-plugin` checks single-file AST invariants; `@cngx/doctor` checks cross-file project wiring (missing root providers, unimported `cngx.css`) using the same finding metadata shape. See [The mechanical layer](../agent-tooling.html#the-mechanical-layer).
