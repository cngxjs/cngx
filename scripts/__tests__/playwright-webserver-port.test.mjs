import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// A config that serves on a fixed port while its base URL points elsewhere
// starts a second server on the user's 4200, or reuses the user's server
// for a run meant to own its own.
describe('the Playwright webServer port', () => {
  it.each(['playwright.config.ts', 'examples/playwright.config.ts', 'examples/playwright.console-sweep.config.ts'])(
    'follows the base URL in %s',
    (config) => {
      const source = readFileSync(join(ROOT, config), 'utf8');
      expect(source).toContain("const PORT = new URL(BASE_URL).port || '4200';");
      const command = /webServer:\s*\{[\s\S]*?command:\s*([`'"])(.*?)\1,/.exec(source)?.[2];
      expect(command).toContain('--port ${PORT}');
    },
  );
});
