import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  BREAKING_LABEL,
  isManagedLabel,
  labelChanges,
  labelsForTitle,
  parseTitle,
  SCOPE_LABELS,
  TYPE_LABELS,
  UNLABELED_SCOPE_ROOTS,
} from '../pr-labels.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PR_TITLE_WORKFLOW = resolve(HERE, '..', '..', '.github', 'workflows', 'pr-title.yml');

/** The lines of the block scalar under `<key>: |` in pr-title.yml. */
function workflowBlock(yaml, key) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((line) => new RegExp(`^\\s*${key}:\\s*\\|\\s*$`).test(line));
  if (start === -1) {
    throw new Error(`no "${key}: |" block found in ${PR_TITLE_WORKFLOW}`);
  }
  const keyIndent = lines[start].length - lines[start].trimStart().length;
  const entries = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '') {
      continue;
    }
    if (line.length - line.trimStart().length <= keyIndent) {
      break;
    }
    entries.push(line.trim());
  }
  return entries;
}

describe('parseTitle', () => {
  it('reads type, scopes and the breaking marker', () => {
    expect(parseTitle('fix(common,forms/select)!: close the panel')).toEqual({
      type: 'fix',
      scopes: ['common', 'forms/select'],
      breaking: true,
    });
  });

  it('trims spaces around comma-separated scopes', () => {
    expect(parseTitle('feat(core, ui/tabs): add x')?.scopes).toEqual(['core', 'ui/tabs']);
  });

  it('accepts a title without scope', () => {
    expect(parseTitle('docs: fix a typo')).toEqual({ type: 'docs', scopes: [], breaking: false });
  });

  it('rejects a title that is not a Conventional Commit', () => {
    expect(parseTitle('Fix the select')).toBeNull();
    expect(parseTitle('fix(core):no space')).toBeNull();
    expect(parseTitle('fix(core): ')).toBeNull();
    expect(parseTitle(undefined)).toBeNull();
  });
});

describe('labelsForTitle', () => {
  it('maps feat and fix to feature and bug', () => {
    expect(labelsForTitle('feat(core): add x')).toEqual(['scope: core', 'type: feature']);
    expect(labelsForTitle('fix(core): fix x')).toEqual(['scope: core', 'type: bug']);
  });

  it('maps every other type to its own label', () => {
    expect(labelsForTitle('perf(ui): speed up x')).toEqual(['scope: ui', 'type: perf']);
    expect(labelsForTitle('chore(chore): tidy')).toEqual(['type: chore']);
  });

  it('labels the scope root before the slash', () => {
    expect(labelsForTitle('fix(forms/select): x')).toEqual(['scope: forms', 'type: bug']);
    expect(labelsForTitle('fix(themes/material): x')).toEqual(['scope: themes', 'type: bug']);
  });

  it('folds tooling and build scopes into their group labels', () => {
    expect(labelsForTitle('feat(examples-gen): x')).toEqual(['scope: examples', 'type: feature']);
    expect(labelsForTitle('fix(doctor,eslint-plugin,plugin): x')).toEqual([
      'scope: tooling',
      'type: bug',
    ]);
    expect(labelsForTitle('ci(ci,deps,release,scripts,build): x')).toEqual([
      'scope: build',
      'type: ci',
    ]);
  });

  it('gives no scope label to an unmapped scope', () => {
    expect(labelsForTitle('fix(select-family): x')).toEqual(['type: bug']);
    expect(labelsForTitle('test(e2e,testing): x')).toEqual(['type: test']);
  });

  it('adds the breaking label for a bang title', () => {
    expect(labelsForTitle('refactor(data-display)!: x')).toEqual([
      BREAKING_LABEL,
      'scope: data-display',
      'type: refactor',
    ]);
  });

  it('returns null for an unparsable title', () => {
    expect(labelsForTitle('WIP')).toBeNull();
  });
});

describe('isManagedLabel', () => {
  it('owns the type, scope and breaking families only', () => {
    expect(isManagedLabel('type: bug')).toBe(true);
    expect(isManagedLabel('scope: core')).toBe(true);
    expect(isManagedLabel(BREAKING_LABEL)).toBe(true);
    expect(isManagedLabel('a11y')).toBe(false);
    expect(isManagedLabel('status: needs triage')).toBe(false);
    expect(isManagedLabel('needs device test')).toBe(false);
  });
});

describe('labelChanges', () => {
  it('adds what is missing on a fresh PR', () => {
    expect(labelChanges('feat(core)!: x', [])).toEqual({
      add: [BREAKING_LABEL, 'scope: core', 'type: feature'],
      remove: [],
    });
  });

  it('removes managed labels the edited title no longer yields', () => {
    expect(
      labelChanges('fix(forms): x', [
        'type: feature',
        'scope: core',
        BREAKING_LABEL,
        'scope: forms',
      ]),
    ).toEqual({ add: ['type: bug'], remove: ['type: feature', 'scope: core', BREAKING_LABEL] });
  });

  it('never touches labels outside the managed families', () => {
    expect(labelChanges('fix(core): x', ['a11y', 'needs device test', 'status: blocked'])).toEqual({
      add: ['scope: core', 'type: bug'],
      remove: [],
    });
  });

  it('changes nothing for an unparsable title', () => {
    expect(labelChanges('WIP stuff', ['type: bug', 'scope: core'])).toEqual({
      add: [],
      remove: [],
    });
  });

  it('changes nothing when the labels already match', () => {
    expect(labelChanges('fix(core): x', ['scope: core', 'type: bug', 'a11y'])).toEqual({
      add: [],
      remove: [],
    });
  });
});

describe('mapping parity with pr-title.yml', () => {
  const yaml = readFileSync(PR_TITLE_WORKFLOW, 'utf8');
  const types = workflowBlock(yaml, 'types');
  const scopeRoots = [...new Set(workflowBlock(yaml, 'scopes').map((s) => s.split('/')[0]))];

  it('parses non-empty type and scope lists', () => {
    expect(types.length).toBeGreaterThan(0);
    expect(scopeRoots.length).toBeGreaterThan(0);
  });

  it('labels every allowed type, and no other', () => {
    expect(Object.keys(TYPE_LABELS).sort()).toEqual([...types].sort());
  });

  it('classifies every allowed scope root as labeled or deliberately unlabeled', () => {
    const classified = [...Object.keys(SCOPE_LABELS), ...UNLABELED_SCOPE_ROOTS];
    const missing = scopeRoots.filter((root) => !classified.includes(root));
    expect(missing, `classify in scripts/pr-labels.mjs: ${missing.join(', ')}`).toEqual([]);
  });

  it('maps no scope root pr-title.yml does not allow', () => {
    const classified = [...Object.keys(SCOPE_LABELS), ...UNLABELED_SCOPE_ROOTS];
    expect(classified.filter((root) => !scopeRoots.includes(root))).toEqual([]);
  });
});
