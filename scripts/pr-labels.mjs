#!/usr/bin/env node
// Usage (the pr-labels workflow):
//   PR_TITLE=... PR_LABELS='["a11y"]' PR_NUMBER=42 GITHUB_REPOSITORY=cngxjs/cngx \
//   GITHUB_TOKEN=... node scripts/pr-labels.mjs
//
// Derives the `type:`, `scope:` and `breaking change` labels from the
// Conventional Commit PR title and syncs them onto the PR. Labels outside
// those three families are never added or removed. A title that does not
// parse changes nothing; the pr-title workflow reports it.
//
// Keep TYPE_LABELS and the scope tables in sync with the `types:` and
// `scopes:` lists in .github/workflows/pr-title.yml;
// scripts/__tests__/pr-labels.test.mjs fails on a type or scope root that
// is not classified here.

import { pathToFileURL } from 'node:url';

export const BREAKING_LABEL = 'breaking change';

export const TYPE_LABELS = {
  feat: 'type: feature',
  fix: 'type: bug',
  perf: 'type: perf',
  refactor: 'type: refactor',
  docs: 'type: docs',
  test: 'type: test',
  build: 'type: build',
  ci: 'type: ci',
  chore: 'type: chore',
  revert: 'type: revert',
};

/** Scope root (the part before `/`) -> label. */
export const SCOPE_LABELS = {
  utils: 'scope: utils',
  core: 'scope: core',
  common: 'scope: common',
  forms: 'scope: forms',
  ui: 'scope: ui',
  'data-display': 'scope: data-display',
  interop: 'scope: interop',
  themes: 'scope: themes',
  mcp: 'scope: mcp',
  cli: 'scope: cli',
  docs: 'scope: docs',
  examples: 'scope: examples',
  'examples-gen': 'scope: examples',
  doctor: 'scope: tooling',
  'eslint-plugin': 'scope: tooling',
  plugin: 'scope: tooling',
  build: 'scope: build',
  ci: 'scope: build',
  deps: 'scope: build',
  release: 'scope: build',
  scripts: 'scope: build',
};

/** Scope roots pr-title.yml allows that deliberately get no scope label. */
export const UNLABELED_SCOPE_ROOTS = ['select-family', 'chore', 'changelog', 'testing', 'e2e'];

/** `type(scope, scope)!: subject`; `null` when the title is not one. */
export function parseTitle(title) {
  const match = /^([a-z]+)(?:\(([^)]*)\))?(!)?: \S/.exec(title ?? '');
  if (match === null) {
    return null;
  }
  const [, type, scopeList = '', bang] = match;
  const scopes = scopeList
    .split(',')
    .map((scope) => scope.trim())
    .filter((scope) => scope !== '');
  return { type, scopes, breaking: bang === '!' };
}

/** The labels the title yields, sorted; `null` when the title does not parse. */
export function labelsForTitle(title) {
  const parsed = parseTitle(title);
  if (parsed === null) {
    return null;
  }
  const labels = new Set();
  const typeLabel = TYPE_LABELS[parsed.type];
  if (typeLabel !== undefined) {
    labels.add(typeLabel);
  }
  for (const scope of parsed.scopes) {
    const scopeLabel = SCOPE_LABELS[scope.split('/')[0]];
    if (scopeLabel !== undefined) {
      labels.add(scopeLabel);
    }
  }
  if (parsed.breaking) {
    labels.add(BREAKING_LABEL);
  }
  return [...labels].sort();
}

/** A label this script owns: it may add or remove it. */
export function isManagedLabel(name) {
  return name.startsWith('type: ') || name.startsWith('scope: ') || name === BREAKING_LABEL;
}

/**
 * The labels to add and to remove so the PR carries exactly the managed
 * labels the title yields. An unparsable title changes nothing.
 */
export function labelChanges(title, currentLabels) {
  const wanted = labelsForTitle(title);
  if (wanted === null) {
    return { add: [], remove: [] };
  }
  const current = new Set(currentLabels);
  return {
    add: wanted.filter((label) => !current.has(label)),
    remove: currentLabels.filter((label) => isManagedLabel(label) && !wanted.includes(label)),
  };
}

async function github(method, path, body) {
  const { GITHUB_API_URL = 'https://api.github.com', GITHUB_TOKEN } = process.env;
  const response = await fetch(`${GITHUB_API_URL}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // 404 on DELETE: someone removed the label after the event fired.
  if (!response.ok && !(method === 'DELETE' && response.status === 404)) {
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PR_TITLE = '', PR_LABELS = '[]', PR_NUMBER, GITHUB_REPOSITORY } = process.env;
  const { add, remove } = labelChanges(PR_TITLE, JSON.parse(PR_LABELS));
  if (parseTitle(PR_TITLE) === null) {
    console.log('pr-labels: title is not a Conventional Commit; labels left as they are.');
  }
  const issue = `/repos/${GITHUB_REPOSITORY}/issues/${PR_NUMBER}/labels`;
  try {
    if (add.length > 0) {
      await github('POST', issue, { labels: add });
    }
    for (const label of remove) {
      await github('DELETE', `${issue}/${encodeURIComponent(label)}`);
    }
  } catch (error) {
    console.error(`pr-labels: ${error.message}`);
    process.exit(1);
  }
  console.log(`pr-labels: added [${add.join(', ')}], removed [${remove.join(', ')}].`);
}
