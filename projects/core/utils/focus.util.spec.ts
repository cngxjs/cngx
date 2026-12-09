import { describe, expect, it } from 'vitest';

import { isUnclaimedFocus } from './focus.util';

describe('isUnclaimedFocus', () => {
  it('reads null and undefined as unclaimed', () => {
    expect(isUnclaimedFocus(null, document)).toBe(true);
    expect(isUnclaimedFocus(undefined, document)).toBe(true);
  });

  it('reads body and html as unclaimed', () => {
    expect(isUnclaimedFocus(document.body, document)).toBe(true);
    expect(isUnclaimedFocus(document.documentElement, document)).toBe(true);
  });

  it('reads any other element as claimed', () => {
    const button = document.createElement('button');
    expect(isUnclaimedFocus(button, document)).toBe(false);
  });

  it('compares against the given document, not the global one', () => {
    const other = document.implementation.createHTMLDocument('other');
    expect(isUnclaimedFocus(document.body, other)).toBe(false);
    expect(isUnclaimedFocus(other.body, other)).toBe(true);
  });
});
