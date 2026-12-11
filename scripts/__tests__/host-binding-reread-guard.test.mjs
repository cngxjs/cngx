// A repeated atom (an option in a `@for`, a chip, a menu item) shares one
// reactive consumer for its host bindings. Angular records each signal read in
// that consumer's producer list; reading a signal again after a different read
// makes it walk the list to find the old entry, which turns quadratic once the
// atom repeats. So a host block reads every zero-argument call at most once,
// unless the second read follows the first directly.
//
// The order that counts is the compiled update order, not declaration order:
// `UPDATE_HOST_ORDERING` (`@angular/compiler`, fesm2022/compiler.mjs) sorts host
// ops into seven tiers, interpolated DOM property, DOM property, attribute,
// `[style]` map, `[class]` map, `[style.x]`, `[class.x]`, stable inside a tier.
// Host blocks carry no interpolated DOM property, so six tiers remain.
//
// Fix: bind one side to a protected computed that holds the value, so each
// signal is read once (see FIX_REFERENCE). No exemption list: the tree reports 0.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

import { REPO_ROOT, isDecoratorHost, isStringLiteralLike } from './_i18n-ast.mjs';
import { isLibrarySource } from './source-roots.mjs';

const FIX_REFERENCE = 'projects/common/interactive/listbox/option.directive.ts';
const FIX_RULE = `bind one side to a protected computed holding its value; see ${FIX_REFERENCE}`;

const DOM_PROPERTY_TIER = 1;
const TIER_BY_PREFIX = { '[attr.': 2, '[style]': 3, '[class]': 4, '[style.': 5, '[class.': 6 };
// `[classList]` / `[styleFoo]` are DOM properties, not maps.
const TIER_PREFIX = /^\[(?:attr\.|style[.\]]|class[.\]])/;

/**
 * Update tier of a host binding key, per `UPDATE_HOST_ORDERING`.
 *
 * @param {string} key e.g. `[attr.aria-busy]`
 * @returns {number}
 */
export function tierOf(key) {
  const prefix = TIER_PREFIX.exec(key)?.[0];
  return (prefix && TIER_BY_PREFIX[prefix]) ?? DOM_PROPERTY_TIER;
}

const suffixed = (base, suffix) => (base === null ? null : `${base}${suffix}`);

const isThisMember = (node) =>
  ts.isPropertyAccessExpression(node) && node.expression.kind === ts.SyntaxKind.ThisKeyword;

/** @type {[(node: ts.Node) => boolean, (node: ts.Node) => string | null][]} */
const CALLEE_NAMERS = [
  [(node) => ts.isIdentifier(node) || ts.isPrivateIdentifier(node), (node) => node.text],
  [
    (node) => ts.isCallExpression(node) && node.arguments.length === 0,
    (node) => suffixed(calleeName(node.expression), '()'),
  ],
  [isThisMember, (node) => node.name.text],
  [
    ts.isPropertyAccessExpression,
    (node) => suffixed(calleeName(node.expression), `.${node.name.text}`),
  ],
];

/**
 * Dotted name of a callee built from identifiers and zero-argument calls
 * (`bounds().min`), `this.` dropped; `null` for anything else.
 *
 * @param {ts.Expression} node
 * @returns {string | null}
 */
function calleeName(node) {
  const namer = CALLEE_NAMERS.find(([matches]) => matches(node));
  return namer ? namer[1](node) : null;
}

/**
 * The zero-argument calls of one binding expression in evaluation order: a
 * call is recorded after its callee, so `bounds().min()` reads `bounds` first.
 *
 * @param {string} expression Angular binding expression
 * @returns {string[]}
 */
export function zeroArgCalls(expression) {
  const sf = ts.createSourceFile('binding.ts', `(${expression}\n);`, ts.ScriptTarget.Latest, true);
  const reads = [];
  const visit = (node) => {
    ts.forEachChild(node, visit);
    const isZeroArgCall = ts.isCallExpression(node) && node.arguments.length === 0;
    const name = isZeroArgCall ? calleeName(node.expression) : null;
    if (name !== null) {
      reads.push(name);
    }
  };
  visit(sf);
  return reads;
}

const keyOf = (property) =>
  ts.isStringLiteral(property.name) || ts.isIdentifier(property.name) ? property.name.text : '';

const lineOf = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

/**
 * Every re-read in the decorator `host:` blocks of one source file.
 *
 * @param {string} text file content
 * @param {string} path repo-relative path
 * @returns {{ file: string; className: string; signal: string; first: { key: string; line: number }; again: { key: string; line: number } }[]}
 */
export function findHostRereads(text, path) {
  if (!text.includes('host:')) {
    return [];
  }
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const hits = [];
  const visit = (node) => {
    if (isDecoratorHost(node)) {
      hits.push(...rereadsOfHost(node, sf, path));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

function rereadsOfHost(host, sf, path) {
  let cls = host.parent;
  while (cls && !ts.isClassDeclaration(cls)) {
    cls = cls.parent;
  }
  const className = cls?.name?.text ?? '?';
  const bindings = host.initializer.properties
    .filter(ts.isPropertyAssignment)
    .map((property) => ({ key: keyOf(property), property }))
    .filter(({ key }) => key.startsWith('['))
    .map(({ key, property }) => ({
      key,
      tier: tierOf(key),
      line: lineOf(sf, property),
      reads: zeroArgCalls(
        isStringLiteralLike(property.initializer)
          ? property.initializer.text
          : property.initializer.getText(sf),
      ),
    }))
    .sort((a, b) => a.tier - b.tier);
  const sequence = bindings.flatMap(({ key, line, reads }) =>
    reads.map((signal) => ({ signal, key, line })),
  );
  const firstRead = new Map();
  const hits = [];
  sequence.forEach((read, index) => {
    const first = firstRead.get(read.signal);
    if (!first) {
      firstRead.set(read.signal, { key: read.key, line: read.line });
      return;
    }
    // A read right after the same read is served without a walk.
    if (sequence[index - 1].signal === read.signal) {
      return;
    }
    hits.push({
      file: path,
      className,
      signal: read.signal,
      first,
      again: { key: read.key, line: read.line },
    });
  });
  return hits;
}

/**
 * @param {{ path: string; text: string }[]} sources
 * @returns {string[]} one failure line per re-read
 */
export function checkSources(sources) {
  return sources
    .flatMap(({ path, text }) => findHostRereads(text, path))
    .map(
      (hit) =>
        `${hit.file}:${hit.again.line} ${hit.className} reads ${hit.signal}() in ${hit.first.key} ` +
        `and again in ${hit.again.key} after a different read; ${FIX_RULE}`,
    );
}

const host = (entries) =>
  [
    "@Directive({ selector: '[x]', host: {",
    ...entries.map(([key, value]) => `  '${key}': '${value}',`),
    '} })',
    'class X {}',
  ].join('\n');

const fixture = (entries) => checkSources([{ path: 'projects/core/a.ts', text: host(entries) }]);

describe('host-binding re-read guard - rule', () => {
  it('fails an attribute and a class binding that both read x()', () => {
    expect(
      fixture([
        ['[class.on]', 'x()'],
        ['[attr.aria-x]', 'x()'],
        ['[attr.aria-busy]', 'y()'],
      ]),
    ).toEqual([
      `projects/core/a.ts:2 X reads x() in [attr.aria-x] and again in [class.on] after a different read; ${FIX_RULE}`,
    ]);
  });

  it('passes adjacent class bindings of one signal', () => {
    expect(
      fixture([
        ['[attr.aria-busy]', 'busy()'],
        ['[class.a]', 'x()'],
        ['[class.b]', '!x()'],
      ]),
    ).toEqual([]);
  });

  it('passes an attribute that reads a derived computed', () => {
    expect(
      fixture([
        ['[attr.aria-selected]', 'ariaSelected()'],
        ['[class.selected]', 'selected()'],
      ]),
    ).toEqual([]);
  });

  it('fails a ternary condition read again across two bindings', () => {
    expect(
      fixture([
        ['[attr.a]', 's() ? v() : null'],
        ['[attr.b]', 's() ? w() : null'],
      ]),
    ).toHaveLength(1);
  });

  it('orders by seven tiers: [style.y] sits between [class] and [class.z]', () => {
    expect(
      fixture([
        ['[class]', 'x()'],
        ['[style.y]', 'y()'],
        ['[class.z]', 'x()'],
      ]),
    ).toHaveLength(1);
  });

  it('maps every binding key to its update tier', () => {
    expect(
      [
        '[id]',
        '[attr.a]',
        '[style]',
        '[class]',
        '[style.b]',
        '[class.c]',
        '[classList]',
        '[styleFoo]',
      ].map(tierOf),
    ).toEqual([1, 2, 3, 4, 5, 6, 1, 1]);
  });

  it('normalises this. and keeps member calls whole', () => {
    expect(zeroArgCalls('this.a() && range.isDisabled() && f(g()) && h(1)')).toEqual([
      'a',
      'range.isDisabled',
      'g',
    ]);
  });

  it('fails a signal read again through a call on its result', () => {
    expect(zeroArgCalls('bounds().min()')).toEqual(['bounds', 'bounds().min']);
    expect(
      fixture([
        ['[attr.aria-valuemin]', 'bounds().min()'],
        ['[attr.aria-valuemax]', 'bounds().max()'],
      ]),
    ).toHaveLength(1);
  });
});

describe('host-binding re-read guard - tree', () => {
  let violations;

  beforeAll(() => {
    const paths = execFileSync('git', ['ls-files', 'projects/**/*.ts'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .filter(isLibrarySource);
    violations = checkSources(
      paths.map((path) => ({ path, text: readFileSync(resolve(REPO_ROOT, path), 'utf8') })),
    );
  });

  it('finds no signal read twice in a host block', () => {
    expect(violations).toEqual([]);
  });
});
