import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  type EnvironmentProviders,
  type Provider,
} from '@angular/core';
import { provideRouter, TitleStrategy, withHashLocation } from '@angular/router';
import { provideContrast, provideDensity, provideMotion, provideTextScale } from '@cngx/core';
import { provideDialog } from '@cngx/common/dialog';
import { provideCngxI18n, withDocumentLanguage, withPack, withPartialPack } from '@cngx/core/i18n';
import { CNGX_LANGUAGE_DE } from '@cngx/core/i18n/de';
import {
  provideFormField,
  withErrorMessages,
  withFieldSkin,
  withRequiredMarker,
  type CngxFieldSkin,
} from '@cngx/forms/field';
import {
  provideFeedback,
  withAlerts,
  withBanners,
  withToasts,
} from '@cngx/ui/feedback';

import { DE_PACK, DEMO_LANG } from '../../fixtures/i18n-de.fixture';
import { DEMO_PARTIAL_PACK, demoPackParam } from '../../fixtures/i18n-pack.fixture';
import { routes } from './app.routes';
import { CngxExamplesTitleStrategy } from './cngx-examples-title-strategy';

// Seed the text scale from the floating toggle's persisted preference
// (localStorage 'cngx_text_size', written by main.ts) so the initial paint
// matches the last choice with no md->persisted flash. 'md' is the identity
// base; the key is only present for 'sm' / 'lg'.
function initialTextScale(): 'sm' | 'md' | 'lg' {
  try {
    const v = localStorage.getItem('cngx_text_size');
    if (v === 'sm' || v === 'lg') {
      return v;
    }
  } catch {
    // localStorage may be unavailable; fall back to the md base.
  }
  return 'md';
}

// Seed the density from the floating toggle's persisted preference
// (localStorage 'cngx_density', written by main.ts), like the text scale.
// 'comfortable' is the base; the key is only present for the other two.
function initialDensity(): 'comfortable' | 'compact' | 'spacious' {
  try {
    const v = localStorage.getItem('cngx_density');
    if (v === 'compact' || v === 'spacious') {
      return v;
    }
  } catch {
    // localStorage may be unavailable; fall back to the comfortable base.
  }
  return 'comfortable';
}

// Seed the app-wide field skin from the floating toggle's persisted choice
// (localStorage 'cngx_field_skin', written by main.ts). The toggle reloads
// the page, so a static withFieldSkin(...) at bootstrap is enough. 'outline'
// is the library default and adds no provider at all, so without an explicit
// choice the catalogue renders exactly as it would with no toggle.
function initialFieldSkin(): Exclude<CngxFieldSkin, 'outline'> | null {
  try {
    const v = localStorage.getItem('cngx_field_skin');
    if (v === 'fill' || v === 'bare') {
      return v;
    }
  } catch {
    // localStorage may be unavailable; fall back to the outline default.
  }
  return null;
}

const fieldSkin = initialFieldSkin();

// `?lang=de` (before the hash, so the hash router never sees it) installs the
// reference language pack and starts its language Signal in German.
// LOCALE_ID is left alone, so Angular pipes in demo chrome need no
// registerLocaleData; cngx formats through CNGX_LOCALE.
// When `?pack=` is also given, the language file wins and `?lang=de` is
// ignored, so the pack stories show the pack alone.
function initialLanguagePack(): Provider[] {
  if (demoPackParam() !== null) {
    return [];
  }
  try {
    if (new URLSearchParams(location.search).get('lang') !== 'de') {
      return [];
    }
    DEMO_LANG.set('de');
    return DE_PACK;
  } catch {
    // location may be unavailable; fall back to the English defaults.
  }
  return [];
}

// `?pack=de` / `?pack=partial` (before the hash) install the language file
// through the real provideCngxI18n at the app root. The pack is app-wide:
// every component reads its copy from root-shared tokens, so only a root
// call reaches it. withDocumentLanguage('off') leaves the live page's
// <html lang> / <html dir> alone; the pack stories show 'on' on a detached
// document instead.
function initialCngxPack(): EnvironmentProviders[] {
  switch (demoPackParam()) {
    case 'de':
      return [provideCngxI18n(withPack(CNGX_LANGUAGE_DE), withDocumentLanguage('off'))];
    case 'partial':
      return [provideCngxI18n(withPartialPack(DEMO_PARTIAL_PACK), withDocumentLanguage('off'))];
    default:
      return [];
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Install the density reflector at app root so the accessibility-panel demo's
    // injectDensity().set(...) reflects onto <html data-density>. The other three
    // axes are already installed below; density completes the set the panel binds.
    // Seeded from the persisted toggle preference so a reload keeps the density.
    provideDensity(initialDensity()),
    // Install the text-scale reflector at app root so the text-scale demo's
    // injectTextScale().set(...) reflects onto <html data-text-size> and
    // re-scales the whole rem type ramp globally. Seeded from the persisted
    // toggle preference so a reload keeps the chosen size.
    provideTextScale(initialTextScale()),
    // Install the motion reflector at app root so the motion demo's
    // injectMotion().set(...) reflects onto <html data-motion> and drives the
    // reduced-motion safety net globally. Default 'auto' removes the attribute
    // so the OS prefers-reduced-motion preference stays in charge until a user
    // opts into an explicit override.
    provideMotion(),
    // Install the contrast reflector at app root so the contrast demo's
    // injectContrast().set(...) reflects onto <html data-contrast> and drives
    // the higher-contrast token overrides globally. Default 'auto' removes the
    // attribute so the OS prefers-contrast preference stays in charge until a
    // user opts into an explicit override.
    provideContrast(),
    // App-wide field skin from the floating [F] toggle. Reaches every control
    // that composes CngxFieldSkinHost (cngxInput, affix rows, the nine select
    // triggers). A story that binds its own [skin], or a control that only
    // opts in by the cngxFieldSkin attribute, keeps its own value - the same
    // cascade a real app gets.
    ...(fieldSkin ? [provideFormField(withFieldSkin(fieldSkin))] : []),
    // Hash routing - GitHub Pages serves a single index.html and cannot rewrite
    // deep paths to it. With withHashLocation() every route resolves client-side
    // off the `#` fragment, no 404 fallback trick required.
    provideRouter(
      [
        // Local Material-bridge fidelity harness (hand-authored; survives the
        // generated app.routes.ts overwrite). Not part of the demo catalogue.
        // Componentless parent: its children are sibling lab pages, each with
        // its own theme bundle, so only one lab sheet is ever linked.
        {
          path: 'material-lab',
          // The harness renders cngx-form-field with required markers and
          // field-level error messages; both need an app-scoped config the
          // examples app does not otherwise provide.
          providers: [
            provideFormField(
              withRequiredMarker(),
              withErrorMessages({
                required: () => 'This field is required',
                email: () => 'Enter a valid email address',
              }),
            ),
          ],
          children: [
            {
              path: '',
              loadComponent: () => import('./material-lab/material-lab').then((m) => m.MaterialLab),
            },
            {
              path: 'display',
              loadComponent: () =>
                import('./material-lab/display/lab-display').then((m) => m.LabDisplay),
            },
            {
              path: 'controls',
              loadComponent: () =>
                import('./material-lab/controls/lab-controls').then((m) => m.LabControls),
            },
            {
              path: 'data',
              loadComponent: () => import('./material-lab/data/lab-data').then((m) => m.LabData),
            },
            {
              path: 'overlay-nav',
              loadComponent: () =>
                import('./material-lab/overlay-nav/lab-overlay-nav').then((m) => m.LabOverlayNav),
            },
          ],
        },
        ...routes,
      ],
      withHashLocation(),
    ),
    // CngxAlerter / CngxBanner / CngxToaster are not providedIn: 'root';
    // root-level access requires opting in via with*() feature functions.
    provideFeedback(withAlerts(), withBanners(), withToasts()),
    ...initialLanguagePack(),
    ...initialCngxPack(),
    // CngxDialogOpener for imperative `dialog.open(Component)` usage.
    // Demo-only: stories that teach the programmatic path inject the opener
    // from this root provider so they do not need their own ApplicationConfig.
    provideDialog(),
    // Read the deepest matched route's `data.title` and set the document
    // title so direct-loaded story URLs surface the right page name.
    { provide: TitleStrategy, useClass: CngxExamplesTitleStrategy },
  ],
};
