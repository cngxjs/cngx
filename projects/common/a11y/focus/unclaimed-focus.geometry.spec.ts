/// <reference types="@vitest/browser-playwright" />

import { isUnclaimedFocus } from '@cngx/core/utils';
import { afterEach, describe, expect, it } from 'vitest';

// Runs in a real Chromium (the `test-geometry` target). Pins that
// `document.activeElement` can be `<html>` once the document element itself
// takes focus, which is the case the `<html>` arm of `isUnclaimedFocus` covers.

describe('isUnclaimedFocus in a real browser', () => {
  afterEach(() => {
    const root = document.documentElement;
    root.blur();
    root.removeAttribute('tabindex');
  });

  it('reads a focused <html> as the active element and as unclaimed', () => {
    const root = document.documentElement;
    root.setAttribute('tabindex', '-1');
    root.focus();

    expect(document.activeElement).toBe(root);
    expect(isUnclaimedFocus(document.activeElement, document)).toBe(true);
  });
});
