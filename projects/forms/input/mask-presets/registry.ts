import { type EnvironmentProviders, provideAppInitializer, signal } from '@angular/core';
import { PHONE_PATTERNS } from './phone-patterns';

/**
 * Built-in mask-preset table keys. `date` covers both the long and short date
 * tables (they ship in one module).
 */
export type MaskPresetKey = 'phone' | 'date' | 'iban' | 'zip';

/**
 * Preset tables. `phone` ships with the entry and is always present; the other
 * fields are populated on first use of a mask that needs them, and an absent
 * field falls back to the directive's inline defaults.
 *
 * @internal
 */
export interface MaskPresetTables {
  readonly phone?: Record<string, string>;
  readonly date?: Record<string, string>;
  readonly dateShort?: Record<string, string>;
  readonly iban?: Record<string, string>;
  readonly zip?: Record<string, string>;
}

const INITIAL_TABLES: MaskPresetTables = { phone: PHONE_PATTERNS };

const tables = signal<MaskPresetTables>(INITIAL_TABLES);

/**
 * Reactive view of the loaded preset tables. `CngxInputMask` reads it so the
 * masked value recomputes the moment a lazily-imported table arrives.
 * @internal
 */
export const maskPresetTables = tables.asReadonly();

const inflight = new Map<MaskPresetKey, Promise<void>>();

/**
 * Maps a mask preset name to the table key it needs, or `null` for table-less
 * presets (time / ip / mac / creditcard) and custom patterns.
 * @internal
 */
export function maskPresetKey(maskInput: string): MaskPresetKey | null {
  const name = maskInput.split(':')[0].toLowerCase();
  switch (name) {
    case 'phone':
      return 'phone';
    case 'date':
    case 'datetime':
      return 'date';
    case 'iban':
      return 'iban';
    case 'zip':
      return 'zip';
    default:
      return null;
  }
}

function loadTable(key: Exclude<MaskPresetKey, 'phone'>): Promise<Partial<MaskPresetTables>> {
  switch (key) {
    case 'date':
      return import('./date-formats').then((m) => ({
        date: m.DATE_FORMATS,
        dateShort: m.DATE_SHORT_FORMATS,
      }));
    case 'iban':
      return import('./iban-patterns').then((m) => ({ iban: m.IBAN_PATTERNS }));
    case 'zip':
      return import('./zip-patterns').then((m) => ({ zip: m.ZIP_PATTERNS }));
  }
}

/**
 * Lazily imports a preset table and merges it into {@link maskPresetTables}.
 * Cached: a second call for the same key returns the in-flight/settled promise
 * without re-importing. The phone table is always present, so its key resolves
 * at once.
 * @internal
 */
export function ensureMaskPreset(key: MaskPresetKey): Promise<void> {
  if (key === 'phone' || key in tables() || inflight.has(key)) {
    return inflight.get(key) ?? Promise.resolve();
  }
  const load = loadTable(key).then((slice) => {
    tables.update((current) => ({ ...current, ...slice }));
  });
  inflight.set(key, load);
  return load;
}

/**
 * Test-only reset for the module-level registry state. The loaded tables and
 * the in-flight import cache are singletons shared across TestBed instances
 * (vitest runs with `isolate: false`), so a spec that needs the cold
 * lazy-load path must clear them explicitly. Not part of the public API.
 * @internal
 */
export function resetMaskPresetsForTesting(): void {
  tables.set(INITIAL_TABLES);
  inflight.clear();
}

const ALL_PRESET_KEYS: readonly MaskPresetKey[] = ['phone', 'date', 'iban', 'zip'];

/**
 * Eagerly loads every lazy built-in preset table. Mainly a test/preload seam -
 * the directive loads tables on demand.
 * @internal
 */
export function loadAllMaskPresets(): Promise<void> {
  return Promise.all(ALL_PRESET_KEYS.map(ensureMaskPreset)).then(() => undefined);
}

/**
 * Eagerly loads the lazily code-split mask preset tables (`date`, `iban`,
 * `zip`) at application start, instead of on first use. The phone table ships
 * with the entry; its key is accepted and has no effect. Reach for it when the
 * on-demand `import()` is a
 * problem - chiefly **offline / PWA** apps that must have every mask pattern
 * cached before connectivity drops, or to avoid the one-frame generic-fallback
 * mask on first focus.
 *
 * Pass specific keys to warm only the tables you ship; omit them to load all
 * of them. For strict offline-first apps, also list the emitted `mask-presets-*`
 * chunks in your service-worker precache so the eager fetch is cached.
 *
 * ```typescript
 * bootstrapApplication(App, {
 *   providers: [provideEagerMaskPresets()],            // all tables
 * });
 * // or: provideEagerMaskPresets('date', 'iban')       // only these
 * ```
 *
 * @since 0.3.0
 * @relatedTo CngxInputMask, provideInputConfig
 */
export function provideEagerMaskPresets(...keys: MaskPresetKey[]): EnvironmentProviders {
  const targets = keys.length ? keys : ALL_PRESET_KEYS;
  return provideAppInitializer(() => Promise.all(targets.map(ensureMaskPreset)));
}
