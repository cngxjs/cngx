import { coerceSignal } from '@cngx/core/utils';
import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideCngxMenu } from './provide-cngx-menu';
import { CNGX_MENU_CONFIG, DEFAULT_MENU_CONFIG, injectMenuConfig } from './menu-config';
import { withAriaLabels, withSubmenuOpenDelay } from './menu-config-features';

describe('provideCngxMenu', () => {
  it('provides the menu-config defaults with no features', () => {
    TestBed.configureTestingModule({ providers: [provideCngxMenu()] });
    const config = TestBed.inject(CNGX_MENU_CONFIG);
    expect(config).toEqual({ ...DEFAULT_MENU_CONFIG, ariaLabels: expect.any(Function) });
    expect(coerceSignal(config.ariaLabels)()).toEqual(DEFAULT_MENU_CONFIG.ariaLabels);
  });

  it('dispatches config features to CNGX_MENU_CONFIG', () => {
    TestBed.configureTestingModule({
      providers: [
        provideCngxMenu(
          withSubmenuOpenDelay(500),
          withAriaLabels({ submenuOpened: 'Submenu opened (override)' }),
        ),
      ],
    });
    const injector = TestBed.inject(Injector);
    const config = runInInjectionContext(injector, () => injectMenuConfig());
    expect(config.submenuOpenDelay).toBe(500);
    expect(coerceSignal(config.ariaLabels)().submenuOpened).toBe('Submenu opened (override)');
    // Untouched keys keep their defaults.
    expect(coerceSignal(config.ariaLabels)().submenuClosed).toBe(coerceSignal(DEFAULT_MENU_CONFIG.ariaLabels)().submenuClosed);
    expect(config.dismissOnScroll).toBe(DEFAULT_MENU_CONFIG.dismissOnScroll);
  });
});
